import { memo, SyntheticEvent, useEffect, useRef, useState } from "react";
import { Box, Stack } from "@mui/joy";
import { useNavigate } from "react-router-dom";
import { Socket } from "socket.io-client";

import { MessageBody } from "../../../../components/messageBody/MessageBody";
import { UserAvatar } from "../../../../components/ui/avatars/UserAvatar";
import { Bubble, BubbleMeta } from "../../../../components/ui/bubble";
import { EmojiPicker } from "../../../../components/ui/emoji/EmojiPicker";
import { EmojiReaction } from "../../../../components/ui/emoji/EmojiReaction";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useBubbleStylePreference } from "../../../../hooks/common/bubbleStylePreferenceState";
import { useDoubleClickTodoPreference } from "../../../../hooks/common/doubleClickTodoPreferenceState";
import { useUrlLinkModal } from "../../../../hooks/common/UrlLinkModalContext";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import type { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../i18n";
import { channelService } from "../../../../services/channel/channelService";
import { notifyActionError } from "../../../../services/requestErrorNotifier";
import { UserProps } from "../../../../types/admin";
import { ChannelKind } from "../../../../types/channel";
import { MessageProps, ThreadMessageProps, ThreadProps } from "../../../../types/chat";
import { ReactionProps } from "../../../../types/common";
import { TaskCommentProps, type ProjectProps } from "../../../../types/tasks";
import { extractYYYYMMDDHHMM, getLocalCurrentTimestamp } from "../../../../utils/dateUtils";
import { isRealTaskId } from "../../../tasks/utils/taskPreviewPaneVisibility";
import type { LiveCard } from "../../taskCards/taskCardTypes";
import { TaskMessageCard } from "../../taskCards/TaskMessageCard";
import { askMessageProps } from "../../utils/messageSelection";
import { BubbleAttachmentSheet } from "./BubbleAttachmentSheet";
import { BubbleThreadMoreMenu } from "./BubbleThreadMoreMenu";
import { BubbleUnderBar } from "./BubbleUnderBar";
import { BubbleUserName } from "./BubbleUserName";
import { ChatAiAskLine } from "./ChatAiAskLine";
import { useBubbleToolbar } from "./useBubbleToolbar";

// Chat type → URL path segment. Module constant so it isn't rebuilt on
// every bubble render.
const CHAT_TYPE_PATH: Record<number, string> = {
    1: "dm",
    2: "gm",
    3: "pm",
    4: "mdm",
};

type threadMessageBubbleProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    thread: ThreadProps;
    variant: "sent" | "received";
    message: ThreadMessageProps;
    isFocused: "focused" | "threadActive" | false;
    isSimpleBubble: boolean;
    useUISM: UIStateManagementState;
    setIsInEdit: (value: boolean) => void;
    setEditTargetMessage: (value: ThreadMessageProps) => void;
    currentMessageIndex: number;
    setTargetMessageIndex: (value: number) => void;
    useCM: ChatManagementState;
    /** Opens the task of a card in the thread (stable setters only). */
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    /** The thread is shown inside the preview dialog. */
    isModalHosted?: boolean;
    setTodoFromMessageBubble: (
        todoFromMessageBubble: MessageProps | ThreadMessageProps | TaskCommentProps
    ) => void;
};

// One object, and the first render has the reactions: as in MessageBubble (MIP-3189).
const NO_REACTIONS: ReactionProps[] = [];

