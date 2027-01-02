import { useEffect, useRef } from "react";
import { Socket } from "socket.io-client";

import {
    forgetAskingComments,
    holdsAiMention,
    sendAskingComment,
    type CommentAskTarget,
} from "../../../features/tasks/services/commentAiAsks";
import {
    commentFirstLine,
    CommentHostContext,
    emitCommentActivity,
    emitCommentMention,
    extractCommentMentions,
} from "./commentMentions";
import { CommentApiAuth, deleteCommentActivities } from "./deleteCommentActivities";
import { updateCommentActivityLine } from "./updateCommentActivityLine";

// ─────────────────────────────────────────────────────────────────────────
// Wraps a BlockNote `YjsThreadStore`'s write methods so that committing a
// comment (new thread, reply, or edit) fans its `@`/`#` mentions out to the
// activity system — the comment twin of the body-mention emit in
// `sendUpdatedSpecificTask` / `emitNoteMention`.
//
// The delete methods are wrapped too: after a comment or a thread is deleted, the API is told
// the ids so the rows that announced them go (`deleteCommentActivities`). After an edit that
// changes the first line, it is told the new one, for the same rows (`updateCommentActivityLine`).
//
// TWO emits ride the create / edit wrappers:
//   1. The MENTION emit (`emitCommentMention`) — fires on every write (create
//      OR edit) whose `@`/`#` mention set changed, one activity per newly-
//      mentioned user, mirroring the body-mention delta semantics.
//   2. The PARTICIPANT emit (`emitCommentActivity`) — fires on CREATE only
//      (new thread / added comment), telling the surface's owner + stake-
//      holders a comment was left even when it mentions no one. It forwards
//      the comment's mention set so the server can EXCLUDE those users (they
//      get the more-specific mention row from #1). Edits never fire it — a
//      comment already announced its author; re-paging on an edit is noise.
//
// Why wrap the store rather than diff the Yjs `threads` map: `createThread` /
// `addComment` / `updateComment` are instance arrow-fn properties that the
// CommentsExtension invokes by property lookup at call time (see
// `@blocknote/core` comments plugin), and they run ONLY on the authoring
// client with the exact committed body in hand. A `subscribe()` diff would
// instead fire on every connected client and force author-gating + body
// reconstruction. Wrapping is exactly-once, author-only, and body-in-hand.
//
// The store is the source of truth for a comment's PRIOR mentions, so an
// edit computes its newly/removed delta by reading the pre-edit comment via
// `getThread` — no local ref-tracking that could drift across reloads.
// ─────────────────────────────────────────────────────────────────────────

type WritableThreadStore = {
    createThread: (options: {
        initialComment: { body: unknown; metadata?: unknown };
        metadata?: unknown;
    }) => Promise<{ id: string; comments: { id: string }[] }>;
    addComment: (options: {
        comment: { body: unknown; metadata?: unknown };
        threadId: string;
    }) => Promise<{ id: string }>;
    updateComment: (options: {
        comment: { body: unknown; metadata?: unknown };
        threadId: string;
        commentId: string;
    }) => Promise<void>;
    deleteComment: (options: {
        threadId: string;
        commentId: string;
        softDelete?: boolean;
    }) => Promise<void>;
    deleteThread: (options: { threadId: string }) => Promise<void>;
    getThread: (threadId: string) => {
        comments?: { id: string; body?: unknown }[];
    } | null;
};

type EmitterArgs = CommentApiAuth & {
    /** The store returned by `useCollaborativeBlockNote`. Null until the
     *  collaborative provider connects (comments disabled / not yet ready). */
    threadStore: unknown;
    socket: Socket | null;
    /** Resolves the host surface for a mention emit. A function (not a value)
     *  so the effect can stay keyed on the stable store identity while always
     *  reading the CURRENT host coordinates — a note editor swaps notes
     *  without the store being torn down. Returns null to suppress emits
     *  (e.g. host ids not ready yet). */
    getHost: () => CommentHostContext | null;
};

