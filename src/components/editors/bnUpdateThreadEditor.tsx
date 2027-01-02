import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";

import { useEffect, useRef, useState } from "react";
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
import { getFirstLine } from "../../features/chat/utils/common";
import { FilterLine } from "../../features/safety/filterLine/FilterLine";
import { refusalOf } from "../../features/safety/filterLine/textRefusal";
import { isSafetyOn } from "../../features/safety/safetySwitch";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../hooks/common/UrlLinkModalContext";
import { useAnchorClickIntercept } from "../../hooks/common/useAnchorClickIntercept";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { channelService } from "../../services/channel/channelService";
import { notifyActionError } from "../../services/requestErrorNotifier";
import { UserProps } from "../../types/admin";
import { ChatProps, ThreadMessageProps, ThreadProps } from "../../types/chat";
import { EmojiPicker } from "../ui/emoji/EmojiPicker";
import { FileSizeRejectionSnackbar } from "../ui/feedback/FileSizeRejectionSnackbar";
import { FileUploadStatusBadge } from "../ui/feedback/FileUploadProgress";
import { GifPicker } from "../ui/gif/GifPicker";
import { useBlockNoteDictionary } from "./blockNoteI18n";
import { useChatComposer } from "./composer/useChatComposer";
import { insertEmojiValue } from "./customEmojiHelpers";
import { useGenosSchema } from "./genos/genosSchema";
import { GenosSuggestionMenus } from "./genos/GenosSuggestionMenus";
import { GenosChatToolbar } from "./genos/GenosToolbars";
import { replaceBlocksSafely } from "./safeBlocks";

// Chat attachment upload uses channelService.uploadInlineFile (v3); the
// legacy VITE_API_BASE_URL / VITE_DJANGO_URL upload consts were removed.

type BnUpdateThreadEditorProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    thread: ThreadProps;
    message: ThreadMessageProps;
    isInEdit: boolean;
    setIsInEdit: (value: boolean) => void;
    setCurrentChat: (chat: ChatProps) => void;
    useUISM: UIStateManagementState;
    numEditorLines: number;
    setNumEditorLines: (value: number) => void;
    useCM: ChatManagementState;
};
export const BnUpdateThreadEditor = (props: BnUpdateThreadEditorProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        message,
        isInEdit,
        setIsInEdit,
        useUISM,
        setNumEditorLines,
        useCM,
    } = props;
    const { mode } = useColorScheme();
    const isMobile = useIsMobile();
    const urlLinkModal = useUrlLinkModal();
    const editorBoxRef = useRef<HTMLDivElement>(null);
    useAnchorClickIntercept(editorBoxRef, urlLinkModal);
    const bnBoxClassName: string = `bn-chat-editor-box-${mode}`;

    // The shared Genos schema (`genos/genosSchema.ts`), built once per mount:
    // `useCreateBlockNote` keeps the first schema it is given.
    const { mentionGroups } = useMentionGroupsContext();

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
    // Without the stored trailing blank line, or editing shows (and saves) an
    // extra empty line at the end (MIP-1039).
    const initialContent = withoutTrailingBlank(message.content);

    // Edit in place: the shared composer pipeline with no draft; Save waits for uploads in
    // flight (an empty url would be stored), and the host closes the editor itself.
    const composer = useChatComposer({
        schema,
        dictionary,
        initialContent,
        uploads: { channelId: String(message.chatId) },
        initialCanSend: hasSendableContent(message.content),
        onLinesChange: setNumEditorLines,
        clear: "never",
        // Save and Cmd/Ctrl+Enter both close the editor right after firing the save. With the
        // content filter on, only after the server has taken it (MIP-3694).
        onSendAttempt: () => setIsInEdit(false),
        waitForAnswer: isSafetyOn,
        linePlace: `edit-message:${(message as { messageIdWithChatIdAndThreadId?: string }).messageIdWithChatIdAndThreadId}`,
        submit: async (blocks, answer) => {
            // v3 cutover. Was a `socket.emit("thread_message", PUT, ...)`
            // plus a sibling `socket.emit("message", PUT, ...)` mirror at
            // `messageId === 1` (the synthetic "first thread message"
            // pattern from the legacy data model). The v3 model collapses
            // both: thread replies and top-level messages are the same
            // `Message` row, edits route through one `channelService.edit`
            // emit. The server broadcasts `message.updated` and the open
            // thread's live-update subscription picks up the new body.
            const v3MessageId = (message as { messageIdWithChatIdAndThreadId?: string })
                .messageIdWithChatIdAndThreadId;
            if (!v3MessageId) {
                return;
            }
            try {
                await channelService.edit(
                    v3MessageId,
                    // Stored with the trailing blank line every reader expects (MIP-1039).
                    withTrailingBlank(blocks),
                    getFirstLine(blocks[0])
                );
            } catch (e) {
                console.error("[bnUpdateThreadEditor] channelService.edit failed:", e);
                const refusal = refusalOf(e);
                if (refusal) answer.refused(refusal);
                else notifyActionError(e);
                return false;
            }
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
    useInsertSelectedEmoji(selectedEmoji, insertEmoji);

    useEffect(() => {
        if (isInEdit === false) {
            editorRef.current.replaceBlocks(editorRef.current.document, []);
        }
    }, [isInEdit]);

    useEffect(() => {
        const newInitialContent = withoutTrailingBlank(message.content);
        replaceBlocksSafely(editorRef.current, newInitialContent, "editing the message");
    }, [message]);

    return (
        <Box>
            <FileSizeRejectionSnackbar
                rejection={composer.rejection}
                onDismiss={composer.dismissRejection}
            />
            {/* Anchored so the picker's bottom edge sits right on the
                editor's top edge (the zero-height wrapper renders directly
                above the editor box) instead of floating over the list. */}
            <EmojiPicker
                pickerBottomPosition={4}
                pickerLeftPosition={8}
                setSelectedEmoji={setSelectedEmoji}
                setShowEmojiPicker={setShowEmojiPicker}
                showEmojiPicker={showEmojiPicker}
            />
            <GifPicker
                pickerBottomPosition={4}
                pickerLeftPosition={8}
                setShowGifPicker={setShowGifPicker}
                showGifPicker={showGifPicker}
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
                <FileUploadStatusBadge count={composer.editorUploadCount} />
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
                            aiAppChatId: String(message.chatId),
                        })}
                    />
                </BlockNoteView>
            </Box>
            <FilterLine place={composer.linePlace} />
        </Box>
    );
};
