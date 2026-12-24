/**
 * Editing a note or task-body comment sends its new first line to the API (MIP-3659), so the
 * activity feed and the unread list show it. Driven through the real `YjsThreadStore`.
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

const body = (...lines: string[]) =>
    lines.map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text, styles: {} }],
        children: [],
    }));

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

const threadOf = async (store: YjsThreadStore, ...lines: string[]) => {
    const thread = await store.createThread({ initialComment: { body: body(...lines) } });
    return { threadId: thread.id, commentId: thread.comments[0].id };
};

const storedText = (store: YjsThreadStore, threadId: string) =>
    JSON.stringify(store.getThread(threadId).comments[0].body);

let patch: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    patch = vi.spyOn(axios, "patch").mockResolvedValue({ status: 204 });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("editing a comment on a note or a task body", () => {
    it("sends the new first line of a task-body comment, after it is saved", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, commentId } = await threadOf(store, "old words");
        let saved = "";
        patch.mockImplementation(async () => {
            saved = storedText(store, threadId);
            return { status: 204 };
        });

        await store.updateComment({ threadId, commentId, comment: { body: body("new words") } });

        expect(saved).toContain("new words");
        expect(patch).toHaveBeenCalledTimes(1);
        expect(patch).toHaveBeenCalledWith(
            URL(),
            {
                surface_type: 5,
                team_id: "team-1",
                meta: { taskId: 42 },
                comment_id: commentId,
                first_line: "new words",
            },
            {
                headers: { Authorization: "Bearer token-1" },
                withCredentials: true,
                timeout: 30_000,
            }
        );
    });

    it.each([6, 7, 8] as const)("names the note on surface %i", async (surfaceType) => {
        const store = makeStore();
        mount(store, { surfaceType, noteId: 7, taskId: 42 });
        const { threadId, commentId } = await threadOf(store, "old words");

        await store.updateComment({ threadId, commentId, comment: { body: body("new") } });

        expect(patch.mock.calls[0][1]).toEqual({
            surface_type: surfaceType,
            team_id: "team-1",
            meta: { noteId: 7 },
            comment_id: commentId,
            first_line: "new",
        });
    });

    it("sends nothing when the first line is the same", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 6, noteId: 7 });
        const { threadId, commentId } = await threadOf(store, "title", "old detail");

        await store.updateComment({
            threadId,
            commentId,
            comment: { body: body("title", "new detail") },
        });

        expect(patch).not.toHaveBeenCalled();
    });

    it("sends an empty line when no text is left", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 6, noteId: 7 });
        const { threadId, commentId } = await threadOf(store, "old words");

        await store.updateComment({ threadId, commentId, comment: { body: body("") } });

        expect(patch.mock.calls[0][1]).toMatchObject({ first_line: "" });
    });

    it("uses the current access token", async () => {
        const store = makeStore();
        const view = mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, commentId } = await threadOf(store, "old words");
        view.rerender({ accessToken: "token-2" });

        await store.updateComment({ threadId, commentId, comment: { body: body("new") } });

        expect(patch.mock.calls[0][2]).toMatchObject({
            headers: { Authorization: "Bearer token-2" },
        });
    });

    it("keeps the edit when the request fails", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, commentId } = await threadOf(store, "old words");
        patch.mockRejectedValue(new Error("offline"));

        await expect(
            store.updateComment({ threadId, commentId, comment: { body: body("new") } })
        ).resolves.toBeUndefined();

        expect(patch).toHaveBeenCalledTimes(1);
        expect(storedText(store, threadId)).toContain("new");
    });

    it("does not wait for the answer", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId, commentId } = await threadOf(store, "old words");
        patch.mockReturnValue(new Promise(() => {}));

        await expect(
            store.updateComment({ threadId, commentId, comment: { body: body("new") } })
        ).resolves.toBeUndefined();

        expect(patch).toHaveBeenCalledTimes(1);
    });

    it("sends nothing when the edit itself is refused", async () => {
        const store = makeStore();
        mount(store, { surfaceType: 5, taskId: 42 });
        const { threadId } = await threadOf(store, "old words");

        await expect(
            store.updateComment({ threadId, commentId: "nope", comment: { body: body("x") } })
        ).rejects.toThrow();

        expect(patch).not.toHaveBeenCalled();
    });

    it("sends nothing without a host or a token", async () => {
        for (const [host, token] of [
            [null, "token-1"],
            [{ surfaceType: 5 } as CommentHostContext, "token-1"],
            [{ surfaceType: 5, taskId: 42 } as CommentHostContext, null],
        ] as const) {
            const store = makeStore();
            mount(store, host, token);
            const { threadId, commentId } = await threadOf(store, "old words");
            await store.updateComment({ threadId, commentId, comment: { body: body("new") } });
        }

        expect(patch).not.toHaveBeenCalled();
    });
});