const ThreadMessageBubbleImpl = (props: threadMessageBubbleProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        thread,
        variant,
        message,
        isFocused,
        isSimpleBubble,
        useUISM,
        setIsInEdit,
        setEditTargetMessage,
        currentMessageIndex,
        setTargetMessageIndex,
        useCM,
        useTM,
        usePM,
        isModalHosted,
        setTodoFromMessageBubble,
    } = props;
    const urlLinkModal = useUrlLinkModal();
    const { t } = useTranslation();

    const { accessToken } = useAuth();
    const navigate = useNavigate();
    const isSent = variant === "sent";
    const dtSent = extractYYYYMMDDHHMM(message.tsSent);
    const { style } = useBubbleStylePreference();
    const isCompact = style === "compact";
    const { enabled: doubleClickTodoEnabled } = useDoubleClickTodoPreference();
    const isSystemUser = message.sender.isSystemUser === true;

    // Handle thread message click to update URL and focus
    const handleMessageClick = (e: React.MouseEvent) => {
        // A long press ends in a synthetic click: it only meant "show the toolbar".
        if (consumedTap()) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        focusReply();
    };

    const focusReply = () => {
        // In the preview dialog there is no reply URL to go to: the page stays (MIP-2580).
        if (isModalHosted) return;
        const typePath = CHAT_TYPE_PATH[thread.chatType];
        if (typePath) {
            // Update URL
            const threadId =
                thread.chatType === 3 && thread.taskId ? thread.taskId : thread.threadId;
            navigate(
                `/workspace/chat/${typePath}/${thread.chatId}/thread/${threadId}/message/${message.messageId}`
            );

            // v3 `moveToSpecificIndex` is the thread reply's v3 UUID
            // — matches `messageIdWithChatIdAndThreadId` on the bubble
            // so `MessageListRenderer.resolveFocusedState` returns
            // "focused" for the clicked row. The legacy
            // `{chatId}-{threadId}-{messageId}` composite is gone.
            //
            // Uses the functional updater so the latest
            // `currentThreadChat` is read at call time — required for
            // downstream React.memo on this bubble to be safe.
            const newMoveIndex = message.messageIdWithChatIdAndThreadId;
            if (!newMoveIndex) return;
            useCM.setCurrentThreadChat((prev) => {
                if (!prev || prev.moveToSpecificIndex === newMoveIndex) return prev;
                return { ...prev, moveToSpecificIndex: newMoveIndex };
            });
        }
    };

    // Reaction handling
    const bubbleRef = useRef<HTMLDivElement>(null);
    const { showUnderBarOption, setIsMoreMenuOpen, consumedTap, rowHandlers } =
        useBubbleToolbar(bubbleRef);
    const [reactions, setReactions] = useState<ReactionProps[]>(message.reactions ?? NO_REACTIONS);
    const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
    const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);
    const [uniqueReactionEmojiCount, setUniqueReactionEmojiCount] = useState<number>(0);
    // Per-bubble wrap toggles. Same pattern as `MessageBubble`.
    const [unwrapAll, setUnwrapAll] = useState<boolean>(false);
    const [unwrapCode, setUnwrapCode] = useState<boolean>(false);
    const previewWrapClassName = [unwrapAll && "bn-unwrap-all", unwrapCode && "bn-unwrap-code"]
        .filter(Boolean)
        .join(" ");

    // Dynamic positioning for emoji picker
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [pickerBottomPosition, setPickerBottomPosition] = useState<number>(40);
    const [pickerTopPosition, setPickerTopPosition] = useState<number | string>("auto");
    const [pickerRightPosition, setPickerRightPosition] = useState<number | string>(
        isSent ? 0 : "auto"
    );
    const [pickerLeftPosition, setPickerLeftPosition] = useState<number | string>(
        isSent ? "auto" : 0
    );
    const [emojiPickerPositionCalculated, setEmojiPickerPositionCalculated] =
        useState<boolean>(false);

    useEffect(() => {
        if (!showEmojiPicker) {
            setEmojiPickerPositionCalculated(false);
            return;
        }

        // Viewport-clamped fixed positioning, used in both bubble and
        // compact modes. Anchors to the floating toolbar when present
        // (compact mode), otherwise to the bubble container (bubble
        // mode). The picker's right edge aligns with the anchor's right
        // edge, then clamps to viewport so it never falls off-screen.
        const anchor = toolbarRef.current ?? bubbleRef.current;
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        const pickerHeight = 435;
        const pickerWidth = 352;

        if (viewportHeight - rect.bottom > pickerHeight + 20) {
            setPickerTopPosition(rect.bottom + 10);
        } else if (rect.top > pickerHeight + 20) {
            setPickerTopPosition(rect.top - pickerHeight - 10);
        } else {
            setPickerTopPosition(20);
        }
        setPickerBottomPosition(0);

        const desiredLeft = rect.right - pickerWidth;
        const leftPos = Math.max(20, Math.min(desiredLeft, viewportWidth - pickerWidth - 20));
        setPickerLeftPosition(leftPos);
        setPickerRightPosition("auto");
        setEmojiPickerPositionCalculated(true);
    }, [showEmojiPicker]);

    useEffect(() => {
        setReactions(message.reactions ?? NO_REACTIONS);
    }, [message]);

    // Runs once per picked emoji; the rest is only read, as it stands at the pick.
    const latest = useLatestRef({ reactions, myself, message, thread });
    useEffect(() => {
        if (selectedEmoji === null) return;
        const { reactions, myself, message, thread } = latest.current;
        // v3 cutover. The legacy multi-emit `message_reaction` path
        // (one for the reply itself + a synthetic mirror at
        // messageId === 1 → the parent thread root, scoped per non-PM
        // kind) collapses to one `channelService.react / .unreact`
        // call against the reply's v3 UUID. The v3 backend's
        // `reaction.added` / `.removed` broadcast covers the visible
        // reply chip + the parent's reply-count chip off a single
        // Message row.
        //
        // `messageIdWithChatIdAndThreadId` is the v3 message UUID,
        // set by `v3ThreadMessageToLegacy`.
        const v3MessageId = message.messageIdWithChatIdAndThreadId;
        if (!v3MessageId) {
            setSelectedEmoji(null);
            return;
        }
        const v3ChannelId = message.chatId as unknown as string;
        const channelKind = thread.chatType as ChannelKind;
        const existingIndex = reactions.findIndex(
            (r) => r.emoji === selectedEmoji && r.sender.userId === myself.userId
        );
        if (existingIndex !== -1) {
            setReactions(reactions.filter((_, idx) => idx !== existingIndex));
            void channelService
                .unreact(v3MessageId, v3ChannelId, channelKind, selectedEmoji)
                .catch((e) => {
                    console.error("[ThreadMessageBubble] unreact failed:", e);
                    notifyActionError(e);
                });
        } else {
            setReactions([
                ...reactions,
                {
                    id: -1,
                    emoji: selectedEmoji,
                    sender: myself,
                    tsSent: getLocalCurrentTimestamp(),
                },
            ]);
            void channelService
                .react(v3MessageId, v3ChannelId, channelKind, selectedEmoji)
                .catch((e) => {
                    console.error("[ThreadMessageBubble] react failed:", e);
                    notifyActionError(e);
                });
        }
        setSelectedEmoji(null);
    }, [selectedEmoji, latest]);

    // Thread bubble action buttons - consolidated into a single "More" menu.
    //
    // CALLED as `BubbleActions()` below, never rendered as a JSX element:
    // an inline component is a NEW type on every render, so React would
    // unmount and rebuild this subtree — menu, open dialog and all — each
    // time the bubble re-rendered. Calling it inlines the elements into this
    // component's tree instead, which is what lets a dialog opened from the
    // menu survive the hover state change that follows the cursor leaving.
    const BubbleActions = () => (
        <Stack
            alignItems="center"
            direction="row"
            spacing={0.5}
            sx={{
                opacity: showUnderBarOption ? 1 : 0,
                transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                transform: showUnderBarOption ? "translateX(0)" : "translateX(-4px)",
                pl: 1,
            }}
        >
            {/* Quick emoji reaction - kept visible for fast access.
                (The old `isScrolling !== true` gate is gone: the list
                suppresses pointer events on rows while scrolling, so
                the hover that summons this toolbar can't fire then.) */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                }}
            >
                <EmojiReaction
                    chatName={thread.chatName}
                    chatType={thread.chatType}
                    dmPartnerUser={thread.dmPartnerUser}
                    isThread={true}
                    message={message}
                    myself={myself}
                    numReplies={0}
                    reactions={reactions}
                    setReactions={setReactions}
                    setShowEmojiPicker={setShowEmojiPicker}
                    setUniqueReactionEmojiCount={setUniqueReactionEmojiCount}
                    showUnderBarOption={showUnderBarOption}
                    socket={socket}
                />
            </Box>

            {/* Consolidated "More" menu with all other actions */}
            <BubbleThreadMoreMenu
                accessToken={accessToken}
                currentMessageIndex={currentMessageIndex}
                flaggedMessages={useCM.flaggedMessages}
                isSent={isSent}
                message={message}
                myself={myself}
                setCurrentThreadChat={useCM.setCurrentThreadChat}
                setEditTargetMessage={setEditTargetMessage}
                setFlaggedMessages={useCM.setFlaggedMessages}
                setIsInEdit={setIsInEdit}
                setTargetMessageIndex={setTargetMessageIndex}
                setUnwrapAll={setUnwrapAll}
                setUnwrapCode={setUnwrapCode}
                socket={socket}
                thread={thread}
                unwrapAll={unwrapAll}
                unwrapCode={unwrapCode}
                useCM={useCM}
                onAddToTodo={() => setTodoFromMessageBubble(message)}
                onMenuOpenChange={setIsMoreMenuOpen}
            />
        </Stack>
    );

    // A balloon with an attachment has no frame or hover of its own (as before).
    if (!isCompact && message.attachment) {
        return (
            <Box sx={balloonWrapperSx(isSimpleBubble, uniqueReactionEmojiCount)}>
                <BubbleAttachmentSheet
                    fileName={message.attachment.fileName}
                    fileSize={message.attachment.size}
                    isSent={isSent}
                />
            </Box>
        );
    }

    const userName = (simple: boolean) => (
        <BubbleUserName
            chatType={thread.chatType}
            displayId={thread.displayId}
            dtSent={dtSent}
            editedAt={message.editedAt}
            isSent={isSent}
            isSimpleBubble={simple}
            isThread={true}
            sender={message.sender}
            taskId={thread.taskId}
            taskStatus={null}
            viaAi={message.viaAi}
            viaApp={message.viaApp}
        />
    );

    const attachment = message.attachment ? (
        <BubbleAttachmentSheet
            fileName={message.attachment.fileName}
            fileSize={message.attachment.size}
            isSent={isSent}
        />
    ) : null;

    // The thread's task card, and the copy of it in the thread the task was made from
    // (MIP-2484). The author line stays on the copy: there it is someone's message.
    const isTaskCard = !attachment && message.isTaskCard === true && isRealTaskId(message.taskId);
    const isCardRoot = isTaskCard && thread.chatType === 3;

    // The same steps as the thread header's "open task": the task may belong to a project
    // other than the loaded one, and inside the preview dialog it opens in that dialog.
    const openCardTask = (event: SyntheticEvent<HTMLElement>, card?: LiveCard) => {
        // The tap that ends a long press must not open the task either.
        if (consumedTap()) return;
        focusReply();
        const project = card?.project;
        if (isModalHosted) {
            if (project) {
                urlLinkModal?.openModalByHref(
                    `/workspace/tasks/project/${project.projectId}/task/${card.taskId}`
                );
            }
            return;
        }
        if (project && usePM.currentProject?.projectId !== project.projectId) {
            usePM.setCurrentProject({ ...project, projectTags: [] } as unknown as ProjectProps);
        }
        useCM.setIsMainChatVisible(false);
        useCM.setIsThreadVisible(true);
        useTM.setIsCreatingTask((prev) => ({ ...prev, flag: false }));
        useTM.setCurrentPreviewTaskId(message.taskId as number);
        useTM.setIsTaskPreviewVisible(true);
    };

    const storedBody =
        attachment ??
        (message.content.length > 0 ? (
            <Box
                {...askMessageProps(message.messageIdWithChatIdAndThreadId)}
                className={previewWrapClassName || undefined}
            >
                <MessageBody
                    key={`${thread.chatId}-${thread.threadId}-${message.messageId}-${thread.chatType}-${message.tsUpdated}`}
                    content={message.content}
                    isSent={isSent}
                    myself={myself}
                    setMyself={setMyself}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            </Box>
        ) : null);

    const askLine = isSent && !isTaskCard && (
        <ChatAiAskLine
            channelId={String(thread.chatId)}
            content={message.content}
            messageId={message.messageIdWithChatIdAndThreadId}
            version={String(message.tsUpdated)}
        />
    );

    const body = isTaskCard ? (
        <Box {...askMessageProps(message.messageIdWithChatIdAndThreadId)}>
            <TaskMessageCard
                framed={isCompact || !isCardRoot}
                messageUpdatedAt={message.tsUpdated}
                seedDisplayId={message.displayId}
                seedTitle={message.contentText}
                sentAt={dtSent}
                taskId={message.taskId as number}
                viaAi={isCardRoot ? message.viaAi : undefined}
                viaApp={isCardRoot ? message.viaApp : undefined}
                viewerId={myself.userId}
                fallback={
                    <>
                        {isCardRoot ? userName(false) : null}
                        {storedBody}
                    </>
                }
                onOpen={openCardTask}
            />
        </Box>
    ) : (
        storedBody
    );

    // Compact: a grouped follow-up has no author line, only an empty avatar
    // column. Bubble: it shows the author line only while hovered.
    const header = isCardRoot
        ? undefined
        : isCompact
          ? isSimpleBubble
              ? undefined
              : userName(false)
          : isSimpleBubble
            ? showUnderBarOption
                ? userName(true)
                : undefined
            : userName(false);
    // A compact follow-up has no author line, so "Edited" goes after its text.
    const showEditedAfterText =
        isCompact && isSimpleBubble && !isTaskCard && Boolean(message.editedAt);
    const avatar =
        isSystemUser || isCardRoot ? undefined : isSimpleBubble ? (
            isCompact ? (
                "reserve"
            ) : undefined
        ) : (
            <UserAvatar
                fallbackName={isSent ? myself.userName : message.sender.userName}
                userId={isSent ? myself.userId : message.sender.userId}
            />
        );

    return (
        <Bubble
            actions={showUnderBarOption ? BubbleActions() : undefined}
            actionsOpen={showUnderBarOption}
            avatar={avatar}
            bodyOffset={isCompact ? 0.25 : 0.5}
            emphasis={isFocused}
            footerOffset={0}
            grouped={isSimpleBubble && !isCardRoot}
            header={header}
            layout={isCompact ? "compact" : "bubble"}
            narrowBody="beside"
            rootRef={bubbleRef}
            side={isSent ? "sent" : "received"}
            tail={!isTaskCard}
            toolbarRef={toolbarRef}
            footer={
                <BubbleUnderBar
                    chatName={thread.chatName}
                    chatType={thread.chatType}
                    dmPartnerUser={thread.dmPartnerUser}
                    isThread={true}
                    message={message}
                    myself={myself}
                    numReplies={0}
                    reactions={reactions}
                    setReactions={setReactions}
                    setShowEmojiPicker={setShowEmojiPicker}
                    setUniqueReactionEmojiCount={setUniqueReactionEmojiCount}
                    showUnderBarOption={showUnderBarOption}
                    socket={socket}
                />
            }
            overlay={
                emojiPickerPositionCalculated === true && (
                    <EmojiPicker
                        pickerBottomPosition={pickerBottomPosition}
                        pickerLeftPosition={pickerLeftPosition}
                        pickerRightPosition={pickerRightPosition}
                        pickerTopPosition={pickerTopPosition}
                        setSelectedEmoji={setSelectedEmoji}
                        setShowEmojiPicker={setShowEmojiPicker}
                        showEmojiPicker={showEmojiPicker}
                        useFixedPosition={true}
                    />
                )
            }
            wrapperSx={
                isTaskCard
                    ? CARD_WRAPPER_SX
                    : balloonWrapperSx(isSimpleBubble, uniqueReactionEmojiCount)
            }
            interactive
            suppressTouchCallout
            onClick={handleMessageClick}
            {...rowHandlers}
            onDoubleClick={
                doubleClickTodoEnabled
                    ? () => {
                          setTodoFromMessageBubble(message);
                      }
                    : undefined
            }
        >
            {message.alsoInChannel ? (
                <>
                    <BubbleMeta sx={{ display: "block", mb: 0.25 }}>
                        {t.chat.bubble.alsoSentToChat}
                    </BubbleMeta>
                    {body}
                </>
            ) : (
                body
            )}
            {askLine}
            {showEditedAfterText && (
                // In line with the text: the body is inset by this much.
                <BubbleMeta sx={{ display: "block", paddingInline: "var(--bn-preview-box-px)" }}>
                    {t.chat.bubble.edited}
                </BubbleMeta>
            )}
        </Bubble>
    );
};

