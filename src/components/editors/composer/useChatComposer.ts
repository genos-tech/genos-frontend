import {
    ChangeEvent,
    KeyboardEvent as ReactKeyboardEvent,
    useEffect,
    useRef,
    useState,
} from "react";
import { PartialBlock } from "@blocknote/core";

import {
    clearFilterLine,
    showFilterLine,
    type RefusedAction,
} from "../../../features/safety/filterLine/filterLineStore";
import { filterLineText } from "../../../features/safety/filterLine/filterLineText";
import { refusalOf, type TextRefusal } from "../../../features/safety/filterLine/textRefusal";
import { useEditorDraft } from "../../../hooks/common/useEditorDraft";
import { channelService } from "../../../services/channel/channelService";
import { emitRequestError } from "../../../services/requestErrorNotifier";
import { isNoRoom } from "../../../services/uploadRoom";
import { matchesShortcut, type KeyLike } from "../../../shortcuts";
import { isPictureType } from "../../../utils/drawableImage";
import {
    draftClearings,
    readDraft,
    removeDraft,
    writeDraft,
} from "../../../utils/editorDraftStorage";
import { readImageFileSize, withImageSize } from "../../../utils/imageSize";
import { jpegNameOf } from "../../../utils/storedPhoto";
import { useFileSizeGuard } from "../../ui/feedback/useFileSizeGuard";
import { useUploadCounter } from "../../ui/feedback/useUploadCounter";
import { useBlockNoteDictionary } from "../blockNoteI18n";
import { GenosSchema } from "../genos/genosSchema";
import { useGenosEditor } from "../genos/useGenosEditor";
import { replaceBlocksSafely } from "../safeBlocks";
import { insertAtCursor } from "../utils/insertAtCursor";
import { hasSendableContent } from "../utils/messageBlocks";
import {
    boxShowing,
    nextSend,
    openBox,
    placeOfUnsent,
    unsentCopy,
    withUnsent,
} from "./unsentText";
import { useSendPastEmptyMenu } from "./useSendPastEmptyMenu";

/* eslint-disable @typescript-eslint/no-explicit-any -- the editor's raw block array, as everywhere */

/**
 * The send / upload / draft logic every chat-style composer shares (MIP-1161): chat, thread,
 * task comment, the v3 composer and the three edit-in-place ones.
 *
 * Before this hook each composer carried its own copy (330 to 570 lines each). They agreed on
 * the core and differed in a handful of places, some deliberate and some accidental; those are
 * the options below, so a fix to uploads or drafts lands once and a difference is visible as an
 * option instead of a pasted branch. The per-composer comparison is in the MIP-1161 PR.
 *
 * What it owns:
 *   - creating the editor (`useGenosEditor`, surface `composer`): `uploadFile` has to exist
 *     before the editor, and the drop loop needs the editor, so one hook builds both;
 *   - the upload pipeline: counter badge, size guard, `uploadFile`, the series upload with its
 *     progress, the hidden file picker handler, the queue of files dropped on the pane;
 *   - the draft (`useEditorDraft`), `canSend`, and the Cmd/Ctrl+Enter chord;
 *   - the send flow around the composer's own transport, and what happens when the server does
 *     not take the text: it stays with the chat, thread or task it was written in (MIP-3755),
 *     and when the content filter refused it one line says why (MIP-3694).
 * What it does not own: schema, toolbar, pickers, the surface-specific transport (`submit`),
 * the edit-in-place re-seeding effects, markup.
 *
 * TYPING PERFORMANCE (the rule this hook exists inside of): nothing here is per-keystroke React
 * state. The draft text is never in state (`useEditorDraft` debounces the write, 400 ms);
 * `onChange` reads the document once and calls two things that are no-ops on a repeated value:
 * the parent's line-count setter and `setCanSend`, so a keystroke re-renders the host only when
 * the composer flips between empty and non-empty.
 */

/** Cmd/Ctrl+Enter, the send chord of every composer. */
export const isSendShortcut = (event: KeyLike) => matchesShortcut("composer.send", event);

