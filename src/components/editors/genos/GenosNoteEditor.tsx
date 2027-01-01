import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "../../../App.css";

import {
    startTransition,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
    type RefObject,
} from "react";
import { PartialBlock } from "@blocknote/core";
import { CommentsExtension } from "@blocknote/core/comments";
import { BlockNoteView } from "@blocknote/mantine";
import {
    BlockNoteViewEditor,
    FormattingToolbarController,
    SideMenu,
    SideMenuController,
} from "@blocknote/react";
import CheckIcon from "@mui/icons-material/Check";
import { Box, Chip } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useAuth } from "../../../context/authState";
import { useMentionGroupsContext } from "../../../context/MentionGroupsContext";
import { isNoteCommentingArchived, useArchiveState } from "../../../features/archive/archiveState";
import { getMyNoteRoleId, isNoteEditable } from "../../../features/notes/common/utils/noteRoles";
import {
    dropRefusedBlock,
    refusedUpload,
    removeBlockIfThere,
    type BlockHolder,
} from "../../../features/safety/filterLine/uploadRefusals";
import { useAskGenosAvailable } from "../../../features/spotlight/useAskGenosAvailable";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { useAnchorClickIntercept } from "../../../hooks/common/useAnchorClickIntercept";
import { useDebouncedCallback } from "../../../hooks/common/useDebouncedCallback";
import { useIsMobile } from "../../../hooks/common/useIsMobile";
import { useIsNarrowerThan } from "../../../hooks/common/useIsNarrowerThan";
import { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../../i18n";
import { rem } from "../../../theme/tokens";
import { UserProps } from "../../../types/admin";
import { NoteRoleMember } from "../../../types/notes";
import { ImageZoomModal } from "../../messageBody/ImageZoomModal";
import { FileSizeRejectionSnackbar } from "../../ui/feedback/FileSizeRejectionSnackbar";
import { FileUploadStatusBadge } from "../../ui/feedback/FileUploadProgress";
import { useFileSizeGuard } from "../../ui/feedback/useFileSizeGuard";
import { useUploadCounter } from "../../ui/feedback/useUploadCounter";
import { GifPicker } from "../../ui/gif/GifPicker";
import { headerTouchTargetsSx } from "../../ui/touchTargets";
import { useBlockNoteDictionary } from "../blockNoteI18n";
import { logSanitizeReport, sanitizeBlocksForEditor, type SanitizeReport } from "../safeBlocks";
import { editorBodySyncDelayMs } from "../sub/bodySync";
import { CommentsWithMentions, type CommentedDocument } from "../sub/CommentEditorWithMentions";
import { CommentHostContext } from "../sub/commentMentions";
import {
    COMMENTS_DOCK_MIN_PANE_WIDTH,
    COMMENTS_SIDEBAR_WIDTH,
    CommentsSidebar,
} from "../sub/CommentsSidebar";
import { CommentsSidebarToggle } from "../sub/CommentsSidebarToggle";
import { CustomDragHandleMenu } from "../sub/CustomDragHandleMenu";
import { NoteLinkContext, useNoteLinkApi } from "../sub/NoteLinkContext";
import { ReadOnlyBlockLinkButton } from "../sub/ReadOnlyBlockLinkButton";
import { isFromElsewhere, seedingEditors } from "../sub/remoteChange";
import { useCommentMentionEmitter } from "../sub/useCommentMentionEmitter";
import { useNoteDeepLink, type DeepLinkEditor } from "../sub/useNoteDeepLink";
import { useNoteViewInAppBar } from "../sub/useNoteViewInAppBar";
import { WrapToggleButtons } from "../sub/WrapToggleButtons";
import { GenosSuggestionMenus } from "./GenosSuggestionMenus";
import { GenosDocumentToolbar } from "./GenosToolbars";
import { OfflineChip } from "./OfflineChip";
import { PhoneSelectionSideMenu } from "./PhoneSelectionSideMenu";
import { replaceInTurn } from "./replaceInTurn";
import { useGenosCollabEditor } from "./useGenosEditor";

const base_url = import.meta.env.VITE_API_BASE_URL;
const django_url = import.meta.env.VITE_DJANGO_URL;

/**
 * What differs between the three note editors (my notes, task notes, chat notes). Every
 * other line of the editor is shared (MIP-1131): the three wrappers were identical copies of
 * ~780 lines apart from exactly these values.
 */
export type GenosNoteConfig = {
    /** The note family, as the agent's `note` mention names it: 1 personal (My, Team and Shared
     *  notes), 2 task note, 3 chat note. */
    noteType: 1 | 2 | 3;
    noteId: number;
    title: string;
    /** Yjs document name prefix: the room is `${documentPrefix}:${noteId}`. */
    documentPrefix: string;
    /** Attachment upload endpoint, relative to the API base (`/note/personal/attachment/`). */
    uploadPath: string;
    /** Form fields the endpoint wants besides the file, `note_id` and `uploader`. */
    uploadFields?: Record<string, string>;
    /** Where a comment's @-mention is routed: the surface and its host ids. */
    commentHost: Omit<CommentHostContext, "noteId" | "title">;
    /** Name stem of a downloaded image: `${stem}-<timestamp>.<extension>`. */
    imageFilenameStem: string;
};

export type GenosNoteEditorProps = {
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    note: GenosNoteConfig;
    body: PartialBlock[];
    setBody: (text: PartialBlock[]) => void;
    setNoteBodyEdited?: (value: boolean) => void;
    setNoteBodySaved?: (value: boolean) => void;
    /** When true, render an inline "Saved" chip pinned to the left of
     *  the wrap-toggle buttons. Lives inside the editor (rather than
     *  the parent) so it follows the toggles' right-margin shift when
     *  the comments pane opens. */
    noteBodySaved?: boolean;
    /**
     * The note's title (`NoteTitleField`). It lives in the same flex row as the wrap toggles and
     * the Saved chip, so it takes the space the controls leave instead of a fixed share of the
     * width, and that row moves with the comments sidebar (MIP-1381).
     */
    titleSlot?: ReactNode;
    useUISM: UIStateManagementState;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    /** Explicit note-role members. Used to gate edit affordances —
     *  Viewers see the body but only the comment-add button. The
     *  caller passes `useNM.currentNoteMembers` directly. */
    currentNoteMembers: NoteRoleMember[];
    // Bumped by `useNoteManagement.restoreNoteVersion` after a successful
    // restore OF THIS NOTE (`noteResyncSignal`, MIP-2462). On change, we push `body` into the live Yjs doc via
    // `editor.replaceBlocks`, which syncs the restored content to
    // Hocuspocus / IDB persistence / all collaborators. Without this the
    // editor keeps rendering Yjs's existing CRDT state (the pre-restore
    // body) even though local React state was updated.
    resyncSignal?: number | string;
    /** Hides the top-right "Unwrap" toggles and the "Show comments" button, and with the button
     *  the toolbar's "Add comment" (a thread could be started that nothing could open). Off by
     *  default, so every note editor keeps them; the Skills editor turns it on (MIP-2209), where
     *  the body is instructions for a model and none of it has a use. */
    hideViewControls?: boolean;
    /** Filled with "the document as it is now", so a host that saves or goes away can read the
     *  words `setBody` has not been given yet (MIP-2454). */
    bodyReadRef?: RefObject<(() => PartialBlock[]) | null>;
};
export const GenosNoteEditor = (props: GenosNoteEditorProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        note,
        body,
        setBody,
        setNoteBodyEdited,
        setNoteBodySaved,
        noteBodySaved,
        titleSlot,
        useUISM,
        useCM,
        currentNoteMembers,
        resyncSignal,
        hideViewControls = false,
        bodyReadRef,
    } = props;

    // Editor vs. viewer toggle, decided below once the collab scope is
    // known. A `null` explicit role is the implicit owner of an unshared
    // personal note — or a role the server resolves from elsewhere (a
    // Team Note folder grant), which only `collabScope` reveals.
    // Comments stay enabled in both modes.
    const myRoleId = getMyNoteRoleId(currentNoteMembers, myself.userId);

    // The @-picker offers the whole team, matching every other editor
    // (task note, chat note, chat, task comment).
    //
    // It used to be restricted to this note's explicit
    // `NotePermissionMaster` grants, on the reasoning that a personal
    // note has no implicit access path so that list was canonical. Two
    // things broke that:
    //
    //   * this editor now also serves TEAM notes, whose access comes
    //     from the FOLDER, not per-note grants — so `currentNoteMembers`
    //     is near-empty for them and the picker offered almost nobody;
    //   * it was only ever a proxy for "don't mention someone who can't
    //     see this", which the non-member-mention prompt now handles
    //     properly — it tells you, and offers to fix it.
    const mentionableUsers = useTEM.teamMembers;

    const { mode } = useColorScheme();
    // "Ask Genos about the selected text" (MIP-1058) is offered on a page, not in a note previewed
    // inside a link modal (a task note in a task preview in one too): see `useAskGenosAvailable`.
    const askGenosAvailable = useAskGenosAvailable();
    const { accessToken } = useAuth();
    const { t } = useTranslation();
    const urlLinkModal = useUrlLinkModal();
    const editorBoxRef = useRef<HTMLDivElement>(null);
    useAnchorClickIntercept(editorBoxRef, urlLinkModal);
    // Session-only wrap toggles. See `WrapToggleButtons` for the two
    // CSS classes added to the outer Box when each is on.
    const [unwrapAll, setUnwrapAll] = useState<boolean>(false);
    const [unwrapCode, setUnwrapCode] = useState<boolean>(false);
    // Our custom comments sidebar (top-right button → docked list). Frontend
    // only: a read-only lens over the editor's existing threads.
    const [showComments, setShowComments] = useState<boolean>(false);
    // On a phone the panel is a sheet over the editor, not a column beside it (MIP-1763): the
    // title row then has no panel edge to clear. The same breakpoint as every other phone layout.
    // A narrow note pane on a wider screen (the task preview open at 1024px) gets the sheet too,
    // measured on the pane, not the window (MIP-2614).
    const isMobile = useIsMobile();
    const isPaneNarrow = useIsNarrowerThan(editorBoxRef, COMMENTS_DOCK_MIN_PANE_WIDTH);
    const commentsOverlay = isMobile || isPaneNarrow;
    const commentsDocked = showComments && !commentsOverlay;
    const commentsToggleRef = useRef<HTMLDivElement>(null);
    const closeComments = useCallback(() => {
        setShowComments(false);
        // Back to the button that opened the sheet, once it is out of the way.
        requestAnimationFrame(() => commentsToggleRef.current?.querySelector("button")?.focus());
    }, []);
    const bnBoxClassName: string = [
        `bn-note-body-box-${mode}`,
        unwrapAll && "bn-unwrap-all",
        unwrapCode && "bn-unwrap-code",
    ]
        .filter(Boolean)
        .join(" ");

    const { mentionGroups } = useMentionGroupsContext();

    // Counter wraps `uploadFile` so the editor surfaces a small
    // "Uploading n file(s)…" pill for the duration of any in-flight
    // POST. See `bnChatEditor` for the rationale.
    const { activeCount: editorUploadCount, wrap: trackUpload } = useUploadCounter();

    // Per-file size cap. See `bnChatEditor` for the rationale.
    const { rejection, dismissRejection, guardUploadFile } = useFileSizeGuard();

    // Set once the editor exists: a refused file takes its empty block with it (MIP-3694).
    const uploadEditorRef = useRef<BlockHolder | null>(null);
    const guardedUpload = guardUploadFile(
        trackUpload(async (file: File) => {
            const formData = new FormData();
            formData.append("note_attachment_file", file);
            formData.append("note_id", String(note.noteId));
            for (const [field, value] of Object.entries(note.uploadFields ?? {})) {
                formData.append(field, value);
            }
            formData.append("uploader", myself.userId);
            const uploadNoteAttachmentResponse = await fetch(`${base_url}${note.uploadPath}`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                },
                body: formData,
            });
            const uploadNoteAttachmentData = await uploadNoteAttachmentResponse.json();

            if (!uploadNoteAttachmentResponse.ok) {
                const refused = refusedUpload(uploadNoteAttachmentData, file, file.name);
                if (refused) throw refused;
                throw new Error(
                    uploadNoteAttachmentData.message || t.common.editor.attachmentUploadFailed
                );
            }

            return `${django_url}${uploadNoteAttachmentData.noteAttachmentUrl}`;
        })
    );
    const uploadFile = dropRefusedBlock(guardedUpload, (blockId) =>
        removeBlockIfThere(uploadEditorRef.current, blockId)
    );

    const dictionary = useBlockNoteDictionary();

    const documentName = `${note.documentPrefix}:${note.noteId}`;

    const {
        editor,
        provider,
        threadStore,
        collabScope,
        connectionStatus,
        offlineStopped,
        bodyLoaded,
    } = useGenosCollabEditor({
        documentName,
        ctx: {
            teamMemberProfiles: useTEM.teamMemberProfiles,
            socket,
            myself,
            setMyself,
            useUISM,
            useCM,
        },
        accessToken,
        dictionary,
        uploadFile,
        body,
    });
    uploadEditorRef.current = editor;
    const isEditable = isNoteEditable(myRoleId, collabScope) && bodyLoaded;
    // An archived project or chat is read-only, comments included (MIP-1693): the comment button is
    // not offered and the sidebar says why. The server refuses the write either way.
    const archiveState = useArchiveState();
    const commentedDocument = useMemo<CommentedDocument>(
        () => ({ kind: "note", noteType: note.noteType, noteId: note.noteId }),
        [note.noteType, note.noteId]
    );
    const commentsArchived = isNoteCommentingArchived(archiveState, note.commentHost);

    // The phone app's bar holds the comments and wrap controls (MIP-3842).
    const controlsInAppBar = useNoteViewInAppBar({
        threadStore: hideViewControls ? null : threadStore,
        showComments,
        toggleComments: () => setShowComments((prev) => !prev),
        unwrapAll,
        setUnwrapAll,
        unwrapCode,
        setUnwrapCode,
    });

    // Fan @-mentions left in inline comments out to the activity system, exactly as a note
    // body mention does. `note.commentHost` is the surface (6 my note, 7 task note, 8 chat
    // note) and its routing ids.
    useCommentMentionEmitter({
        threadStore,
        socket,
        getHost: () => ({ ...note.commentHost, noteId: note.noteId, title: note.title }),
        accessToken,
        teamId: myself.teamId,
    });

    // A link to ONE block or comment of this note (MIP-146): the menus that copy it read the
    // context, and a link that was opened at a block or a comment is acted on here.
    const noteLink = useNoteLinkApi(note);
    const deepLinkEditor = useMemo<DeepLinkEditor | null>(
        () =>
            editor
                ? {
                      getBlock: (id) => editor.getBlock(id),
                      get domElement() {
                          return editor.domElement;
                      },
                      selectThread: (id) =>
                          editor.getExtension(CommentsExtension)?.selectThread(id, true),
                  }
                : null,
        [editor]
    );
    const getThreads = useMemo(
        () => (threadStore ? () => threadStore.getThreads() : null),
        [threadStore]
    );
    useNoteDeepLink({ editor: deepLinkEditor, getThreads, note });

    const [showGifPicker, setShowGifPicker] = useState<boolean>(false);
    const insertGif = (gif: { url: string; title: string }) => {
        // Standard image block: every read surface already renders and
        // animates it (same path as an uploaded GIF file).
        // `as never`: these collab editors are strictly schema-typed (the
        // chat editors' `editor` is loose), and the PartialBlock union
        // rejects a fresh image-props literal under tsc -b.
        editor.insertBlocks(
            [{ type: "image", props: { url: gif.url, name: gif.title } }] as never,
            editor.getTextCursorPosition().block,
            "after"
        );
        setShowGifPicker(false);
    };

    // Push the restored body into the live Yjs doc when the parent bumps
    // `resyncSignal`. The signal counts per note, so an instance that is handed
    // another note only takes that note's count: a different number then is not
    // a restore (MIP-2462). The first render is skipped so we don't clobber the
    // initial seed on mount; subsequent changes correspond to a restore
    // and trigger a Yjs replace (which syncs to Hocuspocus + IDB + all
    // other collaborators).
    const restoredBodyRef = useRef(body);
    restoredBodyRef.current = body;
    const lastSeenResyncRef = useRef({ noteId: note.noteId, signal: resyncSignal });
    // A restore that came while the editor did not hold the live text (the saved copy shown
    // read-only because the server never answered, MIP-2855): applied once the text has loaded,
    // or the live document would come back without it.
    const pendingRestoreRef = useRef<{ body: typeof body } | null>(null);

    // Distinguish "real user input" from "initial sync" / "collab
    // remote update" so opening a note doesn't trigger an auto-save.
    // BlockNote fires `onChange` once the editor finishes loading the
    // initial body (and again on every Yjs sync tick), and the
    // previous version of this component called `setNoteBodyEdited(true)`
    // from inside that handler unconditionally — arming the
    // `useNoteEditorCore` debounce timer for a save no one asked for.
    // We flip this ref to true on actual DOM input events
    // (keypress, paste, drop, IME composition) and gate the
    // "edited" signal on it. The ref resets to false every time the
    // user opens a different note.
    const userInteractedRef = useRef(false);
    useEffect(() => {
        userInteractedRef.current = false;
    }, [note.noteId]);
    useEffect(() => {
        const seen = lastSeenResyncRef.current;
        lastSeenResyncRef.current = { noteId: note.noteId, signal: resyncSignal };
        if (seen.noteId !== note.noteId) pendingRestoreRef.current = null;
        else if (seen.signal !== resyncSignal) {
            pendingRestoreRef.current = { body: restoredBodyRef.current };
        }
        const pending = pendingRestoreRef.current;
        if (!pending || !editor || !bodyLoaded) return;
        pendingRestoreRef.current = null;
        // The replace below is the restore's own, already stored: not this person's edit.
        userInteractedRef.current = false;
        const next = pending.body;
        // BlockNote requires at least one block; if the restored body is
        // empty, substitute a single empty paragraph so the editor
        // visibly clears instead of silently keeping the previous content.
        const replacement = next && next.length > 0 ? next : [{ type: "paragraph" }];
        try {
            // A block the schema cannot build degrades to plain text instead of rejecting
            // the whole restored body (MIP-1601).
            const report: SanitizeReport = { degraded: 0, skipped: 0 };
            const safe = sanitizeBlocksForEditor(replacement, editor as never, report);
            logSanitizeReport("restoring the note body", report);
            // In turn: two editors of this note replacing side by side doubled it (MIP-2475).
            replaceInTurn(documentName, provider?.document, () =>
                editor.replaceBlocks(editor.document as never, safe as never)
            );
        } catch {
            // Best-effort: if the editor isn't ready yet, the next render
            // will pick up the seeded body via useCollaborativeBlockNote's
            // retry effect.
        }
    }, [resyncSignal, editor, provider, documentName, note.noteId, bodyLoaded]);

    // Debounced document→parent sync. `onChange` fires on every keystroke;
    // serializing the whole document (`editor.document`) and re-rendering
    // the parent tree synchronously in that path is what made typing lag.
    // Flushed on blur so click-away flows read the final content; Yjs is
    // the authoritative store either way.
    //
    // Timer-path commits are transitions: when the panel re-render used to
    // start right as the user kept typing, keystrokes buffered behind it
    // and appeared in a delayed burst. `startTransition` lets React abandon
    // the parent render for the urgent keystroke. The blur/flush path stays
    // synchronous — its callers read `body` immediately after flushing.
    const syncBodyToParent = useDebouncedCallback((isFlush?: boolean) => {
        const doc = editor.document as PartialBlock[];
        if (isFlush) {
            setBody(doc);
        } else {
            startTransition(() => setBody(doc));
        }
    }, editorBodySyncDelayMs());

    useEffect(() => {
        if (!bodyReadRef || !editor) return;
        bodyReadRef.current = () => editor.document as unknown as PartialBlock[];
        return () => {
            bodyReadRef.current = null;
        };
    }, [bodyReadRef, editor]);

    // State for modal
    const [opened, setOpened] = useState(false);
    const [selectedImage, setSelectedImage] = useState<string | null>(null);

    // Custom click handler
    const handleImageClick = (src: string) => {
        setSelectedImage(src);
        setOpened(true);
    };

    return (
        <NoteLinkContext.Provider value={noteLink}>
            <FileSizeRejectionSnackbar rejection={rejection} onDismiss={dismissRejection} />
            <Box
                ref={editorBoxRef}
                className={bnBoxClassName}
                // For the phone app's view (`tellWhenDrawn.ts`).
                data-note-body-loaded={bodyLoaded || undefined}
                sx={{ position: "relative" }}
                // A checkbox, a drag handle, a toolbar or the GIF picker changes the body
                // with no key pressed (MIP-2819).
                onPointerDownCapture={() => {
                    userInteractedRef.current = true;
                }}
            >
                {/* Anchored bottom-right because the Comments toggle already
                lives at top-right of this editor. */}
                <FileUploadStatusBadge count={editorUploadCount} placement="bottom-right" />
                {/* Comments-sidebar toggle, pinned to the very top-right
                    corner. When the sidebar is open the cluster below shifts
                    left to clear the panel; this button stays put as the
                    open/close affordance. */}
                {!controlsInAppBar && threadStore && !hideViewControls && (
                    <Box
                        ref={commentsToggleRef}
                        sx={{
                            position: "absolute",
                            top: 8,
                            right: 8,
                            zIndex: 11,
                            ...headerTouchTargetsSx,
                        }}
                    >
                        <CommentsSidebarToggle
                            open={showComments}
                            threadStore={threadStore}
                            onToggle={() => setShowComments((prev) => !prev)}
                        />
                    </Box>
                )}
                <Box
                    sx={{
                        position: "absolute",
                        // Centred on the Comments toggle (top 8, 32px): the row is 40px tall.
                        // The body's scroller starts below the row, `--note-header-h` down
                        // (App.css, MIP-1668): that must stay at least top + minHeight, here and
                        // in the touch override below. NoteTitleBandMIP1668.test holds the two.
                        top: 4,
                        minHeight: 40,
                        // Starts where the body text starts, so the title lines up with it.
                        left: "var(--note-body-start, 50px)",
                        // Closed: 52px clears the comment toggle at right:8.
                        // Open: the toggle sits over the sidebar header instead,
                        // so the cluster only needs to clear the panel's left
                        // edge — a snug 12px gap, not another 52.
                        right: commentsDocked ? COMMENTS_SIDEBAR_WIDTH + 12 : 52,
                        // Above the editor: the title used to sit at 100 on its own.
                        zIndex: 100,
                        // The buttons are 44px on a touch screen (MIP-1319): the row is 44px
                        // tall, centred on the 44px comments toggle (top 8), and clears that
                        // toggle, not the 32px one.
                        "@media (pointer: coarse)": {
                            ...headerTouchTargetsSx["@media (pointer: coarse)"],
                            top: 8,
                            minHeight: 44,
                            right: commentsDocked ? COMMENTS_SIDEBAR_WIDTH + 12 : 60,
                        },
                        // With no button in the corner, the title has the whole width.
                        ...(controlsInAppBar && { "&&": { right: 12 } }),
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: 1,
                        transition: "right 0.15s ease",
                        // The row is wide; only what is IN it takes clicks, never the empty
                        // stretch over the editor.
                        pointerEvents: "none",
                        "& > *": { pointerEvents: "auto" },
                    }}
                >
                    {titleSlot}
                    {/* "Saved" chip lives in the same row as the wrap
                        toggles. Anchored here instead of in the
                        parent (NoteEditor) so the two affordances stay
                        adjacent across every layout. Never shrunk: it is the
                        title that gives way. */}
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
                        <OfflineChip status={connectionStatus} stopped={offlineStopped} />
                        {noteBodySaved && (
                            <Chip
                                color="neutral"
                                size="sm"
                                startDecorator={<CheckIcon sx={{ fontSize: 14 }} />}
                                variant="soft"
                                sx={{
                                    fontWeight: 500,
                                    fontSize: rem(13),
                                    "--Chip-paddingInline": "10px",
                                    animation: "fadeIn 0.3s ease-in-out",
                                    "@keyframes fadeIn": {
                                        from: { opacity: 0, transform: "scale(0.95)" },
                                        to: { opacity: 1, transform: "scale(1)" },
                                    },
                                }}
                            >
                                {t.notes.editor.savedChip}
                            </Chip>
                        )}
                        {!controlsInAppBar && !hideViewControls && (
                            <WrapToggleButtons
                                setUnwrapAll={setUnwrapAll}
                                setUnwrapCode={setUnwrapCode}
                                unwrapAll={unwrapAll}
                                unwrapCode={unwrapCode}
                            />
                        )}
                    </Box>
                </Box>

                <GifPicker
                    pickerLeftPosition="calc(50vw - 170px)"
                    pickerTopPosition="15vh"
                    setShowGifPicker={setShowGifPicker}
                    showGifPicker={showGifPicker}
                    useFixedPosition={true}
                    onSelect={insertGif}
                />
                <BlockNoteView
                    className="bn-box"
                    comments={false}
                    editable={isEditable}
                    editor={editor as never}
                    emojiPicker={false}
                    // A custom "/" SuggestionMenuController is mounted below —
                    // the built-in menu must be off or BOTH render on "/",
                    // stacking duplicate group labels (the "Media x3" bug).
                    formattingToolbar={false}
                    renderEditor={false}
                    sideMenu={false}
                    slashMenu={false}
                    theme={mode === "dark" ? "dark" : "light"}
                    data-changing-font-demo
                    onChange={(_editor, { getChanges }) => {
                        // Heavy work (serialize + parent re-render) is
                        // debounced off the keystroke path; the cheap
                        // edited/saved flags stay synchronous (no-ops after
                        // the first keystroke), preserving auto-save
                        // semantics.
                        syncBodyToParent.run();
                        // Only count this as a real edit if the user
                        // has actually typed / pasted / dropped since
                        // opening the note. See `userInteractedRef`
                        // above for the rationale.
                        // What arrives from the shared document (an agent's write, another
                        // person, the first sync) is not this person's edit (MIP-2819).
                        if (
                            userInteractedRef.current &&
                            setNoteBodyEdited &&
                            !isFromElsewhere(getChanges()) &&
                            !seedingEditors.has(_editor)
                        ) {
                            setNoteBodyEdited(true);
                            if (setNoteBodySaved) {
                                setNoteBodySaved(false);
                            }
                        }
                    }}
                >
                    <div
                        className="bn-editor-with-sidebar"
                        onBlur={() => syncBodyToParent.flush()}
                        onBeforeInput={() => {
                            userInteractedRef.current = true;
                        }}
                        onClick={(e) => {
                            // Anchor clicks → useAnchorClickIntercept on
                            // editorBoxRef (native capture phase). This
                            // handler only deals with image clicks.
                            const target = e.target as HTMLElement;
                            if (
                                target.tagName === "IMG" &&
                                !target.hasAttribute("data-custom-emoji")
                            ) {
                                // (custom emoji are inline <img>s, not
                                // zoomable/downloadable image blocks)
                                handleImageClick((target as HTMLImageElement).src);
                            }
                        }}
                        onCompositionStart={() => {
                            userInteractedRef.current = true;
                        }}
                        onDrop={() => {
                            userInteractedRef.current = true;
                        }}
                        onKeyDown={(event) => {
                            // Ignore plain modifier-only events (Shift,
                            // Ctrl, Cmd, Meta) — they shouldn't mark
                            // the note as "edited" by themselves.
                            if (
                                event.key !== "Shift" &&
                                event.key !== "Control" &&
                                event.key !== "Meta" &&
                                event.key !== "Alt"
                            ) {
                                userInteractedRef.current = true;
                            }
                        }}
                        onPaste={() => {
                            userInteractedRef.current = true;
                        }}
                    >
                        <div className="bn-editor-section">
                            <BlockNoteViewEditor>
                                {isEditable && (
                                    <SideMenuController
                                        sideMenu={(props) => (
                                            <PhoneSelectionSideMenu editor={editor}>
                                                <SideMenu
                                                    {...props}
                                                    dragHandleMenu={CustomDragHandleMenu}
                                                />
                                            </PhoneSelectionSideMenu>
                                        )}
                                    />
                                )}
                                <FormattingToolbarController
                                    formattingToolbar={() => (
                                        <GenosDocumentToolbar
                                            editor={editor}
                                            isEditable={isEditable}
                                            setShowGifPicker={setShowGifPicker}
                                            askSource={
                                                askGenosAvailable
                                                    ? {
                                                          kind: "note",
                                                          noteType: note.noteType,
                                                          noteId: note.noteId,
                                                          label: note.title,
                                                      }
                                                    : null
                                            }
                                            hasComments={
                                                !!threadStore &&
                                                !commentsArchived &&
                                                !hideViewControls
                                            }
                                        />
                                    )}
                                />

                                {isEditable && (
                                    <GenosSuggestionMenus
                                        editor={editor}
                                        slash={{ preset: "document", setShowGifPicker }}
                                        getMentionSources={() => ({
                                            teamMemberProfiles: useTEM.teamMemberProfiles,
                                            teamMembers: mentionableUsers,
                                            myselfUserId: myself.userId,
                                            mentionGroups,
                                        })}
                                    />
                                )}

                                {threadStore && (
                                    <CommentsWithMentions
                                        host={commentedDocument}
                                        myselfUserId={myself.userId}
                                        teamMemberProfiles={useTEM.teamMemberProfiles}
                                        teamMembers={mentionableUsers}
                                    />
                                )}
                            </BlockNoteViewEditor>
                        </div>
                        {threadStore && (
                            <CommentsSidebar
                                archived={commentsArchived}
                                open={showComments}
                                overlay={commentsOverlay}
                                onClose={closeComments}
                            />
                        )}
                    </div>
                </BlockNoteView>

                {/* A viewer has no drag-handle menu to copy a block's link from (MIP-1650). */}
                {!isEditable && <ReadOnlyBlockLinkButton boxRef={editorBoxRef} />}

                <ImageZoomModal
                    filenameStem={note.imageFilenameStem}
                    src={opened ? selectedImage : null}
                    onClose={() => setOpened(false)}
                />
            </Box>
        </NoteLinkContext.Provider>
    );
};
