import { useCallback, useEffect, useSyncExternalStore } from "react";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import {
    ensureTaskCard,
    getTaskCard,
    subscribeTaskCard,
    TaskCardEntry,
    updateTaskCardViewer,
} from "./taskCardStore";

export const useLiveTaskCard = (
    taskId: number,
    messageStamp: string,
    viewerId: string
): TaskCardEntry | undefined => {
    const { accessToken } = useAuth();
    const subscribe = useCallback((cb: () => void) => subscribeTaskCard(taskId, cb), [taskId]);
    const entry = useSyncExternalStore(subscribe, () => getTaskCard(taskId));
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        updateTaskCardViewer({ accessToken, userId: viewerId });
    }, [accessToken, viewerId]);
    useEffect(() => {
        ensureTaskCard(taskId, messageStamp, { accessToken: getToken(), userId: viewerId });
    }, [taskId, messageStamp, getToken, sessionKey, viewerId]);
    return entry;
};