/** Rough height of a document in lines, reported to hosts that size around the editor. */
export const countEditorLines = (nodes: any[]): number => {
    let count = 0;
    for (const node of nodes) {
        count += 1; // count the current node itself
        if (node.children?.length) {
            count += countEditorLines(node.children);
        }
        // Guarded: image/file blocks carry no `content` array.
        if (node.content && node.content[0]) {
            if (node.content[0].text) {
                count += node.content[0].text.split("\n").length;
            }
        }
        // Add lines for each image to avoid scroll issues.
        if (node.type === "image") {
            count += 10;
        }
    }
    return count;
};

type GenosDictionary = ReturnType<typeof useBlockNoteDictionary>;

export type ComposerClearMode =
    /** Empty the composer, THEN send in the background; if the send fails, the text goes back to
     *  the chat, thread or task it was written in (chat, thread, task comment). */
    | "before"
    /** Keep the text while the request is in flight (a `busy` flag is raised), empty it only
     *  after a clean send (v3). A second send while one is in flight is ignored. */
    | "after"
    /** Never touch the composer: edit-in-place editors are torn down by their host. */
    | "never";

/** What a transport tells the composer besides "it failed". */
export interface ComposerAnswer {
    /** The content filter did not take the text: resolve `false` after calling this. */
    refused: (refusal: TextRefusal) => void;
}

export interface UseChatComposerOptions<R> {
    schema: GenosSchema;
    dictionary: GenosDictionary;
    /** What an edit-in-place composer opens with. Frozen at the first render, like BlockNote. */
    initialContent?: PartialBlock[];

    /** Inline uploads (paste, drop, slash menu, file picker, dropped-on-pane). Omit entirely for
     *  a composer that has none (v3 stages attachments itself, the task-comment editor). With
     *  `{ channelId: undefined }` the guard still runs but there is no `uploadFile`, so file
     *  inserts stay inert (a task without a project channel). */
    uploads?: { channelId: string | undefined };
    /** Files dropped on the pane around the composer, uploaded in series and inserted as blocks.
     *  The queue is cleared synchronously, before any await, so a remount mid-upload cannot
     *  insert every file twice; the upload is guarded and counted. Ignored without a channel. */
    dropQueue?: { files?: File[]; clear?: () => void };

    /** `null`/omitted: no draft (edit-in-place). */
    draftKey?: string | null;
    /** Edit-in-place starts with Send already enabled. */
    initialCanSend?: boolean;
    /** Called with the line count on every change (hosts that size around the editor). */
    onLinesChange?: (lines: number) => void;

    /** Replaces `hasSendableContent` (v3: its own rule, and staged attachments count). */
    isSendable?: (blocks: any[]) => boolean;
    /** An extra guard before anything is touched (no socket, no task id). */
    canSubmit?: () => boolean;
    clear?: ComposerClearMode;
    /** The transport. Receives the document read synchronously at the moment of the send (an
     *  edit-in-place host unmounts the editor right after firing it, so there must be no await
     *  before this call). Resolve `false` for a failed send: with `clear: "before"` the text is
     *  put back, with `"after"` it is not cleared. */
    submit: (
        blocks: any[],
        answer: ComposerAnswer
    ) => Promise<R | false | void> | R | false | void;
    /** After a clean send and the clear (`clear: "after"`): the v3 composer's own cleanup. */
    onSent?: (result: R) => void;
    /** Called synchronously right after the chord or `trigger()` has started a send, whether or
     *  not the guards let it through (edit-in-place hosts close their editor here, as they
     *  always did, even when there was nothing to save). */
    onSendAttempt?: () => void;
    /** Edit-in-place: true to keep the editor open until the server has answered, so a text it
     *  does not take is still there. `onSendAttempt` then runs only after a good save. */
    waitForAnswer?: () => boolean;
    /** Where the content filter's line of this box belongs. Default: the draft key. */
    linePlace?: string | null;
}

export const fileBlock = (file: File, url: string) => {
    const jpeg = jpegNameOf(file.name, url);
    return jpeg || isPictureType(file.type)
        ? { type: "image", props: { url, name: jpeg ?? file.name } }
        : { type: "file", props: { url, name: file.name } };
};

