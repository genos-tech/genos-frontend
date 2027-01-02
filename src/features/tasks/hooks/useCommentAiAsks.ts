import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import {
    actOnCommentAiAsk,
    loadCommentAiAsks,
    NO_COMMENT_AI_ASKS,
    onCommentAsksChanged,
    targetKey,
    type CommentAiAsks,
    type CommentAskTarget,
} from "../services/commentAiAsks";
import type { AiAskAction } from "../services/taskAiAsks";
import { AI_ASKS_REFRESH_MS } from "./useTaskAiAsks";

/**
 * The asks in one note's or task description's comments (MIP-4343). Read only when a comment there
 * asks (`wanted`), then when the comments change, when this browser changes an ask, when the tab
 * comes back, and every minute while one waits.
 */
export const useCommentAiAsks = (
    target: CommentAskTarget,
    wanted: boolean,
    refreshKey: string
) => {
    const accessToken = useOptionalAccessToken();
    const key = targetKey(target);
    const targetRef = useLatestRef(target);
    const wantedRef = useLatestRef(wanted);
    const [data, setData] = useState<CommentAiAsks & { key: string }>({
        key,
        ...NO_COMMENT_AI_ASKS,
    });
    const [failedId, setFailedId] = useState<number | null>(null);
    const latest = useRef(0);

    const refresh = useCallback(
        async (force = false) => {
            if (!wantedRef.current) return;
            const ticket = ++latest.current;
            const next = await loadCommentAiAsks(accessToken, targetRef.current, force);
            if (next === null || ticket !== latest.current) return;
            const named = { key: targetKey(targetRef.current), ...next };
            // The same answer keeps the same objects, so nothing under it draws again.
            setData((prev) => (JSON.stringify(prev) === JSON.stringify(named) ? prev : named));
        },
        [accessToken, targetRef, wantedRef]
    );

    useEffect(() => {
        void refresh(true);
    }, [refresh, key, wanted, refreshKey]);

    const shown = useLatestRef(data);
    useEffect(() => {
        const comeBack = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        const timer = window.setInterval(() => {
            if (shown.current.asks.some((a) => a.state === "waiting" || a.state === "seen"))
                comeBack();
        }, AI_ASKS_REFRESH_MS);
        document.addEventListener("visibilitychange", comeBack);
        const off = onCommentAsksChanged((changed) => {
            if (changed === targetKey(targetRef.current)) void refresh(true);
        });
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", comeBack);
            off();
        };
    }, [refresh, shown, targetRef]);

    const act = useCallback(
        async (askId: number, action: AiAskAction) => {
            setFailedId(null);
            const saved = await actOnCommentAiAsk(accessToken, targetRef.current, askId, action);
            if (!saved) setFailedId(askId);
        },
        [accessToken, targetRef]
    );

    // An answer for the document shown before says nothing about this one.
    const asks = data.key === key ? data.asks : NO_COMMENT_AI_ASKS.asks;
    const byComment = useMemo(() => new Map(asks.map((a) => [a.commentRef, a] as const)), [asks]);
    return { byComment, failedId, act };
};

/** Does a comment box here offer the "AI app" row? One read when the box opens. */
export const useCommentAiAskSupported = (
    target: CommentAskTarget | null,
    open: boolean
): boolean => {
    const accessToken = useOptionalAccessToken();
    const key = open && target ? targetKey(target) : null;
    const targetRef = useLatestRef(target);
    const [supported, setSupported] = useState<string | null>(null);
    useEffect(() => {
        let gone = false;
        const now = targetRef.current;
        if (key && now) {
            void loadCommentAiAsks(accessToken, now).then((data) => {
                if (!gone) setSupported(data?.supported === true ? key : null);
            });
        }
        return () => {
            gone = true;
        };
    }, [accessToken, key, targetRef]);
    return key !== null && supported === key;
};
