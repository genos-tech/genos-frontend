// "Ask your AI app" from a comment on a note or on a task's description (MIP-4343). These comments
// live in the shared document, so the server does not see them being written: the app sends the
// comment the person just saved, on their own session. Nothing else makes an ask.
//
// `/api/v2/task/asks/comment/`. A server that predates it answers 404: no "AI app" row, no lines.

import axios from "axios";

import { AI_APP_MENTION_ID } from "../../../components/editors/aiAppId";
import { toast } from "../../../components/ui/feedback/toastStore";
import { getMessages } from "../../../i18n";
import { authApi } from "../../../services/api";
import { createRequestCache } from "../../../services/requestCache";
import { mapAiAsk, type AiAsk, type AiAskAction } from "./taskAiAsks";

export type CommentAskTarget =
    | { kind: "note"; noteType: number; noteId: number }
    | { kind: "task"; taskId: number };

export type CommentAiAsk = Omit<AiAsk, "commentId" | "doneCommentId"> & {
    doneCommentId: null;
    /** The comment's id in the document: what the thread card looks it up by. */
    commentRef: string;
};

export type CommentAiAsks = { supported: boolean; asks: CommentAiAsk[] };

export const NO_COMMENT_AI_ASKS: CommentAiAsks = { supported: false, asks: [] };

const URL = "/task/asks/comment/";

const wire = (target: CommentAskTarget) =>
    target.kind === "note"
        ? { surface: "note", note_type: target.noteType, note_id: target.noteId }
        : { surface: "task_body", task_id: target.taskId };

export const targetKey = (target: CommentAskTarget): string =>
    target.kind === "note" ? `n${target.noteType}:${target.noteId}` : `t${target.taskId}`;

/** Does this comment body hold the "AI app" mention? */
export const holdsAiMention = (body: unknown): boolean => {
    if (Array.isArray(body)) return body.some(holdsAiMention);
    if (!body || typeof body !== "object") return false;
    const node = body as { type?: unknown; props?: { userId?: unknown } };
    if (node.type === "mention") return node.props?.userId === AI_APP_MENTION_ID;
    return Object.values(body).some((v) => typeof v === "object" && holdsAiMention(v));
};

// Dedup only (no TTL).
const reads = createRequestCache<CommentAiAsks | null>({ ttlMs: 0 });

const listeners = new Set<(key: string) => void>();
/** Called when this browser changed an ask, so that the thread card reads again. */
export const onCommentAsksChanged = (listener: (key: string) => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
const changed = (target: CommentAskTarget) => {
    listeners.forEach((listener) => listener(targetKey(target)));
};

/** `null` means the read failed: keep what is shown. */
export const loadCommentAiAsks = (
    accessToken: string | null,
    target: CommentAskTarget,
    force = false
): Promise<CommentAiAsks | null> => {
    const api = authApi(accessToken);
    if (!api) return Promise.resolve(null);
    return reads.get(
        targetKey(target),
        async () => {
            try {
                const res = await api.get(URL, {
                    params: wire(target),
                    suppressErrorToast: true,
                });
                const rows: unknown = res.data?.asks;
                if (!Array.isArray(rows)) return NO_COMMENT_AI_ASKS;
                return {
                    supported: res.data.supported === true,
                    asks: rows.flatMap((row): CommentAiAsk[] => {
                        const ref = (row as { comment_ref?: unknown }).comment_ref;
                        // The same fields as a task comment's ask, but for the comment numbers.
                        const ask = mapAiAsk({ ...(row as object), comment_id: 0 });
                        if (!ask || typeof ref !== "string") return [];
                        return [{ ...ask, doneCommentId: null, commentRef: ref }];
                    }),
                };
            } catch (error) {
                if (axios.isAxiosError(error) && error.response?.status === 404)
                    return NO_COMMENT_AI_ASKS;
                return null;
            }
        },
        { forceRefresh: force }
    );
};

const post = async (
    accessToken: string | null,
    target: CommentAskTarget,
    data: Record<string, unknown>
): Promise<"saved" | "unsupported" | "failed"> => {
    const api = authApi(accessToken);
    if (!api) return "failed";
    try {
        await api.post(URL, { ...wire(target), ...data }, { suppressErrorToast: true });
        changed(target);
        return "saved";
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) return "unsupported";
        return "failed";
    }
};

/** Tried twice before the person is told: an ask that did not arrive must not look asked. */
export const sendAskingComment = async (
    accessToken: string | null,
    target: CommentAskTarget,
    comment: { threadId: string; commentId: string; body: unknown; before?: unknown },
    retryMs = 2000
): Promise<void> => {
    const data = {
        thread_id: comment.threadId,
        comment_id: comment.commentId,
        body: comment.body,
        ...(comment.before !== undefined ? { before: comment.before } : {}),
    };
    if ((await post(accessToken, target, data)) !== "failed") return;
    await new Promise((resolve) => setTimeout(resolve, retryMs));
    if ((await post(accessToken, target, data)) !== "failed") return;
    toast.error(getMessages().common.editor.aiAppNotAsked);
};

/** Comments that asked were deleted: their asks go. */
export const forgetAskingComments = async (
    accessToken: string | null,
    target: CommentAskTarget,
    commentIds: string[]
): Promise<void> => {
    await post(accessToken, target, { deleted: commentIds });
};

/** False when it did not save. */
export const actOnCommentAiAsk = async (
    accessToken: string | null,
    target: CommentAskTarget,
    askId: number,
    action: AiAskAction
): Promise<boolean> => (await post(accessToken, target, { ask_id: askId, action })) === "saved";
