// "Ask your AI app" from a chat message or a thread reply (MIP-4344). The server files the ask when
// the person's message is sent; this reads the person's own asks of one chat, for the line under
// those messages. Nobody else is told anything: to them a message is only its words.
//
// `/api/v2/task/asks/chat/`. A server that predates it answers 404: no "AI app" row, no lines.

import axios from "axios";

import { authApi } from "../../../services/api";
import { createRequestCache } from "../../../services/requestCache";
import type { AiAsk, AiAskAction } from "../../tasks/services/taskAiAsks";

export type ChatAiAsk = Omit<AiAsk, "commentId" | "doneCommentId"> & {
    doneCommentId: null;
    messageId: string;
    /** What the AI app says came of it. */
    result: string | null;
};

export type ChatAiAsks = { supported: boolean; asks: ChatAiAsk[] };

export const NO_CHAT_AI_ASKS: ChatAiAsks = { supported: false, asks: [] };

const URL = "/task/asks/chat/";

type Wire = {
    ask_id?: number;
    message_id?: string;
    state?: string;
    seen_at?: string | null;
    seen_app?: string | null;
    done_at?: string | null;
    done_app?: string | null;
    result?: string | null;
};

const STATES = ["waiting", "seen", "done", "closed"];

const mapAsk = (w: Wire): ChatAiAsk | null => {
    if (typeof w.ask_id !== "number" || typeof w.message_id !== "string") return null;
    if (!STATES.includes(w.state ?? "")) return null;
    return {
        askId: w.ask_id,
        messageId: w.message_id,
        askerName: "",
        mine: true,
        state: w.state as ChatAiAsk["state"],
        seenAt: w.seen_at ?? null,
        seenApp: (w.seen_app as ChatAiAsk["seenApp"]) ?? null,
        doneAt: w.done_at ?? null,
        doneApp: (w.done_app as ChatAiAsk["doneApp"]) ?? null,
        doneCommentId: null,
        result: w.result ?? null,
    };
};

// Dedup only (no TTL).
const reads = createRequestCache<ChatAiAsks | null>({ ttlMs: 0 });

/** `null` means the read failed: keep what is shown. */
export const loadChatAiAsks = (
    accessToken: string | null,
    channelId: string,
    force = false
): Promise<ChatAiAsks | null> => {
    const api = authApi(accessToken);
    if (!api) return Promise.resolve(null);
    return reads.get(
        channelId,
        async () => {
            try {
                const res = await api.get<{ supported?: boolean; asks?: Wire[] }>(URL, {
                    params: { channel_id: channelId },
                    suppressErrorToast: true,
                });
                return {
                    supported: res.data?.supported === true,
                    asks: (res.data?.asks ?? []).flatMap((w) => mapAsk(w) ?? []),
                };
            } catch (error) {
                return axios.isAxiosError(error) && error.response?.status === 404
                    ? NO_CHAT_AI_ASKS
                    : null;
            }
        },
        { forceRefresh: force }
    );
};

/** False when the button's change did not save. */
export const actOnChatAiAsk = async (
    accessToken: string | null,
    channelId: string,
    askId: number,
    action: AiAskAction
): Promise<boolean> => {
    const api = authApi(accessToken);
    if (!api) return false;
    try {
        await api.post(
            URL,
            { channel_id: channelId, ask_id: askId, action },
            { suppressErrorToast: true }
        );
        return true;
    } catch {
        return false;
    }
};

/** Does the message box of this chat offer the "AI app" row? Read when its `@` menu opens. */
export const chatAiAsksSupported = async (
    accessToken: string | null,
    channelId: string
): Promise<boolean> => (await loadChatAiAsks(accessToken, channelId))?.supported === true;
