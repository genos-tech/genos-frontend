/**
 * The requests for an edited comment's first line go one at a time and in order, and a failed one
 * is sent once more when the API answers again (MIP-3685).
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

const body = (text: string) => [
    { type: "paragraph", content: [{ type: "text", text, styles: {} }], children: [] },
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

/** The answer arrives, and the moment the retry waits after it passes. */
const comeBack = async () => {
    await apiAnswers();
    await vi.advanceTimersByTimeAsync(5_000);
};

const settle = () => vi.advanceTimersByTimeAsync(0);

let patch: ReturnType<typeof vi.spyOn>;
/** The answers of the requests held open, in the order they were sent. */
let held: { answer: () => void; fail: (status?: number) => void }[];

const holdRequests = () =>
    patch.mockImplementation(
        () =>
            new Promise((resolve, reject) => {
                held.push({
                    answer: () => resolve({ status: 204 }),
                    fail: (status) => reject(failure(status)),
                });
            })
    );

const sentLines = () =>
    patch.mock.calls.map((call: unknown[]) => (call[1] as { first_line: string }).first_line);

const setUp = async () => {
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
        { initialProps: { accessToken: "token-1" as string | null, teamId: "team-1" } }
    );
    const thread = await store.createThread({ initialComment: { body: body("first") } });
    const other = await store.createThread({ initialComment: { body: body("other") } });
    const edit = async (text: string, on = thread) => {
        await store.updateComment({
            threadId: on.id,
            commentId: on.comments[0].id,
            comment: { body: body(text) },
        });
        await settle();
    };
    return { view, edit, other };
};

beforeEach(() => {
    vi.useFakeTimers();
    held = [];
    patch = vi.spyOn(axios, "patch").mockResolvedValue({ status: 204 });
});

afterEach(async () => {
    // Nothing waits past its test.
    patch.mockResolvedValue({ status: 204 });
    held.forEach((request) => request.answer());
    await comeBack();
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("two edits of one comment", () => {
    it("sends the second after the first is answered", async () => {
        holdRequests();
        const { edit } = await setUp();

        await edit("second");
        await edit("third");
        expect(sentLines()).toEqual(["second"]);

        held[0].answer();
        await settle();

        expect(sentLines()).toEqual(["second", "third"]);
    });

    it("skips a line that was replaced while it waited", async () => {
        holdRequests();
        const { edit } = await setUp();

        await edit("second");
        await edit("third");
        await edit("fourth");
        held[0].answer();
        await settle();

        expect(sentLines()).toEqual(["second", "fourth"]);
    });

    it("sends the second when the first fails", async () => {
        holdRequests();
        const { edit } = await setUp();

        await edit("second");
        await edit("third");
        held[0].fail(500);
        await settle();

        expect(sentLines()).toEqual(["second", "third"]);
    });

    it("does not hold back another comment", async () => {
        holdRequests();
        const { edit, other } = await setUp();

        await edit("second");
        await edit("changed", other);

        expect(sentLines()).toEqual(["second", "changed"]);
    });
});

describe("a failed request for an edited comment's line", () => {
    it.each([undefined, 401, 408, 429, 500, 503])(
        "is sent once more when the API answers again (status %s)",
        async (status) => {
            patch.mockRejectedValueOnce(failure(status));
            const { edit } = await setUp();
            await edit("second");
            await vi.advanceTimersByTimeAsync(600_000);
            expect(patch).toHaveBeenCalledTimes(1);

            await comeBack();

            expect(patch).toHaveBeenCalledTimes(2);
            expect(patch.mock.calls[1]).toEqual(patch.mock.calls[0]);
        }
    );

    it("is sent once more only", async () => {
        patch.mockRejectedValue(failure());
        const { edit } = await setUp();
        await edit("second");

        await comeBack();
        await comeBack();

        expect(patch).toHaveBeenCalledTimes(2);
    });

    it.each([400, 403, 404])("is left alone when the answer is %s", async (status) => {
        patch.mockRejectedValueOnce(failure(status));
        const { edit } = await setUp();
        await edit("second");

        await comeBack();

        expect(patch).toHaveBeenCalledTimes(1);
    });

    it("is not sent again once a newer line was asked for", async () => {
        patch.mockRejectedValueOnce(failure(500));
        const { edit } = await setUp();
        await edit("second");
        await edit("third");

        await comeBack();

        expect(sentLines()).toEqual(["second", "third"]);
    });

    it("goes with the token of the moment and the team of the edit", async () => {
        patch.mockRejectedValueOnce(failure(401));
        const { view, edit } = await setUp();
        await edit("second");
        view.rerender({ accessToken: "token-2", teamId: "team-2" });

        await comeBack();

        expect(patch.mock.calls[1][1]).toMatchObject({ team_id: "team-1" });
        expect(patch.mock.calls[1][2]).toMatchObject({
            headers: { Authorization: "Bearer token-2" },
        });
    });

    it("is dropped at sign-out", async () => {
        patch.mockRejectedValueOnce(failure());
        const { view, edit } = await setUp();
        await edit("second");
        view.unmount();
        forgetPersonsRows();

        window.dispatchEvent(new Event("online"));
        await comeBack();

        expect(patch).toHaveBeenCalledTimes(1);
    });
});
