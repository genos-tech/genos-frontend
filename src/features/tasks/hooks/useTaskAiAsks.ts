import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import {
    actOnAiAsk,
    loadTaskAiAsks,
    NO_AI_ASKS,
    type AiAsk,
    type AiAskAction,
    type TaskAiAsks,
} from "../services/taskAiAsks";
import { onTaskTouched } from "../services/taskEvents";

/** How often an open task looks again while an ask waits and the page is visible. */
export const AI_ASKS_REFRESH_MS = 60_000;

const unfinished = (a: AiAsk) => a.state === "waiting" || a.state === "seen";

/**
 * The "ask your AI app" records of one task (MIP-4336): the state line under each asking comment,
 * and whether the comment box offers the "AI app" row (`supported`).
 *
 * Reads when the task opens, when its comments change (a new ask, a reply, or the server's "edited"
 * push when an ask is seen or done), when the tab comes back, and every minute while one waits.
 */
export const useTaskAiAsks = (taskId: number | undefined, refreshKey: unknown) => {
    const accessToken = useOptionalAccessToken();
    const [data, setData] = useState<TaskAiAsks>(NO_AI_ASKS);
    const [failedId, setFailedId] = useState<number | null>(null);
    const latest = useRef(0);

    const refresh = useCallback(
        async (force = false) => {
            if (!taskId) return;
            const ticket = ++latest.current;
            const next = await loadTaskAiAsks(accessToken, taskId, force);
            if (next === null || ticket !== latest.current) return;
            // The same answer keeps the same objects, so nothing under it draws again.
            setData((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        },
        [accessToken, latest, taskId]
    );

    useEffect(() => {
        latest.current += 1;
        setData(NO_AI_ASKS);
        setFailedId(null);
    }, [latest, taskId]);

    useEffect(() => {
        void refresh();
    }, [refresh, refreshKey]);

    const shown = useLatestRef(data);
    useEffect(() => {
        const comeBack = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        const timer = window.setInterval(() => {
            if (shown.current.asks.some(unfinished)) comeBack();
        }, AI_ASKS_REFRESH_MS);
        document.addEventListener("visibilitychange", comeBack);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", comeBack);
        };
    }, [refresh, shown]);

    useEffect(
        () =>
            onTaskTouched((detail) => {
                if (detail.taskId === taskId && detail.kind === "comment") void refresh();
            }),
        [refresh, taskId]
    );

    const act = useCallback(
        async (ask: AiAsk, action: AiAskAction) => {
            if (!taskId) return;
            setFailedId(null);
            const saved = await actOnAiAsk(accessToken, taskId, ask.askId, action);
            if (!saved) setFailedId(ask.askId);
            await refresh(true);
        },
        [accessToken, refresh, taskId]
    );

    const byComment = useMemo(
        () => new Map(data.asks.map((a) => [a.commentId, a] as const)),
        [data]
    );
    return { supported: data.supported, byComment, failedId, act };
};

/** Does this task's comment box offer the "AI app" row? One read when the box opens. */
export const useAiAskSupported = (taskId: number | undefined): boolean => {
    const accessToken = useOptionalAccessToken();
    const [supported, setSupported] = useState(false);
    useEffect(() => {
        let gone = false;
        setSupported(false);
        if (taskId) {
            void loadTaskAiAsks(accessToken, taskId).then((data) => {
                if (!gone) setSupported(data?.supported === true);
            });
        }
        return () => {
            gone = true;
        };
    }, [accessToken, taskId]);
    return supported;
};
