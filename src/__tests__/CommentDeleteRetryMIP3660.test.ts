/**
 * A failed request for deleted comments' activity rows is sent once more when the API answers
 * again (MIP-3660). "Answers again" is the app's own signal: any request of `authApi` being
 * answered, or the browser coming back online.
 */
import { DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { YjsThreadStore } from "@blocknote/core/yjs";
import { cleanup, renderHook } from "@testing-library/react";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import type { CommentHostContext } from "../components/editors/sub/commentMentions";
import { useCommentMentionEmitter } from "../components/editors/sub/useCommentMentionEmitter";
import { authApi } from "../services/api";
import { forgetPersonsRows } from "../utils/forgetPersonsRows";

const body = [
    { type: "paragraph", content: [{ type: "text", text: "words", styles: {} }], children: [] },
];
const host: CommentHostContext = { surfaceType: 6, noteId: 7 };

const failure = (status?: number) =>
    Object.assign(new Error("failed"), {
        isAxiosError: true,
        response: status === undefined ? undefined : { status, data: {} },
    });

/** One request of the app's own client, answered. */
const apiAnswers = () =>
    authApi("token")!.get("anything/", {
        adapter: async (config) => ({
            data: {},
            status: 200,
            statusText: "OK",
            headers: {},
            config,
        }),
    });

let del: ReturnType<typeof vi.spyOn>;

/** Delete a comment through the wrapped store, then let its request settle. */
const deleteOne = async (accessToken: string | null = "token-1") => {
    const store = new YjsThreadStore(
        "me",
        new Y.Doc().getMap("threads"),
        new DefaultThreadStoreAuth("me", "editor")
    );
    const view = renderHook(
        (auth: { accessToken: string | null; teamId: string }) =>
            useCommentMentionEmitter({
                threadStore: store,
                socket: null,
                getHost: () => host,
                ...auth,
            }),
        { initialProps: { accessToken, teamId: "team-1" } }
    );
    const thread = await store.createThread({ initialComment: { body } });
    await store.deleteComment({ threadId: thread.id, commentId: thread.comments[0].id });
    await vi.advanceTimersByTimeAsync(0);
    return { view, commentId: thread.comments[0].id };
};

/** The answer arrives, and the moment the retry waits after it passes. */
const comeBack = async () => {
    await apiAnswers();
    await vi.advanceTimersByTimeAsync(5_000);
};

beforeEach(() => {
    vi.useFakeTimers();
    del = vi.spyOn(axios, "delete").mockResolvedValue({ status: 204 });
});

afterEach(async () => {
    // Nothing waits past its test.
    del.mockResolvedValue({ status: 204 });
    await comeBack();
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("a failed request for a deleted comment's activity rows", () => {
    it.each([undefined, 401, 408, 429, 500, 503])(
        "is sent once more when the API answers again (status %s)",
        async (status) => {
            del.mockRejectedValueOnce(failure(status));
            const { commentId } = await deleteOne();
            await vi.advanceTimersByTimeAsync(600_000);
            expect(del).toHaveBeenCalledTimes(1);

            await comeBack();

            expect(del).toHaveBeenCalledTimes(2);
            expect(del.mock.calls[1]).toEqual(del.mock.calls[0]);
            expect(del.mock.calls[1][1]).toMatchObject({
                data: { team_id: "team-1", comment_ids: [commentId] },
            });
        }
    );

    it("is sent once more when the browser comes back online", async () => {
        del.mockRejectedValueOnce(failure());
        await deleteOne();

        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(5_000);

        expect(del).toHaveBeenCalledTimes(2);
    });

    it("is sent once more only", async () => {
        del.mockRejectedValue(failure());
        await deleteOne();

        await comeBack();
        await comeBack();
        window.dispatchEvent(new Event("online"));
        await vi.advanceTimersByTimeAsync(5_000);

        expect(del).toHaveBeenCalledTimes(2);
    });

    it.each([400, 403, 404])("is left alone when the answer is %s", async (status) => {
        del.mockRejectedValueOnce(failure(status));
        await deleteOne();

        await comeBack();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("is not sent again after it succeeded", async () => {
        await deleteOne();

        await comeBack();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("goes with the token of the moment and the team of the delete", async () => {
        del.mockRejectedValueOnce(failure(401));
        const { view } = await deleteOne();
        view.rerender({ accessToken: "token-2", teamId: "team-2" });

        await comeBack();

        expect(del.mock.calls[1][1]).toMatchObject({
            headers: { Authorization: "Bearer token-2" },
            data: { team_id: "team-1" },
        });
    });

    it("is dropped at sign-out, though the editor closed with the token it had", async () => {
        del.mockRejectedValueOnce(failure());
        const { view } = await deleteOne();
        view.unmount();
        forgetPersonsRows();

        window.dispatchEvent(new Event("online"));
        await comeBack();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("is dropped when nobody is signed in any more", async () => {
        del.mockRejectedValueOnce(failure());
        const { view } = await deleteOne();
        view.rerender({ accessToken: null, teamId: "team-1" });

        await comeBack();

        expect(del).toHaveBeenCalledTimes(1);
    });
});
