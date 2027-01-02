import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "../../App.css";

import { useCallback, useEffect, useRef, useState } from "react";
import { BlockNoteView } from "@blocknote/mantine";
import { Box, IconButton } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import {
    hasSendableContent,
    withoutTrailingBlank,
    withTrailingBlank,
} from "./utils/messageBlocks";
import { useInsertSelectedEmoji } from "./utils/useInsertSelectedEmoji";

import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import { FilterLine } from "../../features/safety/filterLine/FilterLine";
import { refusalFrom } from "../../features/safety/filterLine/textRefusal";
import { isSafetyOn } from "../../features/safety/safetySwitch";
import { useAiAskSupported } from "../../features/tasks/hooks/useTaskAiAsks";
import { emitTaskTouched } from "../../features/tasks/services/taskEvents";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../hooks/common/UrlLinkModalContext";
import { useAnchorClickIntercept } from "../../hooks/common/useAnchorClickIntercept";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../i18n";
import { emitRequestError } from "../../services/requestErrorNotifier";
import { UserProps } from "../../types/admin";
import { TaskCommentProps } from "../../types/tasks";
import { EmojiPicker } from "../ui/emoji/EmojiPicker";
import { GifPicker } from "../ui/gif/GifPicker";
import { useBlockNoteDictionary } from "./blockNoteI18n";
import { countEditorLines, useChatComposer } from "./composer/useChatComposer";
import { insertEmojiValue } from "./customEmojiHelpers";
import { useGenosSchema } from "./genos/genosSchema";
import { GenosSuggestionMenus } from "./genos/GenosSuggestionMenus";
import { GenosChatToolbar } from "./genos/GenosToolbars";
import { useEditorName } from "./sub/useEditorName";

/** How long Save waits for the real-time server before it says the change did not go through. */
const ANSWER_TIMEOUT_MS = 15000;

type BnUpdateTaskCommentEditorProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    projectId?: number;
    projectName?: string;
    taskId?: number;
    // Human-readable parent task id ("<code>-<n>") forwarded on the
    // outgoing `task_comment` PUT so the backend's derived activity
    // payload can stamp it onto the chat-activity-sidebar entry. Without
    // this the activity item for a comment edit falls back to "#<taskId>".
    taskDisplayId?: string | null;
    isPrivate?: boolean;
    setTaskUpdated?: (value: boolean) => void;
    targetComment: TaskCommentProps;
    isInEdit: boolean;
    setIsInEdit: (value: boolean) => void;
    useUISM: UIStateManagementState;
    taskCommentLines: number;
    setTaskCommentLines: (value: number) => void;
    useCM: ChatManagementState;
    useTM: TaskManagementState;
};

