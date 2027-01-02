import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { AI_ASKS_REFRESH_MS } from "../../tasks/hooks/useTaskAiAsks";
import type { AiAskAction } from "../../tasks/services/taskAiAsks";
import { actOnChatAiAsk, loadChatAiAsks, type ChatAiAsk } from "../services/chatAiAsks";

// One read per chat however many of its messages ask, so the answers live outside the rows.
type Chat = {
    asks: Map<string, ChatAiAsk>;
    listeners: Set<() => void>;
    /** Messages a read has already been made for. */
    asked: Set<string>;
    timer: number | null;
    latest: number;
};

const chats = new Map<string, Chat>();

const chatOf = (channelId: string): Chat => {
    let chat = chats.get(channelId);
    if (!chat) {
        chat = { asks: new Map(), listeners: new Set(), asked: new Set(), timer: null, latest: 0 };
        chats.set(channelId, chat);
    }
    return chat;
};

const refresh = async (accessToken: string | null, channelId: string, force: boolean) => {
    const chat = chatOf(channelId);
    const ticket = ++chat.latest;
    const next = await loadChatAiAsks(accessToken, channelId, force);
    if (next === null || ticket !== chat.latest) return;
    const asks = new Map(
        next.asks.map((ask) => {
            // The same answer keeps the same object, so its line does not draw again.
            const had = chat.asks.get(ask.messageId);
            const same = had && JSON.stringify(had) === JSON.stringify(ask);
            return [ask.messageId, same ? had : ask] as const;
        })
    );
    chat.asks = asks;
    chat.listeners.forEach((listener) => listener());
};

/**
 * The ask on one of the person's own messages (MIP-4344): read when the message appears or changes,
 * when the tab comes back, and every minute while one of the chat's waits.
 */
export const useChatAiAsk = (channelId: string, messageId: string, version: string) => {
    const accessToken = useOptionalAccessToken();
    const [failed, setFailed] = useState(false);

    const subscribe = useCallback(
        (listener: () => void) => {
            const chat = chatOf(channelId);
            chat.listeners.add(listener);
            const comeBack = () => {
                if (document.visibilityState === "visible") {
                    void refresh(accessToken, channelId, false);
                }
            };
            chat.timer ??= window.setInterval(() => {
                const open = [...chat.asks.values()].some(
                    (a) => a.state === "waiting" || a.state === "seen"
                );
                if (open) comeBack();
            }, AI_ASKS_REFRESH_MS);
            document.addEventListener("visibilitychange", comeBack);
            return () => {
                document.removeEventListener("visibilitychange", comeBack);
                chat.listeners.delete(listener);
                // The last line of the chat left: nothing is kept or read.
                if (chat.listeners.size === 0) {
                    if (chat.timer !== null) window.clearInterval(chat.timer);
                    chats.delete(channelId);
                }
            };
        },
        [accessToken, channelId]
    );

    const ask = useSyncExternalStore(subscribe, () => chats.get(channelId)?.asks.get(messageId));

    useEffect(() => {
        const chat = chatOf(channelId);
        const seen = `${messageId}:${version}`;
        if (chat.asked.has(seen)) return;
        chat.asked.add(seen);
        // The lines that mount together share one request.
        void refresh(accessToken, channelId, false);
    }, [accessToken, channelId, messageId, version]);

    const act = useCallback(
        async (target: ChatAiAsk, action: AiAskAction) => {
            setFailed(false);
            const saved = await actOnChatAiAsk(accessToken, channelId, target.askId, action);
            if (saved) await refresh(accessToken, channelId, true);
            else setFailed(true);
        },
        [accessToken, channelId]
    );

    return { ask, failed, act };
};
