// `simple-import-sort/imports` disabled file-wide: prettier and
// simple-import-sort disagree on the placement of `./ToDoPane` and
// `../../`-prefixed groups (auto-fix loops between the two). Prettier
// wins per project convention.

import { useCallback, useState } from "react";
import { Box, Sheet } from "@mui/joy";
import { VirtuosoHandle } from "react-virtuoso";
import { Socket } from "socket.io-client";

import { MainChatPaneHeader } from "./components/headers/MainChatPaneHeader";
import { PmFilterControl } from "./components/pmFilter/PmFilterControl";
import { PmFilterEmpty } from "./components/pmFilter/PmFilterEmpty";
import { PmFilterStrip } from "./components/pmFilter/PmFilterStrip";
import { ChatEditorSection } from "./components/shared/ChatEditorSection";
import { ErrorSnackbar } from "./components/shared/ErrorSnackbar";
import { MessageListRenderer } from "./components/shared/MessageListRenderer";
import { PinnedMessagesFrame } from "./components/shared/PinnedMessagesFrame";
import { RetentionBanner } from "./components/shared/RetentionBanner";
import { useClearUnreadOnOpen } from "./hooks/useClearUnreadOnOpen";
import { useFirstUnreadIndex } from "./hooks/useFirstUnreadIndex";
import { useMessageManagement } from "./hooks/useMessageManagement";
import { useChatProjectId, usePmCardFilter } from "./hooks/usePmCardFilter";
import { usePmFilterChoices } from "./hooks/usePmFilterChoices";
import { useReadStatusManagement } from "./hooks/useReadStatusManagement";
import { useScrollManagement } from "./hooks/useScrollManagement";
import { createFileDropHandler } from "./services/handleFileDrop";
import { firstUnreadInView } from "./utils/pmCardFilter";

import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { ProjectManagementState } from "../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { useProjectStatuses } from "../../hooks/tasks/useProjectStatuses";
import { SprintMilestoneManagementState } from "../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { UseTodoGroupsState } from "../../hooks/useTodoGroups";
import { UserProps } from "../../types/admin";
import { ChatProps, MessageProps, ThreadMessageProps, ThreadProps } from "../../types/chat";
import { TaskCommentProps } from "../../types/tasks";
import { ToDoPane } from "./ToDoPane";

type MessagesPaneProps = {
    useTEM: TeamManagementState;
    paneSizePCT: number;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    currentMainChatId: number;
    usePM: ProjectManagementState;
    setIsToDoVisible: (value: boolean) => void;
    isToDoVisible: boolean;
    // null is allowed for surfaces (e.g. the link-preview modal) that
    // never render the todo pane and therefore don't own a useTG instance.
    useTG?: UseTodoGroupsState | null;
    incompleteTodoCount: number;
    useUISM: UIStateManagementState;
    useTM: TaskManagementState;
    // The project chat's card filter offers milestones and sprints when the host has them.
    useSM?: SprintMilestoneManagementState;
    setTodoFromMessageBubble: (
        todoFromMessageBubble: MessageProps | ThreadMessageProps | TaskCommentProps
    ) => void;
};

