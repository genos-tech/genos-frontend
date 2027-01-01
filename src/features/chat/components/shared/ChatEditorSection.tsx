import { useEffect } from "react";
import { Box } from "@mui/joy";
import { Socket } from "socket.io-client";

import { BnChatEditor } from "../../../../components/editors/bnChatEditor";
import { BnThreadEditor } from "../../../../components/editors/bnThreadEditor";
import { BnUpdateEditor } from "../../../../components/editors/bnUpdateEditor";
import { BnUpdateThreadEditor } from "../../../../components/editors/bnUpdateThreadEditor";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { UserProps } from "../../../../types/admin";
import { ChatProps, MessageProps, ThreadMessageProps, ThreadProps } from "../../../../types/chat";
import { ArchivedBanner } from "../../../archive/ArchivedBanner";
import { useIsChatArchived } from "../../../archive/archiveState";
import { BlockedChatNotice } from "../../../safety/BlockedChatNotice";
import { useBlockedPartner } from "../../../safety/useBlockedPartner";

interface ChatEditorSectionProps {
    useCM: ChatManagementState;
    isInEdit: boolean;
    editTargetMessage?: MessageProps | ThreadMessageProps;
    chat: ChatProps | ThreadProps;
    myself: UserProps;
    numEditorLines: number;
    setCurrentChat: (chat: ChatProps | ThreadProps) => void;
    setIsInEdit: (edit: boolean) => void;
    setMyself: (user: UserProps) => void;
    setNumEditorLines: (lines: number) => void;
    useUISM: UIStateManagementState;
    socket: Socket | null;
    useTEM: TeamManagementState;
    isThread?: boolean;
    thread?: ThreadProps;
    setCurrentThreadChat?: (chat: ThreadProps) => void;
    pendingFiles?: File[];
    clearPendingFiles?: () => void;
}

export const ChatEditorSection = ({
    useCM,
    isInEdit,
    editTargetMessage,
    chat,
    myself,
    numEditorLines,
    setCurrentChat,
    setIsInEdit,
    setMyself,
    setNumEditorLines,
    useUISM,
    socket,
    useTEM,
    isThread = false,
    thread,
    setCurrentThreadChat,
    pendingFiles,
    clearPendingFiles,
}: ChatEditorSectionProps) => {
    // An archived group chat (or project chat) takes no message, so its composer is replaced by the
    // read-only notice (MIP-1693). The thread belongs to the chat, so it is covered too.
    const archived = useIsChatArchived(chat as ChatProps);
    // A direct chat with somebody the reader blocked has no text box (MIP-3864): nothing is sent to
    // them by mistake. A message already being edited keeps its editor.
    const blocked = useBlockedPartner(chat);
    const closedByBlock = blocked !== null && !isInEdit;
    // A file dropped on such a chat must not wait for the text box to come back.
    useEffect(() => {
        if (closedByBlock && pendingFiles?.length) clearPendingFiles?.();
    }, [closedByBlock, pendingFiles, clearPendingFiles]);
    if (archived) {
        return (
            <Box sx={{ paddingLeft: 1, paddingRight: 1, paddingBottom: 1 }}>
                <ArchivedBanner
                    kind="chat"
                    projectChat={(chat as ChatProps).project?.projectId != null}
                />
            </Box>
        );
    }
    if (closedByBlock) {
        return (
            <Box sx={{ paddingLeft: 1, paddingRight: 1, paddingBottom: 1 }}>
                <BlockedChatNotice person={blocked} />
            </Box>
        );
    }
    if (isThread) {
        return (
            <Box sx={{ paddingLeft: 1, paddingRight: 1, paddingBottom: 1 }}>
                {isInEdit === true && editTargetMessage && (
                    <BnUpdateThreadEditor
                        isInEdit={isInEdit}
                        message={editTargetMessage as ThreadMessageProps}
                        myself={myself}
                        numEditorLines={numEditorLines}
                        setCurrentChat={setCurrentChat as (chat: ChatProps) => void}
                        setIsInEdit={setIsInEdit}
                        setMyself={setMyself}
                        setNumEditorLines={setNumEditorLines}
                        socket={socket}
                        thread={thread!}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                    />
                )}
                {isInEdit === false && (
                    <BnThreadEditor
                        clearPendingFiles={clearPendingFiles}
                        myself={myself}
                        numEditorLines={numEditorLines}
                        pendingFiles={pendingFiles}
                        setCurrentChat={setCurrentChat as (chat: ChatProps) => void}
                        setCurrentThreadChat={setCurrentThreadChat!}
                        setMyself={setMyself}
                        setNumEditorLines={setNumEditorLines}
                        socket={socket}
                        thread={thread!}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                    />
                )}
            </Box>
        );
    }

    return (
        <Box sx={{ paddingLeft: 1, paddingRight: 1, paddingBottom: 1 }}>
            {isInEdit === true && editTargetMessage && (
                <BnUpdateEditor
                    chat={chat as ChatProps}
                    isInEdit={isInEdit}
                    message={editTargetMessage as MessageProps}
                    myself={myself}
                    numEditorLines={numEditorLines}
                    setIsInEdit={setIsInEdit}
                    setMyself={setMyself}
                    setNumEditorLines={setNumEditorLines}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}
            {isInEdit === false && (
                <BnChatEditor
                    chat={chat as ChatProps}
                    clearPendingFiles={clearPendingFiles}
                    myself={myself}
                    numEditorLines={numEditorLines}
                    pendingFiles={pendingFiles}
                    setCurrentChat={setCurrentChat as (chat: ChatProps) => void}
                    setMyself={setMyself}
                    setNumEditorLines={setNumEditorLines}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}
        </Box>
    );
};