/** The document as the asks' route names it. */
const askTarget = (host: CommentHostContext | null): CommentAskTarget | null => {
    if (!host) return null;
    if (host.surfaceType === 5) return host.taskId ? { kind: "task", taskId: host.taskId } : null;
    return host.noteId
        ? { kind: "note", noteType: host.surfaceType - 5, noteId: host.noteId }
        : null;
};

// Type guard: only wrap once the store is present and exposes the write API.
const isWritableStore = (s: unknown): s is WritableThreadStore => {
    if (!s || typeof s !== "object") return false;
    const st = s as Record<string, unknown>;
    return (
        typeof st.createThread === "function" &&
        typeof st.addComment === "function" &&
        typeof st.updateComment === "function" &&
        typeof st.deleteComment === "function" &&
        typeof st.deleteThread === "function" &&
        typeof st.getThread === "function"
    );
};

export const useCommentMentionEmitter = ({
    threadStore,
    socket,
    getHost,
    accessToken,
    teamId,
}: EmitterArgs): void => {
    // A ref, not an effect dependency: a refreshed token must not re-wrap the store.
    const authRef = useRef<CommentApiAuth>({ accessToken, teamId });
    useEffect(() => {
        authRef.current = { accessToken, teamId };
    }, [accessToken, teamId]);

    useEffect(() => {
        if (!isWritableStore(threadStore)) return;
        const store = threadStore;

        // A mention emit never blocks or breaks a comment write: the comment
        // is already committed to the Yjs doc by the time we get here, and a
        // failed activity is strictly less bad than a lost comment.
        const emit = (args: {
            commentId: string;
            commentThreadId: string;
            body: unknown;
            prevBody?: unknown;
        }) => {
            try {
                const host = getHost();
                if (!host) return;
                const { userIds, groupIds } = extractCommentMentions(args.body);
                const prev = args.prevBody ? extractCommentMentions(args.prevBody).userIds : [];
                const prevSet = new Set(prev);
                const currSet = new Set(userIds);
                const newly = userIds.filter((u) => !prevSet.has(u));
                const removed = prev.filter((u) => !currSet.has(u));
                if (newly.length === 0 && removed.length === 0) return;
                emitCommentMention(socket, {
                    host,
                    commentId: args.commentId,
                    commentThreadId: args.commentThreadId,
                    newlyMentionedUserIds: newly,
                    allMentionedUserIds: userIds,
                    removedUserIds: removed,
                    mentionedGroupIds: groupIds,
                    firstLineContent: commentFirstLine(args.body),
                    tsMentionedAt: new Date().toISOString(),
                });
            } catch {
                // Extraction / emit failure must not surface to the writer.
            }
        };

        // The general-comment participant fan-out — CREATE paths only. Unlike
        // `emit` above it is NOT gated on a mention delta: its whole purpose is
        // to notify the owner + stakeholders when a comment mentions no one. It
        // forwards the comment's own mention set (users + groups) so the server
        // can exclude those recipients (they get the mention row instead).
        const emitParticipants = (args: { commentId: string; body: unknown }) => {
            try {
                const host = getHost();
                if (!host) return;
                const { userIds, groupIds } = extractCommentMentions(args.body);
                emitCommentActivity(socket, {
                    host,
                    commentId: args.commentId,
                    mentionedUserIds: userIds,
                    mentionedGroupIds: groupIds,
                    firstLineContent: commentFirstLine(args.body),
                    tsMentionedAt: new Date().toISOString(),
                });
            } catch {
                // Never surface an activity failure to the comment writer.
            }
        };

        // A comment that mentions "AI app" (or did before this edit) is sent to the API, which
        // files the ask. Only here: these run for what THIS person just saved, on this screen.
        const ask = (comment: {
            threadId: string;
            commentId: string;
            body: unknown;
            before?: unknown;
        }) => {
            const target = askTarget(getHost());
            if (!target) return;
            if (!holdsAiMention(comment.body) && !holdsAiMention(comment.before)) return;
            void sendAskingComment(authRef.current.accessToken, target, comment);
        };
        const bodyOf = (threadId: string, commentId: string) =>
            store.getThread(threadId)?.comments?.find((c) => c.id === commentId)?.body;
        const forget = (commentIds: string[]) => {
            const target = askTarget(getHost());
            if (target && commentIds.length > 0)
                void forgetAskingComments(authRef.current.accessToken, target, commentIds);
        };

        const origCreateThread = store.createThread;
        const origAddComment = store.addComment;
        const origUpdateComment = store.updateComment;

        store.createThread = async (options) => {
            const thread = await origCreateThread(options);
            // The initial comment is the first (only) comment on the new
            // thread; its id comes back on the returned ThreadData.
            const commentId = thread.comments?.[0]?.id ?? thread.id;
            emit({
                commentId,
                commentThreadId: thread.id,
                body: options.initialComment?.body,
            });
            // CREATE — also fan out to the surface's owner + stakeholders.
            emitParticipants({ commentId, body: options.initialComment?.body });
            ask({ threadId: thread.id, commentId, body: options.initialComment?.body });
            return thread;
        };

        store.addComment = async (options) => {
            const comment = await origAddComment(options);
            emit({
                commentId: comment.id,
                commentThreadId: options.threadId,
                body: options.comment?.body,
            });
            // CREATE — also fan out to the surface's owner + stakeholders.
            emitParticipants({ commentId: comment.id, body: options.comment?.body });
            ask({
                threadId: options.threadId,
                commentId: comment.id,
                body: options.comment?.body,
            });
            return comment;
        };

        store.updateComment = async (options) => {
            // Snapshot the pre-edit body BEFORE the write so we can diff the
            // mention set (newly-added get a row, removed get theirs deleted).
            const prevBody = store
                .getThread(options.threadId)
                ?.comments?.find((c) => c.id === options.commentId)?.body;
            await origUpdateComment(options);
            emit({
                commentId: options.commentId,
                commentThreadId: options.threadId,
                body: options.comment?.body,
                prevBody,
            });
            ask({
                threadId: options.threadId,
                commentId: options.commentId,
                body: options.comment?.body,
                before: prevBody ?? [],
            });
            const firstLine = commentFirstLine(options.comment?.body);
            if (firstLine !== commentFirstLine(prevBody)) {
                updateCommentActivityLine(
                    getHost(),
                    options.commentId,
                    firstLine,
                    () => authRef.current
                );
            }
        };

        const origDeleteComment = store.deleteComment;
        const origDeleteThread = store.deleteThread;

        store.deleteComment = async (options) => {
            const asked = holdsAiMention(bodyOf(options.threadId, options.commentId));
            await origDeleteComment(options);
            if (asked) forget([options.commentId]);
            deleteCommentActivities(getHost(), [options.commentId], () => authRef.current);
        };

        store.deleteThread = async (options) => {
            // Read the ids first: they are gone with the thread.
            const comments = store.getThread(options.threadId)?.comments ?? [];
            const commentIds = comments.map((c) => c.id);
            const asked = comments.filter((c) => holdsAiMention(c.body)).map((c) => c.id);
            await origDeleteThread(options);
            forget(asked);
            deleteCommentActivities(getHost(), commentIds, () => authRef.current);
        };

        return () => {
            // Restore originals so a store that outlives this effect (or a
            // double-invoked Strict-Mode mount) isn't left double-wrapped.
            store.createThread = origCreateThread;
            store.addComment = origAddComment;
            store.updateComment = origUpdateComment;
            store.deleteComment = origDeleteComment;
            store.deleteThread = origDeleteThread;
        };
        // Keyed on the store identity + socket only. `getHost` is read fresh
        // on each emit, so swapping the host note doesn't need a re-wrap and
        // won't tear down the wrappers mid-session.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [threadStore, socket]);
};