export const useChatComposer = <R = void>(options: UseChatComposerOptions<R>) => {
    const {
        schema,
        dictionary,
        initialContent,
        uploads,
        dropQueue,
        draftKey = null,
        initialCanSend = false,
        onLinesChange,
        isSendable = hasSendableContent,
        canSubmit,
        clear = "before",
        submit,
        onSent,
        onSendAttempt,
        waitForAnswer,
        linePlace,
    } = options;

    const place = linePlace ?? draftKey;
    // What the box stands for NOW: an answer can arrive after the writer moved on.
    const placeRef = useRef(place);
    placeRef.current = place;
    const draftKeyRef = useRef(draftKey);
    draftKeyRef.current = draftKey;
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    // An edit that is closed takes its line with it: the next one starts from the stored text.
    useEffect(
        () => () => {
            if (clear === "never" && place) clearFilterLine(place);
        },
        [clear, place]
    );

    // Counter wraps every `uploadFile` call so the "Uploading n files" pill reflects in-flight
    // work both for BlockNote's own inserts (slash menu, drag, paste: it calls `uploadFile`
    // directly) and for the drop loop. The guard rejects oversize files before any fetch and
    // feeds the snackbar.
    const { activeCount: editorUploadCount, wrap: trackUpload } = useUploadCounter();
    const { rejection, dismissRejection, filterFiles, guardUploadFile } = useFileSizeGuard({
        enabled: uploads !== undefined,
    });

    const uploadChannelId = uploads?.channelId;
    const uploadFile = uploadChannelId
        ? guardUploadFile(
              trackUpload(async (file: File) => {
                  // An image's URL says how big it is, so its row never jumps.
                  const [url, size] = await Promise.all([
                      channelService.uploadInlineFile(uploadChannelId, file),
                      readImageFileSize(file),
                  ]);
                  return withImageSize(url, size);
              })
          )
        : undefined;

    // `useCreateBlockNote` keeps the options of the FIRST render, and the composer is not keyed
    // per chat, so a paste or drag after switching chats used to upload to the channel of the
    // chat opened FIRST (MIP-1223). BlockNote therefore gets a thin function that calls the
    // CURRENT render's `uploadFile` through a ref; whether BlockNote has one at all is still
    // decided at mount (no channel at mount: its own file inserts stay inert, as before).
    const latestUpload = useRef(uploadFile);
    latestUpload.current = uploadFile;

    /** A file the content filter did not take: the line names it (the server does not). */
    const showRefusedFile = (error: unknown, file: File, at: string | null) => {
        const refusal = refusalOf(error);
        if (refusal && at) showFilterLine(at, { ...refusal, found: file.name }, "add");
    };

    const editorUploadFile = uploadFile
        ? (file: File, blockId?: string) => {
              const upload = latestUpload.current;
              if (!upload) {
                  return Promise.reject(new Error("There is no chat to upload this file to."));
              }
              const at = placeRef.current;
              return upload(file).catch((error: unknown) => {
                  if (refusalOf(error) || isNoRoom(error)) {
                      // BlockNote keeps the empty block it made for a failed upload: a refused
                      // file is not part of the text.
                      if (blockId && editor.getBlock(blockId)) editor.removeBlocks([blockId]);
                      showRefusedFile(error, file, at);
                  }
                  throw error;
              });
          }
        : undefined;
    const editor = useGenosEditor({
        surface: "composer",
        schema,
        dictionary,
        uploadFile: editorUploadFile,
        initialContent,
    });

    const { saveDraft, clearDraft } = useEditorDraft(editor, draftKey);

    // The chat-pane drop loop is separate from BlockNote's own `uploadFile` placeholder: this
    // drives the dim overlay with "Uploading 2 / 5: large.pdf".
    const [pendingUpload, setPendingUpload] = useState<{
        index: number;
        total: number;
        name: string;
    } | null>(null);

    /** A file block after what this box holds. */
    const appendHere = (block: any, key: string | null) => {
        editor.insertBlocks([block], editor.document[editor.document.length - 1], "after");
        // Stored at once: the writer may move on inside the draft's wait.
        if (key) writeDraft(key, editor.document);
    };
    const appendHereRef = useRef(appendHere);
    appendHereRef.current = appendHere;

    /** An uploaded file goes to the chat, thread or task it was added in, whatever this box
     *  shows by then: to the box of that draft, or into the stored draft (MIP-3773). */
    const putFile = (block: any, key: string | null) => {
        if (!key) {
            if (mountedRef.current && !draftKeyRef.current) appendHere(block, null);
            return;
        }
        const box = boxShowing(key);
        if (box) box([block], true);
        else {
            const since = readDraft(key);
            writeDraft(key, Array.isArray(since) ? [...since, block] : [block]);
        }
    };

    /** For what is ready only after a wait (a made link). Called when it is asked for; the answer
     *  puts it at the cursor while the box still shows that draft, and into that draft once the
     *  box shows another one. */
    const holdPlace = () => {
        const askedIn = draftKeyRef.current;
        const clearings = draftClearings();
        // Stored at once: the writer may move on inside the draft's wait.
        if (askedIn) {
            if (hasSendableContent(editor.document)) writeDraft(askedIn, editor.document);
            else removeDraft(askedIn);
        }
        return (content: any[]) => {
            if (draftClearings() !== clearings) return;
            if (mountedRef.current && draftKeyRef.current === askedIn) {
                insertAtCursor(editor, content);
                if (askedIn) writeDraft(askedIn, editor.document);
            } else {
                putFile({ type: "paragraph", content }, askedIn);
            }
        };
    };

    // Upload files in series and insert each as an image/file block at the end of the doc.
    const insertFiles = async (files: File[], upload: (file: File) => Promise<string>) => {
        const addedIn = draftKeyRef.current;
        const addedAt = placeRef.current;
        const clearings = draftClearings();
        try {
            for (let i = 0; i < files.length; i += 1) {
                const file = files[i];
                setPendingUpload({ index: i + 1, total: files.length, name: file.name });
                try {
                    const url = await upload(file);
                    // Signed out meanwhile: the drafts were cleared, and this must not add one.
                    if (draftClearings() === clearings) putFile(fileBlock(file, url), addedIn);
                } catch (err) {
                    console.error("Failed to insert file:", err);
                    showRefusedFile(err, file, addedAt);
                }
            }
        } finally {
            setPendingUpload(null);
        }
    };

    // Shared by the pane drop loop (`after`) and the mobile "attach" picker. Oversize files are
    // dropped up-front so the overlay only counts files we will try to upload.
    const uploadAndInsertFiles = async (files: File[]) => {
        if (!uploadFile) return;
        const accepted = filterFiles(files);
        if (accepted.length === 0) return;
        await insertFiles(accepted, uploadFile);
    };

    // Hidden native picker behind the mobile "attach" toolbar button: on a phone BlockNote's
    // drag-drop / side-menu insert paths are not reachable, so this is the only way to send an
    // image or file.
    const attachInputRef = useRef<HTMLInputElement>(null);
    const onAttachInputChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files ? Array.from(event.target.files) : [];
        // Reset so picking the same file twice in a row re-fires change.
        event.target.value = "";
        if (files.length > 0) void uploadAndInsertFiles(files);
    };

    const dropFiles = dropQueue?.files;
    useEffect(() => {
        if (!dropQueue || !dropFiles || dropFiles.length === 0 || !dropQueue.clear) return;
        // Capture + clear the queue SYNCHRONOUSLY, before any await, in every composer. Clearing
        // in a `finally` leaves the parent's queue populated for the whole upload; if this editor
        // remounts meanwhile (tab switch, edit-mode toggle), the fresh mount would re-run this
        // effect against the same array and insert every file a second time (MIP-1224: chat and
        // thread cleared late, only the task comment cleared first). The upload then goes
        // through the guarded, counted uploader, so every composer shows the "Uploading n files"
        // pill and refuses oversize files while a drop runs.
        const queued = dropFiles;
        dropQueue.clear();
        void uploadAndInsertFiles(queued);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run per queue, as before
    }, [dropFiles]);

    // Whether there is anything to send. A block count meant "typed something" only while
    // BlockNote kept a real empty block at the end (MIP-1039).
    const [canSend, setCanSend] = useState<boolean>(initialCanSend);

    // While a dropped/pasted image or file is still uploading, BlockNote has already inserted
    // its block (so the composer looks non-empty and Send would light up) but the block's `url`
    // is still empty: sending now ships an empty/broken attachment. `editorUploadCount` covers
    // BlockNote's own inserts, `pendingUpload` the drop / picker loop.
    const uploadInProgress = editorUploadCount > 0 || pendingUpload !== null;

    const [busy, setBusy] = useState(false);
    // The ref answers at once (a second chord lands before the re-render that sets `busy`).
    const sendingRef = useRef(false);

    const clearComposer = () => {
        editor.replaceBlocks(editor.document, []);
        clearDraft();
        setCanSend(false);
    };

    const sayInAToast = (refusal: TextRefusal, action: RefusedAction) =>
        emitRequestError("serverMessage", filterLineText({ refusal, action }));

    /** An unsent text arriving in this box: in front of whatever was typed since. `key` is the
     *  draft the box shows, which `draftKeyRef` is not for a moment while the box is moving on. */
    const takeBack = (unsent: any[], key: string | null) => {
        const since = editor.document as any[];
        const written = isSendable(since);
        // Stored at once: the writer may move on inside the draft's wait.
        if (key) writeDraft(key, written ? withUnsent(unsent, since) : unsent);
        try {
            if (written) {
                // Inserted, not replaced: the cursor stays where the writer is typing.
                const at = placeOfUnsent(unsent, since);
                const next = since[at];
                editor.insertBlocks(
                    unsent,
                    next ?? since[since.length - 1],
                    next ? "before" : "after"
                );
            } else {
                replaceBlocksSafely(editor, unsent, "putting the unsent message back");
            }
        } catch {
            /* stale block shape: it is in the draft */
        }
    };
    const takeBackRef = useRef(takeBack);
    takeBackRef.current = takeBack;
    // After `useEditorDraft`'s load, so the box is only known by a draft it already shows.
    useEffect(() => {
        if (!draftKey) return;
        return openBox(draftKey, (blocks, atEnd) => {
            if (atEnd) appendHereRef.current(blocks[0], draftKey);
            else takeBackRef.current(blocks, draftKey);
        });
    }, [draftKey]);

    /** A new text the server did not take goes back to the box of its own draft, or into the
     *  draft when that box is not on screen. Never into the box of another chat (MIP-3755).
     *  True when a box on screen took it. */
    const keepUnsent = (blocks: any[], sentDraftKey: string | null, send: number): boolean => {
        const unsent = unsentCopy(blocks, send);
        if (!sentDraftKey) {
            // No draft to go by: this box, unless it stands for something else by now.
            const stillThis = mountedRef.current && !draftKeyRef.current;
            if (stillThis) takeBack(unsent, null);
            return stillThis;
        }
        const box = boxShowing(sentDraftKey);
        if (box) box(unsent);
        else {
            const since = readDraft(sentDraftKey);
            writeDraft(sentDraftKey, Array.isArray(since) ? withUnsent(unsent, since) : unsent);
        }
        return box !== undefined;
    };

    /** A save that keeps the editor open until the server has answered. */
    const saveAndWait = async (): Promise<void> => {
        const blocks: any[] = editor.document;
        if (!isSendable(blocks) || (canSubmit && !canSubmit())) {
            onSendAttempt?.();
            return;
        }
        if (sendingRef.current) return;
        sendingRef.current = true;
        setBusy(true);
        const at = placeRef.current;
        if (at) clearFilterLine(at);
        const got: { refusal?: TextRefusal } = {};
        try {
            const result = await submit(blocks, { refused: (r) => (got.refusal = r) });
            // The writer may have closed the editor, or opened another one in it, meanwhile.
            const stillThis = mountedRef.current && placeRef.current === at;
            if (got.refusal) {
                if (stillThis && at) showFilterLine(at, got.refusal, "save");
                else sayInAToast(got.refusal, "save");
            } else if (result !== false && stillThis) {
                onSendAttempt?.();
            }
        } finally {
            sendingRef.current = false;
            if (mountedRef.current) setBusy(false);
        }
    };

    const send = async (): Promise<void> => {
        // The document is read synchronously: nothing may be awaited before `submit` is called.
        const blocks: any[] = editor.document;
        if (!isSendable(blocks)) return;
        if (canSubmit && !canSubmit()) return;
        if (uploadInProgress) return;

        const got: { refusal?: TextRefusal } = {};
        const answer: ComposerAnswer = { refused: (r) => (got.refusal = r) };

        if (clear === "never") {
            await submit(blocks, answer);
            return;
        }

        if (clear === "after") {
            // One request at a time: a second Cmd+Enter while the first is in flight used to
            // send the same text again (MIP-1224).
            if (sendingRef.current) return;
            sendingRef.current = true;
            setBusy(true);
            try {
                const result = await submit(blocks, answer);
                if (result !== false) {
                    clearComposer();
                    onSent?.(result as R);
                }
            } finally {
                sendingRef.current = false;
                setBusy(false);
            }
            return;
        }

        // "before": capture, empty the composer IMMEDIATELY (do not freeze it on the server
        // round-trip, up to the backend's 10 s read timeout), send in the background.
        const sentDraftKey = draftKeyRef.current;
        const sentPlace = placeRef.current;
        const number = nextSend();
        const clearings = draftClearings();
        if (sentPlace) clearFilterLine(sentPlace);
        clearComposer();
        const result = await submit(blocks, answer);
        // Signed out meanwhile: the drafts were cleared, and this must not put one back.
        if (draftClearings() !== clearings) return;
        if (got.refusal) {
            const onScreen = keepUnsent(blocks, sentDraftKey, number);
            if (sentPlace) showFilterLine(sentPlace, got.refusal, "send");
            if (!onScreen) sayInAToast(got.refusal, "send");
        } else if (result === false) {
            // The transport has already surfaced a toast.
            keepUnsent(blocks, sentDraftKey, number);
        }
    };

    /** What the chord and an edit-in-place Save button do: start the send, then `onSendAttempt`. */
    const trigger = () => {
        // An image or file still uploading has an empty url: saving now would store a broken
        // attachment. Do nothing, and do not let an edit-in-place host close the editor over the
        // upload either (MIP-1224: only the new-message composers held back before).
        if (uploadInProgress) return;
        if (clear === "never" && waitForAnswer?.()) {
            void saveAndWait();
            return;
        }
        void send();
        onSendAttempt?.();
    };

    useSendPastEmptyMenu(editor, trigger);

    /** Props for `BlockNoteView`. */
    const viewProps = {
        onChange: () => {
            const doc = editor.document;
            onLinesChange?.(countEditorLines(doc));
            const sendable = isSendable(doc);
            // Emptied by hand: there is nothing left the line could be about.
            if (canSend && !sendable && placeRef.current) clearFilterLine(placeRef.current);
            setCanSend(sendable);
            saveDraft(doc);
        },
        onKeyDown: (event: ReactKeyboardEvent) => {
            if (isSendShortcut(event)) trigger();
        },
    };

    return {
        editor,
        holdPlace,
        send,
        trigger,
        clear: clearComposer,
        viewProps,
        canSend,
        busy,
        uploadInProgress,
        /** For `<FilterLine place={...} />` under the box. */
        linePlace: place,
        /** For the Send button: nothing to send, or an upload still running. */
        sendDisabled: !canSend || uploadInProgress,
        /** The "Uploading n files" pill. */
        editorUploadCount,
        /** The drop / picker overlay. */
        overlay: {
            open: pendingUpload !== null,
            detail: pendingUpload
                ? `${pendingUpload.name} (${pendingUpload.index} / ${pendingUpload.total})`
                : undefined,
        },
        /** For `FileSizeRejectionSnackbar`. */
        rejection,
        dismissRejection,
        attachInputRef,
        onAttachInputChange,
        /** Opens the native picker; `undefined` for a composer without inline uploads. */
        openAttach: uploadFile ? () => attachInputRef.current?.click() : undefined,
    };
};