const CARD_WRAPPER_SX = {
    width: "100%",
    maxWidth: 560,
    minWidth: 0,
    whiteSpace: "normal",
    wordBreak: "break-word",
} as const;

// The balloon's width limits. A module function so the object is built once per
// distinct input, not on every render of a hot row.
const balloonWrapperSx = (isSimpleBubble: boolean, uniqueReactionEmojiCount: number) =>
    ({
        maxWidth: "90%",
        minWidth:
            (isSimpleBubble ? 100 : 200) +
            (uniqueReactionEmojiCount < 10 ? uniqueReactionEmojiCount * 20 : 310),
        whiteSpace: "normal",
        wordBreak: "break-word",
    }) as const;

// Memoized export. See MessageBubble.tsx for the rationale on which props
// the comparator considers — same reasoning applies here. `thread` plays
// the role of `chat` for thread context and, like `chat` there, is
// compared by its render-affecting fields (this component reads only
// chatId / threadId / chatType / chatName / dmPartnerUser / taskId /
// displayId off it, never `thread.messages`) — the live-update bridge
// gives the thread object a new identity on every reply arrival, so a
// reference compare re-rendered every visible reply bubble per event.
const areEqual = (prev: threadMessageBubbleProps, next: threadMessageBubbleProps): boolean =>
    prev.message === next.message &&
    prev.thread.chatId === next.thread.chatId &&
    prev.thread.threadId === next.thread.threadId &&
    prev.thread.chatType === next.thread.chatType &&
    prev.thread.chatName === next.thread.chatName &&
    prev.thread.dmPartnerUser === next.thread.dmPartnerUser &&
    prev.thread.taskId === next.thread.taskId &&
    prev.thread.displayId === next.thread.displayId &&
    prev.variant === next.variant &&
    prev.isFocused === next.isFocused &&
    prev.isSimpleBubble === next.isSimpleBubble &&
    prev.currentMessageIndex === next.currentMessageIndex &&
    prev.isModalHosted === next.isModalHosted &&
    // The one field a handler reads (an opened card sets it when it differs).
    prev.usePM.currentProject?.projectId === next.usePM.currentProject?.projectId &&
    prev.myself.userId === next.myself.userId;

export const ThreadMessageBubble = memo(ThreadMessageBubbleImpl, areEqual);