export const MessagesPane = (props: MessagesPaneProps) => {
    const {
        currentMainChatId,
        incompleteTodoCount,
        isToDoVisible,
        myself,
        usePM,
        setIsToDoVisible,
        setMyself,
        useUISM,
        socket,
        useTEM,
        useTG,
        useCM,
        useTM,
        useSM,
        setTodoFromMessageBubble,
    } = props;

    useClearUnreadOnOpen(useCM.currentMainChat?.chatId);

    // File drag-and-drop state
    const [pendingFiles, setPendingFiles] = useState<File[]>([]);
    const clearPendingFiles = useCallback(() => setPendingFiles([]), []);
    // `createFileDropHandler(setPendingFiles)` returns a stable handler; the
    // factory itself isn't a stable reference but `setPendingFiles` is the
    // only meaningful dependency and never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const handleDrop = useCallback(createFileDropHandler(setPendingFiles), []);

    // The project chat's card filter (MIP-3053). Everything below that works by POSITION is given
    // `viewChat`, the chat as filtered, so it agrees with the list on screen: with no filter in
    // force it IS the chat, untouched.
    const fullChat = useCM.currentMainChat as ChatProps | ThreadProps;
    const chatProjectId = useChatProjectId(fullChat);
    const projectStatuses = useProjectStatuses(chatProjectId).statuses;
    const pmFilter = usePmCardFilter({
        chat: fullChat,
        projectId: chatProjectId,
        statusRows: projectStatuses,
    });
    const { choices: pmFilterChoices, ensureLoaded: ensurePmFilterChoices } = usePmFilterChoices({
        chat: fullChat,
        projectId: chatProjectId,
        statusRows: projectStatuses,
        useSM,
        usePM,
        useTEM,
    });
    const viewChat = pmFilter.viewChat;

    // Use shared hooks
    const messageManagement = useMessageManagement({
        chat: viewChat,
    });
    const readStatusManagement = useReadStatusManagement({
        currentChat: viewChat,
        fullMessages: pmFilter.filtering ? pmFilter.fullMessages : undefined,
        isThread: false,
        myself,
        useCM,
        viewKey: pmFilter.viewKey,
    });
    // Where to land when this chat opens: the first unread message, or `null`
    // (bottom) when nothing's unread / never read. Frozen per chat so it
    // doesn't recompute and re-scroll as the cursor advances while reading.
    // Found in the FULL chat (the read cursor may sit on a card the filter hides), then placed in
    // the view: the first card still shown at or after it.
    const firstUnreadInFullChat = useFirstUnreadIndex({
        chat: fullChat,
        isThread: false,
    });
    const firstUnreadIndex = firstUnreadInView(
        pmFilter.fullMessages,
        pmFilter.viewMessages,
        firstUnreadInFullChat
    );
    const scrollManagement = useScrollManagement({
        currentChat: viewChat,
        indexMap: messageManagement.indexMap,
        isThread: false,
        firstUnreadIndex,
        // Only tracks the visible range now (into `visibleRangeRef`); it no
        // longer advances the read cursor. Virtuoso's `rangeChanged` reports
        // the RENDERED range — which includes the 600px overscan below the
        // fold — so driving the cursor from it marked a screenful of unseen
        // messages read. The cursor now advances only from genuinely-seen
        // bubbles (`onMessageSeenIndex` → `handleSeenIndex`).
        onRangeChange: undefined,
    });

    // Layout: flex column. The MessageListRenderer fills the available
    // space via `fillContainer` (Virtuoso uses flex: 1, minHeight: 0),
    // and ChatEditorSection sits naturally at the bottom with its own
    // min-height / max-height caps applied in App.css. This replaces
    // the old `calculateVirtuosoHight()` pixel math, which broke on
    // window resize (especially inside the URL-link modal).
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                height: "100%",
                width: "100%",
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
        >
            <Sheet
                sx={{
                    backgroundColor: "background.surface",
                    display: "flex",
                    flex: 1,
                    flexDirection: "column",
                    minHeight: 0,
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        flex: 1,
                        flexDirection: "column",
                        minHeight: 0,
                        width: "100%",
                    }}
                >
                    <ErrorSnackbar
                        errorMessage={messageManagement.errorMessage}
                        errorOpen={messageManagement.errorOpen}
                        setErrorOpen={messageManagement.setErrorOpen}
                    />

                    {useCM.currentMainChat && (
                        <MainChatPaneHeader
                            chat={useCM.currentMainChat}
                            incompleteTodoCount={incompleteTodoCount}
                            isToDoVisible={isToDoVisible}
                            myself={myself}
                            setIsToDoVisible={setIsToDoVisible}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useTEM={useTEM}
                            useTM={useTM}
                            useUISM={useUISM}
                            filterSlot={
                                pmFilter.enabled ? (
                                    <PmFilterControl
                                        choices={pmFilterChoices}
                                        ensureLoaded={ensurePmFilterChoices}
                                        handle={pmFilter}
                                    />
                                ) : undefined
                            }
                        />
                    )}

                    {pmFilter.enabled && <PmFilterStrip handle={pmFilter} />}

                    {/* Tier retention: "history limited" strip. Renders
                        only when the server flagged hidden history for
                        this channel (see RetentionBanner). */}
                    <RetentionBanner channelId={useCM.currentMainChat?.chatId} />

                    {/* To-Do Pane for only myself */}
                    {isToDoVisible === true &&
                        useCM.currentMainChat?.chatType === 1 &&
                        useCM.currentMainChat?.dmPartnerUser.userId === myself.userId &&
                        useTG && (
                            <ToDoPane
                                myself={myself}
                                setMyself={setMyself}
                                socket={socket}
                                useCM={useCM}
                                useTEM={useTEM}
                                useTG={useTG}
                                useUISM={useUISM}
                            />
                        )}

                    {!(
                        isToDoVisible === true &&
                        useCM.currentMainChat?.chatType === 1 &&
                        useCM.currentMainChat?.dmPartnerUser.userId === myself.userId
                    ) && (
                        <PinnedMessagesFrame
                            chat={useCM.currentMainChat as ChatProps}
                            setCurrentChat={useCM.setCurrentMainChat}
                            onMessageSeenIndex={readStatusManagement.handleSeenIndex}
                        >
                            {(onMessageSeenIndex) => (
                                <>
                                    {pmFilter.filtering &&
                                    pmFilter.shown === 0 &&
                                    pmFilter.total > 0 ? (
                                        <PmFilterEmpty handle={pmFilter} />
                                    ) : (
                                        <MessageListRenderer
                                            chat={viewChat}
                                            currentChatId={currentMainChatId}
                                            firstUnreadIndex={firstUnreadIndex}
                                            height={0}
                                            indexMap={messageManagement.indexMap}
                                            isThread={false}
                                            messages={messageManagement.messages}
                                            myself={myself}
                                            setIsInEdit={messageManagement.setIsInEdit}
                                            setMyself={setMyself}
                                            setTodoFromMessageBubble={setTodoFromMessageBubble}
                                            socket={socket}
                                            useCM={useCM}
                                            usePM={usePM}
                                            useTEM={useTEM}
                                            useTM={useTM}
                                            useUISM={useUISM}
                                            visibleRangeRef={scrollManagement.visibleRangeRef}
                                            setEditTargetMessage={
                                                messageManagement.setEditTargetMessage
                                            }
                                            virtuosoRef={
                                                scrollManagement.virtuosoRef as React.RefObject<VirtuosoHandle>
                                            }
                                            fillContainer
                                            onMessageSeenIndex={onMessageSeenIndex}
                                            onRangeChanged={scrollManagement.handleRangeChanged}
                                        />
                                    )}

                                    {useCM.currentMainChat?.chatType !== 3 && (
                                        <ChatEditorSection
                                            chat={useCM.currentMainChat as ChatProps | ThreadProps}
                                            clearPendingFiles={clearPendingFiles}
                                            editTargetMessage={messageManagement.editTargetMessage}
                                            isInEdit={messageManagement.isInEdit}
                                            isThread={false}
                                            myself={myself}
                                            numEditorLines={messageManagement.numEditorLines}
                                            pendingFiles={pendingFiles}
                                            setCurrentThreadChat={undefined}
                                            setIsInEdit={messageManagement.setIsInEdit}
                                            setMyself={setMyself}
                                            setNumEditorLines={messageManagement.setNumEditorLines}
                                            socket={socket}
                                            thread={undefined}
                                            useCM={useCM}
                                            useTEM={useTEM}
                                            useUISM={useUISM}
                                            setCurrentChat={
                                                useCM.setCurrentMainChat as (
                                                    chat: ChatProps | ThreadProps
                                                ) => void
                                            }
                                        />
                                    )}
                                </>
                            )}
                        </PinnedMessagesFrame>
                    )}
                </Box>
            </Sheet>
        </div>
    );
};
