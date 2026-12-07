import { useEffect } from "react";

import { WebSocketSyncProps } from "./types/websocket-sync";

import { cleanupWebSocketHandlers, setupWebSocketHandlers } from "./handlers/websocket-handlers";
import { useLatestRef } from "./useLatestRef";

export const webSocketSync = (props: WebSocketSyncProps) => {
    const {
        accessToken,
        socket,
        myself,
        isLoading,
        funcSetInboxItems,
        currentProject,
        currentPreviewTaskId,
        setIsTaskCommentUpdated,
        useCM,
        useTEM,
        notificationManager,
    } = props;

    // Set up again for the dependencies below only; these are read as they are at that moment.
    const latest = useLatestRef({
        socket,
        myself,
        currentProject,
        currentPreviewTaskId,
        setIsTaskCommentUpdated,
        funcSetInboxItems,
        useCM,
        useTEM,
    });

    useEffect(() => {
        const {
            socket,
            myself,
            currentProject,
            currentPreviewTaskId,
            setIsTaskCommentUpdated,
            funcSetInboxItems,
            useCM,
            useTEM,
        } = latest.current;
        if (socket === null) {
            return;
        }

        setupWebSocketHandlers(
            socket,
            myself,
            accessToken,
            currentProject,
            currentPreviewTaskId,
            setIsTaskCommentUpdated,
            funcSetInboxItems,
            useCM,
            useTEM,
            notificationManager
        );

        return () => {
            cleanupWebSocketHandlers(socket);
        };
    }, [
        accessToken,
        isLoading,
        useCM.allChats,
        useCM.currentMainChat,
        useCM.currentSubChat,
        useCM.currentThreadChat,
        notificationManager,
        latest,
    ]);
};
