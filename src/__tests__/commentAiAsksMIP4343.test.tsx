/**
 * "Ask your AI app" in a comment on a note or on a task's description (MIP-4343). The comments live
 * in the shared document, so what is sent to the API is decided here: only a comment THIS person
 * just saved, and only one that mentions "AI app". Driven through the real `YjsThreadStore`.
 */
import { DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { YjsThreadStore } from "@blocknote/core/yjs";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import { AI_APP_MENTION_ID } from "../components/editors/aiAppId";
import {
    extractCommentMentions,
    type CommentHostContext,
} from "../components/editors/sub/commentMentions";
import { useCommentMentionEmitter } from "../components/editors/sub/useCommentMentionEmitter";
import { useCommentAiAsks } from "../features/tasks/hooks/useCommentAiAsks";
import { holdsAiMention } from "../features/tasks/services/commentAiAsks";

const api = { get: vi.fn(), post: vi.fn() };
vi.mock("../services/api", () => ({ authApi: () => api }));

const chip = { type: "mention", props: { userId: AI_APP_MENTION_ID, userName: "AI app" } };
const paragraph = (...content: unknown[]) => [{ type: "paragraph", content, children: [] }];
const words = (text: string) => ({ type: "text", text, styles: {} });
const asking = paragraph(chip, words(" check this"));
const plain = paragraph(words("just a note"));

const makeStore = () =>
    new YjsThreadStore(
        "me",
        new Y.Doc().getMap("threads"),
        new DefaultThreadStoreAuth("me", "editor")
    );

const mount = (store: YjsThreadStore, host: CommentHostContext) =>
    renderHook(() =>
        useCommentMentionEmitter({
            threadStore: store,
            socket: null,
            getHost: () => host,
            accessToken: "token-1",
            teamId: "team-1",
        })
    );

const sent = () => api.post.mock.calls.map((call) => call[1]);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset().mockResolvedValue({ data: { ok: true } });
    vi.spyOn(axios, "delete").mockResolvedValue({ status: 204 });
    vi.spyOn(axios, "patch").mockResolvedValue({ status: 200 });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("what is sent", () => {
    it("sends a new comment that mentions AI app, with where it is", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 7, noteId: 5, taskId: 2 });
        const thread = await store.createThread({ initialComment: { body: asking } });
        const reply = await store.addComment({ threadId: thread.id, comment: { body: asking } });
        await settle();

        expect(sent()).toEqual([
            {
                surface: "note",
                note_type: 2,
                note_id: 5,
                thread_id: thread.id,
                comment_id: thread.comments[0].id,
                body: asking,
            },
            expect.objectContaining({ comment_id: reply.id, body: asking }),
        ]);
    });

    it("sends nothing for a comment without the mention", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const thread = await store.createThread({ initialComment: { body: plain } });
        await store.updateComment({
            threadId: thread.id,
            commentId: thread.comments[0].id,
            comment: { body: paragraph(words("@AI app typed as plain text")) },
        });
        await store.deleteThread({ threadId: thread.id });
        await settle();

        expect(api.post).not.toHaveBeenCalled();
    });

    it("sends an edit with what the comment said before, and a deletion", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const thread = await store.createThread({ initialComment: { body: asking } });
        const commentId = thread.comments[0].id;
        await store.updateComment({ threadId: thread.id, commentId, comment: { body: plain } });
        await store.updateComment({ threadId: thread.id, commentId, comment: { body: asking } });
        await store.deleteComment({ threadId: thread.id, commentId });
        await settle();

        expect(sent().slice(1)).toEqual([
            expect.objectContaining({ body: plain, before: asking }),
            expect.objectContaining({ body: asking, before: plain }),
            { surface: "task_body", task_id: 42, deleted: [commentId] },
        ]);
    });

    it("knows the mention from a person's and from typed text", () => {
        expect(holdsAiMention(asking)).toBe(true);
        expect(holdsAiMention(plain)).toBe(false);
        expect(holdsAiMention(paragraph({ type: "mention", props: { userId: "u1" } }))).toBe(
            false
        );
        expect(holdsAiMention(undefined)).toBe(false);
    });

    it("tells no person about the AI app mention", () => {
        expect(extractCommentMentions(asking).userIds).toEqual([]);
    });
});

describe("what is read", () => {
    const target = { kind: "note", noteType: 1, noteId: 3 } as const;
    const row = {
        ask_id: 7,
        comment_ref: "c1",
        thread_id: "t1",
        asker_name: "Ken",
        mine: true,
        state: "waiting",
    };

    it("asks the server only where a comment asks", async () => {
        api.get.mockResolvedValue({ data: { supported: true, asks: [row] } });
        const { result, rerender } = renderHook(
            ({ wanted }) => useCommentAiAsks(target, wanted, ""),
            { initialProps: { wanted: false } }
        );
        await settle();
        expect(api.get).not.toHaveBeenCalled();

        rerender({ wanted: true });
        await waitFor(() => expect(result.current.byComment.get("c1")?.state).toBe("waiting"));
    });

    it("shows nothing against a server without the route", async () => {
        api.get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        const { result } = renderHook(() => useCommentAiAsks(target, true, ""));
        await settle();
        expect(result.current.byComment.size).toBe(0);
    });
});
