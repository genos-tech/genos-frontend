import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "../../App.css";

import {
    startTransition,
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type RefObject,
} from "react";
import { PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { FormattingToolbarController, SideMenu, SideMenuController } from "@blocknote/react";
import { Box } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useInsertSelectedEmoji } from "./utils/useInsertSelectedEmoji";

import { useAuth } from "../../context/authState";
import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import { isNoteCommentingArchived, useArchiveState } from "../../features/archive/archiveState";
import { noteTypedPrUrls } from "../../features/integrations/utils/typedPrUrls";
import {
    dropRefusedBlock,
    refusedUpload,
    removeBlockIfThere,
    type BlockHolder,
} from "../../features/safety/filterLine/uploadRefusals";
import { isThinTaskBody } from "../../features/tasks/utils/taskBodyWords";
import { hasAppBar, useAppBar } from "../../features/webPart/appBar";
import { webPartView } from "../../features/webPart/webPart";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../hooks/common/UrlLinkModalContext";
import { useAnchorClickIntercept } from "../../hooks/common/useAnchorClickIntercept";
import { useDebouncedCallback } from "../../hooks/common/useDebouncedCallback";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../i18n";
import { UserProps } from "../../types/admin";
import { ImageZoomModal } from "../messageBody/ImageZoomModal";
import { FileSizeRejectionSnackbar } from "../ui/feedback/FileSizeRejectionSnackbar";
import { FileUploadStatusBadge } from "../ui/feedback/FileUploadProgress";
import { useFileSizeGuard } from "../ui/feedback/useFileSizeGuard";
import { useUploadCounter } from "../ui/feedback/useUploadCounter";
import { GifPicker } from "../ui/gif/GifPicker";
import { LoadingDots } from "../ui/misc/LoadingIndicator";
import { useBlockNoteDictionary } from "./blockNoteI18n";
import { insertEmojiValue } from "./customEmojiHelpers";
import { GenosSuggestionMenus } from "./genos/GenosSuggestionMenus";
import { GenosDocumentToolbar } from "./genos/GenosToolbars";
import { useGenosCollabEditor } from "./genos/useGenosEditor";
import { editorBodySyncDelayMs } from "./sub/bodySync";
import { CommentsWithMentions, type CommentedDocument } from "./sub/CommentEditorWithMentions";
import { CustomDragHandleMenu } from "./sub/CustomDragHandleMenu";
import { isFromElsewhere, seedingEditors } from "./sub/remoteChange";
import { useCommentMentionEmitter } from "./sub/useCommentMentionEmitter";
import { useEditorName } from "./sub/useEditorName";
import { wrapViews } from "./sub/useNoteViewInAppBar";
import { WrapToggleButtons } from "./sub/WrapToggleButtons";

const base_url = import.meta.env.VITE_API_BASE_URL;
const django_url = import.meta.env.VITE_DJANGO_URL;

// Approximate the rendered row count of a BlockNote document so the editor
// height can grow with content. Pure + module-level so it can seed the
// initial height synchronously from the `body` prop (see BnTaskPreview) —
// the collaborative `editor.document` is empty until Yjs hydrates.
type CountableNode = {
    type?: string;
    children?: CountableNode[];
    content?: { text?: string }[];
};
const countLines = (nodes: CountableNode[]): number => {
    let count = 0;
    for (const node of nodes) {
        count += 1; // count the current node itself
        if (node.children?.length) {
            count += countLines(node.children); // recursive call
        }
        if (node.content && node.content[0]) {
            if (node.content[0].text) {
                count += node.content[0].text.split("\n").length;
            }
        }
        // Add 10 lines for each image to avoid scroll issues.
        if (node.type === "image") {
            count += 10;
        }
    }
    return count;
};

type BnTaskPreviewProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    taskId: number;
    /** The task's project: an archived project closes the body's comments (MIP-1693). */
    projectId?: number | null;
    body: any[];
    setBody: (text: PartialBlock[]) => void;
    setTaskBodyEdited?: (value: boolean) => void;
    setTaskBodySaved?: (value: boolean) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    /** Called once after the BlockNote editor instance is ready. Used by the
     *  task creation form so it can imperatively swap templates via
     *  `editor.replaceBlocks(...)`. */
    onEditorReady?: (editor: unknown) => void;
    /** Filled with "run the pending body sync now", so a host that is about to save or to go
     *  away can read the last words typed (MIP-2443). */
    flushRef?: RefObject<(() => void) | null>;
    /** The create form: nothing is saved yet, so there is nothing to wait for (MIP-2838). */
    isNewTask?: boolean;
    /** Told, once the body has loaded and after each pause in typing, whether it is still thin. */
    onThinChange?: (thin: boolean) => void;
    /** Shown, never typed into. */
    readOnly?: boolean;
};
export const BnTaskPreview = (props: BnTaskPreviewProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        taskId,
        projectId,
        body,
        setBody,
        setTaskBodyEdited,
        setTaskBodySaved,
        useCM,
        useUISM,
        onEditorReady,
        flushRef,
        isNewTask = false,
        onThinChange,
        readOnly = false,
    } = props;

    const { mode } = useColorScheme();
    // Session-only wrap toggles. See `WrapToggleButtons` for the two
    // CSS classes added to the outer Box when each is on.
    const [unwrapAll, setUnwrapAll] = useState<boolean>(false);
    const [unwrapCode, setUnwrapCode] = useState<boolean>(false);
    const bnBoxClassName: string = [
        `bn-task-body-box-${mode}`,
        unwrapAll && "bn-unwrap-all",
        unwrapCode && "bn-unwrap-code",
    ]
        .filter(Boolean)
        .join(" ");
    const { accessToken } = useAuth();
    const { t } = useTranslation();
    // The phone app's screen for a description alone: the two views are in its bar (MIP-3842).
    const viewsInAppBar = hasAppBar() && webPartView() === "description";
    useAppBar(
        20,
        viewsInAppBar
            ? {
                  menu: [wrapViews({ t, unwrapAll, setUnwrapAll, unwrapCode, setUnwrapCode })],
              }
            : null
    );
    const urlLinkModal = useUrlLinkModal();

    const { mentionGroups } = useMentionGroupsContext();

    // See `bnChatEditor` for the rationale on `useUploadCounter`.
    const { activeCount: editorUploadCount, wrap: trackUpload } = useUploadCounter();

    // Per-file size cap. See `bnChatEditor` for the rationale.
    const { rejection, dismissRejection, guardUploadFile } = useFileSizeGuard();

    // Set once the editor exists: a refused file takes its empty block with it (MIP-3694).
    const uploadEditorRef = useRef<BlockHolder | null>(null);
    const guardedUpload = guardUploadFile(
        trackUpload(async (file: File) => {
            const formData = new FormData();
            formData.append("body_attachment_file", file);
            formData.append("task_id", String(taskId));
            formData.append("uploader", myself.userId);
            const uploadTaskBodyAttachmentResponse = await fetch(
                `${base_url}/task/body/attachment/`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                    },
                    body: formData,
                }
            );
            const uploadTaskBodyAttachmentData = await uploadTaskBodyAttachmentResponse.json();

            if (!uploadTaskBodyAttachmentResponse.ok) {
                const refused = refusedUpload(uploadTaskBodyAttachmentData, file, file.name);
                if (refused) throw refused;
                throw new Error(
                    uploadTaskBodyAttachmentData.message ||
                        t.common.editor.taskBodyAttachmentUploadFailed
                );
            }

            return `${django_url}${uploadTaskBodyAttachmentData.taskBodyAttachmentUrl}`;
        })
    );
    const uploadFile = dropRefusedBlock(guardedUpload, (blockId) =>
        removeBlockIfThere(uploadEditorRef.current, blockId)
    );

    const dictionary = useBlockNoteDictionary();

    const documentName = `task-body:${taskId}`;
    const commentedDocument = useMemo<CommentedDocument>(
        () => ({ kind: "task", taskId }),
        [taskId]
    );

    const { editor, threadStore, bodyLoaded, bodyLoading } = useGenosCollabEditor({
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

    // Fan @-mentions left in inline comments out to the activity system,
    // exactly as a task-body mention does. Host = task body (surface 5);
    // `projectId` is unknown in this editor (only `taskId` is a prop), so
    // Django backfills it from the task FK — the same point it backfills
    // `displayId`.
    // An archived project is read-only, comments included (MIP-1693): no comment button. The server
    // refuses the write either way.
    const archiveState = useArchiveState();
    const commentsArchived = isNoteCommentingArchived(archiveState, { projectId });

    useCommentMentionEmitter({
        threadStore,
        socket,
        getHost: () => ({ surfaceType: 5, taskId }),
        accessToken,
        teamId: myself.teamId,
    });

    // Forward the editor instance to the parent the first time it becomes
    // available. CreateTaskForm uses this to swap templates imperatively.
    const editorReadyRef = useRef(false);
    useEffect(() => {
        if (editor && !editorReadyRef.current && onEditorReady) {
            editorReadyRef.current = true;
            onEditorReady(editor);
        }
    }, [editor, onEditorReady]);

    // Same real-user-input gate as the note editors (see `bnMyNoteEditor`):
    // BlockNote's `onChange` also fires on the initial body load and every
    // Yjs sync tick, and the ungated `setTaskBodyEdited(true)` from those
    // fires is what forced TaskPreview to grow its `isBodyDirty` defense.
    // Gating at the source keeps the flag honest.
    const userInteractedRef = useRef(false);
    useEffect(() => {
        userInteractedRef.current = false;
    }, [taskId]);

    const [, setShowEmojiPicker] = useState<boolean>(false);
    const [showGifPicker, setShowGifPicker] = useState<boolean>(false);
    const [selectedEmoji] = useState<string | null>(null);
    const insertEmoji = (emoji: string) => {
        // ":name:" shortcodes from the picker's Team Emoji category
        // become customEmoji inline nodes; unicode stays plain text.
        insertEmojiValue(editor, emoji);
        setShowEmojiPicker(false);
    };
    const insertGif = (gif: { url: string; title: string }) => {
        // Standard image block: every read surface already renders and
        // animates it (same path as an uploaded GIF file).
        // `as any`: these collab editors are strictly schema-typed (the
        // chat editors' `editor` is loose), and the PartialBlock union
        // rejects a fresh image-props literal under tsc -b. Same idiom
        // as the `editor as any` these files already use for
        // BlockNoteView.
        (editor as any).insertBlocks(
            [{ type: "image", props: { url: gif.url, name: gif.title } }],
            editor.getTextCursorPosition().block,
            "after"
        );
        setShowGifPicker(false);
    };

    // Editor height grows with the (approximate) rendered row count. Derive
    // it straight from the `body` prop — the persisted task content that also
    // seeds the collaborative doc — so the height is correct on the FIRST
    // paint. The old approach measured `editor.document` in a mount effect,
    // but the collaborative doc is still empty at mount (Yjs hydrates ~0.5s
    // later via IndexedDB/WebSocket), so the editor opened at the CSS default
    // 500px and only snapped to the right height once `onChange` → `setBody`
    // recomputed it — the "open → re-render" jump. `body` tracks the editor
    // after every debounced sync (see `syncBodyToParent`), so deriving from it
    // stays correct during editing too, off the keystroke path.
    const numEditorLines = useMemo(() => countLines(body ?? []), [body]);
    const editorHeight: number = Math.min(Math.max(numEditorLines - 13, 0) * 20 + 500, 1000);

    const editorRef = useRef<HTMLDivElement>(null);
    useAnchorClickIntercept(editorRef, urlLinkModal);

    // Debounced document→parent sync. `onChange` fires on every keystroke;
    // serializing the whole document (`editor.document`), walking it for the
    // line count, and re-rendering the parent tree synchronously in that path
    // is what made typing lag. The document is read ONCE when the timer
    // fires, off the keystroke path. Flushed on blur so click-away flows
    // (e.g. the Create-Task submit button reading `body` state) see the
    // final content.
    //
    // Timer-path commits are transitions: `setBody` re-renders the whole
    // TaskPreview / CreateTaskForm tree, and when that render used to start
    // right as the user kept typing, the keystrokes buffered behind it and
    // appeared in a delayed burst. `startTransition` lets React abandon the
    // in-progress parent render for the urgent keystroke and redo it after.
    // The blur/flush path stays synchronous — its callers read `body`
    // immediately after flushing.
    const syncBodyToParent = useDebouncedCallback((isFlush?: boolean) => {
        const doc: any[] = editor.document;
        if (bodyLoaded) onThinChange?.(isThinTaskBody(doc));
        const commit = () => {
            // `numEditorLines`/height derive from `body` (see above), so
            // committing the doc to the parent also drives the height.
            setBody(doc);
        };
        if (isFlush) {
            commit();
        } else {
            startTransition(commit);
        }
    }, editorBodySyncDelayMs());

    // A body that arrives and is not touched fires no change.
    useEffect(() => {
        if (bodyLoaded) onThinChange?.(isThinTaskBody(editor.document));
    }, [bodyLoaded, editor, onThinChange]);

    const flushBodySync = syncBodyToParent.flush;
    useEffect(() => {
        if (!flushRef) return;
        flushRef.current = flushBodySync;
        return () => {
            flushRef.current = null;
        };
    }, [flushRef, flushBodySync]);

    useInsertSelectedEmoji(selectedEmoji, insertEmoji);
    useEditorName(editor, t.common.editor.descriptionBoxName);

    // State for modal
    const [opened, setOpened] = useState(false);
    const [selectedImage, setSelectedImage] = useState<string | null>(null);

    // Custom click handler
    const handleImageClick = (src: string) => {
        setSelectedImage(src);
        setOpened(true);
    };

    return (
        <>
            <FileSizeRejectionSnackbar rejection={rejection} onDismiss={dismissRejection} />
            <Box
                ref={editorRef}
                className={bnBoxClassName}
                // Set the height CSS var inline (not via a post-paint effect)
                // so the FIRST paint already has the content-derived height.
                style={{ "--task-body-editor-height": `${editorHeight}px` } as CSSProperties}
                sx={{ position: "relative" }}
                // A checkbox, a drag handle, a toolbar or the GIF picker changes the body
                // with no key pressed (MIP-2806).
                onPointerDownCapture={() => {
                    userInteractedRef.current = true;
                }}
            >
                <FileUploadStatusBadge count={editorUploadCount} />
                {!viewsInAppBar && (
                    <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 10 }}>
                        <WrapToggleButtons
                            setUnwrapAll={setUnwrapAll}
                            setUnwrapCode={setUnwrapCode}
                            unwrapAll={unwrapAll}
                            unwrapCode={unwrapCode}
                        />
                    </Box>
                )}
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
                    editable={!readOnly && (isNewTask || bodyLoaded)}
                    editor={editor as any}
                    emojiPicker={false}
                    formattingToolbar={false}
                    // A custom "/" SuggestionMenuController is mounted below —
                    // the built-in menu must be off or BOTH render on "/",
                    // stacking duplicate group labels (the "Media x3" bug).
                    sideMenu={false}
                    // `false` so the custom `<SideMenuController>` below
                    // is the only side-menu controller attached. When
                    // this is `true`, BlockNote registers its own
                    // internal side menu and the custom one (with
                    // CustomDragHandleMenu) silently never wires up —
                    // hovering a line shows nothing. Mirrors the
                    // bnMyNoteEditor / bnTaskNoteEditor / bnChatNoteEditor
                    // setup.
                    slashMenu={false}
                    theme={mode === "dark" ? "dark" : "light"}
                    data-changing-font-demo
                    onBlur={() => syncBodyToParent.flush()}
                    onBeforeInput={() => {
                        userInteractedRef.current = true;
                    }}
                    onChange={(changedEditor, { getChanges }) => {
                        // Heavy work (serialize + line count + parent
                        // re-render) is debounced off the keystroke path.
                        syncBodyToParent.run();
                        // The edited/saved flags live in TaskPreview — a
                        // ~2.4k-line subtree. They're no-ops while their
                        // values are unchanged, but right after a save
                        // cycle (autosave sets saved=true / edited=false)
                        // the next keystroke's flips are REAL updates, and
                        // a synchronous render of that subtree landed in
                        // the keystroke path — one visible input hitch per
                        // save cycle. Transition-wrapped, the render yields
                        // to typing; the 3s autosave loop reads the flag
                        // well after the transition commits.
                        // What arrives from the shared document (an agent's write, another
                        // person, the first sync) is not this person's edit: saving it back
                        // recorded one in their name (MIP-2806).
                        if (!userInteractedRef.current || seedingEditors.has(changedEditor))
                            return;
                        const changes = getChanges();
                        if (isFromElsewhere(changes)) return;
                        noteTypedPrUrls(
                            taskId,
                            changes.filter((change) => change.source.type !== "yjs-remote")
                        );
                        if (setTaskBodyEdited) {
                            startTransition(() => {
                                setTaskBodyEdited(true);
                                if (setTaskBodySaved) {
                                    setTaskBodySaved(false);
                                }
                            });
                        }
                    }}
                    onClick={(e) => {
                        // Anchor clicks → useAnchorClickIntercept on
                        // editorRef (native capture phase). This handler
                        // only deals with image clicks.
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
                    <SideMenuController
                        sideMenu={(props) => (
                            <SideMenu {...props} dragHandleMenu={CustomDragHandleMenu} />
                        )}
                    />
                    <FormattingToolbarController
                        formattingToolbar={() => (
                            <GenosDocumentToolbar
                                editor={editor}
                                hasComments={!!threadStore && !commentsArchived}
                                setShowGifPicker={setShowGifPicker}
                            />
                        )}
                    />

                    <GenosSuggestionMenus
                        editor={editor}
                        slash={{ preset: "document", setShowGifPicker }}
                        getMentionSources={() => ({
                            teamMemberProfiles: useTEM.teamMemberProfiles,
                            teamMembers: useTEM.teamMembers,
                            myselfUserId: myself.userId,
                            mentionGroups,
                        })}
                    />

                    {threadStore && (
                        <CommentsWithMentions
                            host={commentedDocument}
                            myselfUserId={myself.userId}
                            teamMemberProfiles={useTEM.teamMemberProfiles}
                            teamMembers={useTEM.teamMembers}
                        />
                    )}
                </BlockNoteView>

                {/* The text is still on its way (MIP-3043): a "Loading…" view over the empty,
                    read-only editor. The surface is the editor's own, so it is drawn at once and
                    nothing blinks; the dots and caption fade in after a beat, so a body that
                    arrives at once never shows them. Not on the create form (nothing to wait
                    for), and not over a saved copy shown offline: that is readable text. */}
                {!isNewTask && bodyLoading && (
                    <Box
                        data-testid="task-body-loading"
                        sx={{
                            position: "absolute",
                            inset: 0,
                            zIndex: 5,
                            display: "flex",
                            alignItems: "flex-start",
                            justifyContent: "flex-start",
                            // The editor's own padding, so the words land where the first line will.
                            p: "30px 50px",
                            bgcolor: "var(--editor-bg)",
                            pointerEvents: "none",
                        }}
                    >
                        <LoadingDots label={t.common.feedback.loading} />
                    </Box>
                )}

                <ImageZoomModal
                    filenameStem="task-preview-image"
                    src={opened ? selectedImage : null}
                    onClose={() => setOpened(false)}
                />
            </Box>
        </>
    );
};