export const BnUpdateTaskCommentEditor = (props: BnUpdateTaskCommentEditorProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        projectId,
        projectName,
        isPrivate,
        taskId,
        taskDisplayId,
        setTaskUpdated,
        targetComment,
        isInEdit,
        setIsInEdit,
        taskCommentLines,
        setTaskCommentLines,
        useUISM,
        useCM,
        useTM,
    } = props;
    const { mode } = useColorScheme();
    const { t } = useTranslation();
    const offerAiApp = useAiAskSupported(taskId);
    const isMobile = useIsMobile();
    const urlLinkModal = useUrlLinkModal();
    const editorBoxRef = useRef<HTMLDivElement>(null);
    useAnchorClickIntercept(editorBoxRef, urlLinkModal);
    const bnBoxClassName: string = `bn-task-comment-box-${mode}`;

    const { mentionGroups } = useMentionGroupsContext();

    // The shared Genos schema (`genos/genosSchema.ts`), built once per mount:
    // `useCreateBlockNote` keeps the first schema it is given.
    const schema = useGenosSchema(
        {
            teamMemberProfiles: useTEM.teamMemberProfiles,
            socket,
            myself,
            setMyself,
            useUISM,
            useCM,
        },
        "mount"
    );

    const dictionary = useBlockNoteDictionary();
    // Without the stored trailing blank line (MIP-1039; see bnUpdateEditor).
    const initialContent = withoutTrailingBlank(targetComment.commentBody);
    const [numEditorLines, setNumEditorLines] = useState<number>(0);

    // Edit in place, no inline uploads (no `uploads`), no draft: the shared composer pipeline
    // for the editor, Send state and the chord; the host closes the editor itself.
    const composer = useChatComposer({
        schema,
        dictionary,
        initialContent,
        initialCanSend: hasSendableContent(targetComment.commentBody),
        onLinesChange: setNumEditorLines,
        canSubmit: () => !!socket,
        clear: "never",
        // Save and Cmd/Ctrl+Enter both close the editor right after firing the save. With the
        // content filter on, only after the server has taken it (MIP-3694).
        onSendAttempt: () => setIsInEdit(false),
        waitForAnswer: isSafetyOn,
        linePlace: `edit-task-comment:${taskId}:${targetComment.commentId}`,
        submit: (blocks, answer) => {
            const waiting = isSafetyOn();
            return new Promise<false | void>((resolve) => {
                const giveUp = waiting
                    ? setTimeout(() => {
                          emitRequestError("actionFailed");
                          resolve(false);
                      }, ANSWER_TIMEOUT_MS)
                    : undefined;
                socket?.emit(
                    "task_comment",
                    {
                        method_type: "PUT",
                        project_id: projectId,
                        project_name: projectName,
                        task_id: taskId,
                        // Mirrors the POST-side emit in bnTaskCommentEditor so the
                        // derived activity broadcast carries the friendly task id.
                        display_id: taskDisplayId,
                        comment_id: targetComment.commentId,
                        comment_body: withTrailingBlank(blocks),
                        is_private: isPrivate || false,
                    },
                    (ack?: { ok?: boolean; refusal?: unknown }) => {
                        clearTimeout(giveUp);
                        const refusal = refusalFrom(ack?.refusal);
                        if (refusal) {
                            answer.refused(refusal);
                            resolve(false);
                            return;
                        }
                        useTM.setIsTaskCommentUpdated({ isUpdate: true, scrollToBottom: true });
                        emitTaskTouched(Number(taskId), "comment");
                        if (waiting && ack?.ok === false) {
                            emitRequestError("actionFailed");
                            resolve(false);
                            return;
                        }
                        resolve();
                    }
                );
            });
        },
    });
    const { editor } = composer;
    // Latest editor for effects that must keep their own trigger deps.
    const editorRef = useRef(editor);
    useEffect(() => {
        editorRef.current = editor;
    });

    const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
    const [showGifPicker, setShowGifPicker] = useState<boolean>(false);
    const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);
    const insertEmoji = (emoji: string) => {
        // ":name:" shortcodes from the picker's Team Emoji category
        // become customEmoji inline nodes; unicode stays plain text.
        insertEmojiValue(editor, emoji);
        setShowEmojiPicker(false);
    };
    const insertGif = (gif: { url: string; title: string }) => {
        // Standard image block: every read surface already renders and
        // animates it (same path as an uploaded GIF file).
        editor.insertBlocks(
            [{ type: "image", props: { url: gif.url, name: gif.title } }],
            editor.getTextCursorPosition().block,
            "after"
        );
        setShowGifPicker(false);
    };

    // Mirror the local line count back up to the task page. Editor
    // height is now controlled by App.css min/max-height bounds.
    const taskCommentLinesRef = useRef(taskCommentLines);
    const setTaskCommentLinesRef = useRef(setTaskCommentLines);
    useEffect(() => {
        taskCommentLinesRef.current = taskCommentLines;
        setTaskCommentLinesRef.current = setTaskCommentLines;
    });
    useEffect(() => {
        if (numEditorLines !== taskCommentLinesRef.current) {
            setTaskCommentLinesRef.current(numEditorLines);
        }
    }, [numEditorLines]);

    // Initial num of lines
    useEffect(() => {
        setNumEditorLines(countEditorLines(editorRef.current.document));
    }, []);

    useInsertSelectedEmoji(selectedEmoji, insertEmoji);
    useEditorName(editor, t.common.editor.commentBoxName);

    useEffect(() => {
        if (isInEdit === false) {
            editorRef.current.replaceBlocks(editorRef.current.document, []);
        }
    }, [isInEdit, taskId]);

    const boxRef = useRef<HTMLDivElement>(null);
    // Picker is rendered via portal into document.body with position:fixed so it
    // can never be clipped by an overflow:hidden ancestor and always stacks on top.
    // We anchor its viewport coordinates so it sits directly ABOVE the comment
    // editor box, with safe-area clamping to keep it inside the window.
    const PICKER_WIDTH = 360;
    const PICKER_HEIGHT = 440;
    const PICKER_MARGIN = 8;
    const [pickerTopPosition, setPickerTopPosition] = useState<number>(0);
    const [pickerLeftPosition, setPickerLeftPosition] = useState<number>(0);

    const updatePickerPosition = useCallback(() => {
        if (!boxRef.current) return;
        const rect = boxRef.current.getBoundingClientRect();
        const top = Math.max(PICKER_MARGIN, rect.top - PICKER_HEIGHT - PICKER_MARGIN);
        const maxLeft = Math.max(PICKER_MARGIN, window.innerWidth - PICKER_WIDTH - PICKER_MARGIN);
        const left = Math.min(Math.max(PICKER_MARGIN, rect.left), maxLeft);
        setPickerTopPosition(top);
        setPickerLeftPosition(left);
    }, []);

    useEffect(() => {
        if (!showEmojiPicker && !showGifPicker) return;
        updatePickerPosition();
        window.addEventListener("resize", updatePickerPosition);
        // Use capture so we catch scrolls inside any scrollable ancestor too.
        window.addEventListener("scroll", updatePickerPosition, true);
        return () => {
            window.removeEventListener("resize", updatePickerPosition);
            window.removeEventListener("scroll", updatePickerPosition, true);
        };
    }, [showEmojiPicker, showGifPicker, updatePickerPosition]);

    return (
        <Box ref={boxRef}>
            <EmojiPicker
                pickerBottomPosition="auto"
                pickerLeftPosition={pickerLeftPosition}
                pickerRightPosition="auto"
                pickerTopPosition={pickerTopPosition}
                setSelectedEmoji={setSelectedEmoji}
                setShowEmojiPicker={setShowEmojiPicker}
                showEmojiPicker={showEmojiPicker}
                useFixedPosition={true}
            />
            <GifPicker
                pickerBottomPosition="auto"
                pickerLeftPosition={pickerLeftPosition}
                pickerRightPosition="auto"
                pickerTopPosition={pickerTopPosition}
                setShowGifPicker={setShowGifPicker}
                showGifPicker={showGifPicker}
                useFixedPosition={true}
                onSelect={insertGif}
            />
            {/* data-fab-avoid: the floating "Open Genos" button rises above this box instead of
                covering Cancel (MIP-3757). */}
            <Box
                ref={editorBoxRef}
                className={bnBoxClassName}
                data-fab-avoid="composer"
                sx={{ position: "relative" }}
            >
                <BlockNoteView
                    className="bn-box"
                    editor={editor}
                    emojiPicker={false}
                    // A custom "/" SuggestionMenuController is mounted below —
                    // the built-in menu must be off or BOTH render on "/",
                    // stacking duplicate group labels (the "Media x3" bug).
                    formattingToolbar={false}
                    sideMenu={false} // false for Chat/comment, true for Task content
                    slashMenu={false}
                    theme={mode === "dark" ? "dark" : "light"}
                    data-changing-font-demo // custom font
                    onChange={composer.viewProps.onChange}
                    onKeyDown={composer.viewProps.onKeyDown}
                    onBlur={() => {
                        if (setTaskUpdated) {
                            setTaskUpdated(true);
                        }
                    }}
                >
                    <IconButton
                        color="success"
                        disabled={composer.sendDisabled || composer.busy}
                        loading={composer.busy}
                        size="sm"
                        variant="solid"
                        sx={{
                            position: "absolute",
                            bottom: "5%",
                            right: "75px",
                            zIndex: 1,
                            p: 0.7,
                        }}
                        onClick={composer.trigger}
                    >
                        Save
                    </IconButton>

                    <IconButton
                        color="danger"
                        size="sm"
                        variant="outlined"
                        sx={{
                            position: "absolute",
                            bottom: "5%",
                            right: "10px",
                            zIndex: 1,
                            p: 0.7,
                        }}
                        onClick={async () => setIsInEdit(false)}
                    >
                        Cancel
                    </IconButton>

                    <Box
                        className="bn-editor-toolbar"
                        sx={{
                            position: "absolute",
                            top: "1%",
                            left: "0.5%",
                            zIndex: 1,
                            p: 0.7,
                        }}
                    >
                        <GenosChatToolbar
                            editor={editor}
                            isMobile={isMobile}
                            setShowEmojiPicker={setShowEmojiPicker}
                            setShowGifPicker={setShowGifPicker}
                        />
                    </Box>

                    <GenosSuggestionMenus
                        editor={editor}
                        slash={{ preset: "chat", setShowGifPicker }}
                        getMentionSources={() => ({
                            teamMemberProfiles: useTEM.teamMemberProfiles,
                            teamMembers: useTEM.teamMembers,
                            myselfUserId: myself.userId,
                            mentionGroups,
                            offerAiApp,
                        })}
                    />
                </BlockNoteView>
            </Box>
            <FilterLine place={composer.linePlace} />
        </Box>
    );
};
