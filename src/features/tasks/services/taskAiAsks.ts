// "Ask your AI app" from a task comment (MIP-4336): the asks on one task, and the asker's own
// Mark done, Cancel and Ask again.
//
// `GET /api/v2/task/asks/by-task/?task_id=` answers `{supported, asks}`. A server that predates it
// answers 404, and one with the switch off `supported: false`: no "AI app" row, no state lines.

import axios from "axios";

import { authApi } from "../../../services/api";
import { createRequestCache } from "../../../services/requestCache";
import type { ViaApp } from "../utils/viaSource";

export type AiAskState = "waiting" | "seen" | "done" | "closed";

export type AiAsk = {
    askId: number;
    /** The task comment that holds the ask: the key the comment list looks it up by. */
    commentId: number;
    askerName: string;
    mine: boolean;
    state: AiAskState;
    seenAt: string | null;
    /** `other` for an app with no name of its own. */
    seenApp: ViaApp | "other" | null;
    doneAt: string | null;
    /** Null when the person marked it done. */
    doneApp: ViaApp | "other" | null;
    doneCommentId: number | null;
};

export type TaskAiAsks = { supported: boolean; asks: AiAsk[] };

export const NO_AI_ASKS: TaskAiAsks = { supported: false, asks: [] };

type Wire = {
    ask_id?: number;
    comment_id?: number;
    asker_name?: string;
    mine?: boolean;
    state?: string;
    seen_at?: string | null;
    seen_app?: string | null;
    done_at?: string | null;
    done_app?: string | null;
    done_comment_id?: number | null;
};

const STATES: readonly string[] = ["waiting", "seen", "done", "closed"];

export const mapAiAsk = (w: Wire): AiAsk | null => {
    if (typeof w.ask_id !== "number" || typeof w.comment_id !== "number") return null;
    if (!STATES.includes(w.state ?? "")) return null;
    return {
        askId: w.ask_id,
        commentId: w.comment_id,
        askerName: w.asker_name ?? "",
        mine: w.mine === true,
        state: w.state as AiAskState,
        seenAt: w.seen_at ?? null,
        seenApp: (w.seen_app as AiAsk["seenApp"]) ?? null,
        doneAt: w.done_at ?? null,
        doneApp: (w.done_app as AiAsk["doneApp"]) ?? null,
        doneCommentId: w.done_comment_id ?? null,
    };
};

// Dedup only (no TTL): the comment list and the comment boxes of one task share one request.
const reads = createRequestCache<TaskAiAsks | null>({ ttlMs: 0 });

/** `null` means the read failed: keep what is shown. */
export const loadTaskAiAsks = (
    accessToken: string | null,
    taskId: number,
    force = false
): Promise<TaskAiAsks | null> => {
    const api = authApi(accessToken);
    if (!api || !taskId) return Promise.resolve(null);
    return reads.get(
        String(taskId),
        async () => {
            try {
                const res = await api.get("/task/asks/by-task/", {
                    params: { task_id: taskId },
                    suppressErrorToast: true,
                });
                const rows: unknown = res.data?.asks;
                if (!Array.isArray(rows)) return NO_AI_ASKS;
                return {
                    supported: res.data.supported === true,
                    asks: rows
                        .map((row) => mapAiAsk(row as Wire))
                        .filter((a): a is AiAsk => a !== null),
                };
            } catch (error) {
                if (axios.isAxiosError(error) && error.response?.status === 404) return NO_AI_ASKS;
                return null;
            }
        },
        { forceRefresh: force }
    );
};

export type AiAskAction = "done" | "cancel" | "again";

/** False when it did not save. */
export const actOnAiAsk = async (
    accessToken: string | null,
    taskId: number,
    askId: number,
    action: AiAskAction
): Promise<boolean> => {
    const api = authApi(accessToken);
    if (!api) return false;
    try {
        await api.post(
            "/task/asks/act/",
            { task_id: taskId, ask_id: askId, action },
            { suppressErrorToast: true }
        );
        return true;
    } catch {
        return false;
    }
};
