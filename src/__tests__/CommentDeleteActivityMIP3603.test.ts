/**
 * Deleting a note or task-body comment tells the API which comments went (MIP-3603), so the
 * activity feed and the unread list drop them. Driven through the real `YjsThreadStore`.
 */
import { DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { YjsThreadStore } from "@blocknote/core/yjs";
import { cleanup, renderHook } from "@testing-library/react";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import type { CommentHostContext } from "../components/editors/sub/commentMentions";
import { useCommentMentionEmitter } from "../components/editors/sub/useCommentMentionEmitter";
import { v3ApiBaseURL } from "../services/v3Api";

const URL = () => `${v3ApiBaseURL()}/api/v3/activities/surface-comment/`;
const body = [
    { type: "paragraph", content: [{ type: "text", text: "words", styles: {} }], children: [] },
];

const makeStore = () =>
    new YjsThreadStore(
        "me",
        new Y.Doc().getMap("threads"),
        new DefaultThreadStoreAuth("me", "editor")
    );

const mount = (
    store: YjsThreadStore,
    host: CommentHostContext | null,
    token: string | null = "token-1"
) =>
    renderHook(
        ({ accessToken }: { accessToken: string | null }) =>
            useCommentMentionEmitter({
                threadStore: store,
                socket: null,
                getHost: () => host,
                accessToken,
                teamId: "team-1",
            }),
        { initialProps: { accessToken: token } }
    );

const threadWithReply = async (store: YjsThreadStore) => {
    const thread = await store.createThread({ initialComment: { body } });
    const reply = await store.addComment({ threadId: thread.id, comment: { body } });
    return { threadId: thread.id, firstId: thread.comments[0].id, replyId: reply.id };
};

const sentBody = (call: number) =>
    vi.mocked(axios.delete).mock.calls[call][1]?.data as { comment_ids: string[] };

let del: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    del = vi.spyOn(axios, "delete").mockResolvedValue({ status: 204 });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("deleting a comment on a note or a task body", () => {
    it("sends the deleted comment of a task body, after it is gone", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, replyId } = await threadWithReply(store);
        let left = -1;
        del.mockImplementation(async () => {
            left = store.getThread(threadId).comments.length;
            return { status: 204 };
        });

        await store.deleteComment({ threadId, commentId: replyId });

        expect(left).toBe(1);
        expect(del).toHaveBeenCalledTimes(1);
        expect(del).toHaveBeenCalledWith(URL(), {
            headers: { Authorization: "Bearer token-1" },
            withCredentials: true,
            data: {
                surface_type: 5,
                team_id: "team-1",
                meta: { taskId: 42 },
                comment_ids: [replyId],
            },
        });
    });

    it.each([6, 7, 8] as const)("names the note on surface %i", async (surfaceType) => {
        const store = makeStore();
        mount(store, { surfaceType, noteId: 7, taskId: 42 });
        const { threadId, firstId } = await threadWithReply(store);

        await store.deleteComment({ threadId, commentId: firstId });

        expect(sentBody(0)).toEqual({
            surface_type: surfaceType,
            team_id: "team-1",
            meta: { noteId: 7 },
            comment_ids: [firstId],
        });
    });

    it("sends every comment of a deleted thread", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 6, noteId: 7 });
        const { threadId, firstId, replyId } = await threadWithReply(store);

        await store.deleteThread({ threadId });

        expect(del).toHaveBeenCalledTimes(1);
        expect(sentBody(0).comment_ids).toEqual([firstId, replyId]);
    });

    it("splits a very long thread into requests of 200 ids", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 6, noteId: 7 });
        const thread = await store.createThread({ initialComment: { body } });
        for (let i = 0; i < 200; i += 1) {
            await store.addComment({ threadId: thread.id, comment: { body } });
        }

        await store.deleteThread({ threadId: thread.id });

        expect(del).toHaveBeenCalledTimes(2);
        expect(sentBody(0).comment_ids).toHaveLength(200);
        expect(sentBody(1).comment_ids).toHaveLength(1);
    });

    it("uses the current access token", async () => {
        const store = makeStore();
        const view = mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, replyId } = await threadWithReply(store);
        view.rerender({ accessToken: "token-2" });

        await store.deleteComment({ threadId, commentId: replyId });

        expect(del.mock.calls[0][1]).toMatchObject({
            headers: { Authorization: "Bearer token-2" },
        });
    });

    it("keeps the delete when the request fails", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, replyId } = await threadWithReply(store);
        del.mockRejectedValue(new Error("offline"));

        await expect(
            store.deleteComment({ threadId, commentId: replyId })
        ).resolves.toBeUndefined();

        expect(del).toHaveBeenCalledTimes(1);
        expect(store.getThread(threadId).comments).toHaveLength(1);
    });

    it("does not wait for the answer", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId } = await threadWithReply(store);
        del.mockReturnValue(new Promise(() => {}));

        await expect(store.deleteThread({ threadId })).resolves.toBeUndefined();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("sends nothing when the delete itself is refused", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId } = await threadWithReply(store);

        await expect(store.deleteComment({ threadId, commentId: "nope" })).rejects.toThrow();

        expect(del).not.toHaveBeenCalled();
    });

    it("sends nothing without a host or a token", async () => {
        for (const [host, token] of [
            [null, "token-1"],
            [{ surfaceType: 5 } as CommentHostContext, "token-1"],
            [{ surfaceType: 5, taskId: 42 } as CommentHostContext, null],
        ] as const) {
            const store = makeStore();
            mount(store, host, token);
            const { threadId } = await threadWithReply(store);
            await store.deleteThread({ threadId });
        }

        expect(del).not.toHaveBeenCalled();
    });

    it("puts the store's own methods back on unmount", () => {
        const store = makeStore();
        const { deleteComment, deleteThread } = store;
        const view = mount(store, { surfaceType: 5, taskId: 42 });
        expect(store.deleteComment).not.toBe(deleteComment);

        view.unmount();

        expect(store.deleteComment).toBe(deleteComment);
        expect(store.deleteThread).toBe(deleteThread);
    });
});
