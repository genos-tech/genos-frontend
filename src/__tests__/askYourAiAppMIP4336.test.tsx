/**
 * MIP-4336: "ask your AI app" from a task comment, in the web app. The `@` row is offered only when
 * the server says it takes asks; the line under a comment says where the ask stands and gives its
 * asker the buttons; a server without the part changes nothing.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AI_APP_MENTION_ID } from "../components/editors/aiAppId";
import { aiAppMentionItem } from "../components/editors/aiAppMention";
import { TaskAiAskStrip } from "../features/tasks/components/contents/base/sub/TaskAiAskStrip";
import { loadTaskAiAsks, mapAiAsk, type AiAsk } from "../features/tasks/services/taskAiAsks";

const get = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get, post: vi.fn() }) }));

const ask = (o: Partial<AiAsk> = {}): AiAsk => ({
    askId: 5,
    commentId: 1,
    askerName: "Ken",
    mine: true,
    state: "waiting",
    seenAt: null,
    seenApp: null,
    doneAt: null,
    doneApp: null,
    doneCommentId: null,
    ...o,
});

const show = (a: AiAsk, onAct = vi.fn().mockResolvedValue(undefined), onSeeReply = vi.fn()) => {
    render(
        <CssVarsProvider>
            <TaskAiAskStrip ask={a} failed={false} onAct={onAct} onSeeReply={onSeeReply} />
        </CssVarsProvider>
    );
    return { onAct, onSeeReply };
};

const buttons = () => screen.queryAllByRole("button").map((b) => b.textContent);

describe("the @ row", () => {
    it("inserts a plain mention an older app can draw", () => {
        const insertInlineContent = vi.fn();
        const item = aiAppMentionItem({ insertInlineContent });
        item.onItemClick();
        expect(insertInlineContent).toHaveBeenCalledWith([
            { type: "mention", props: { userId: AI_APP_MENTION_ID, userName: "AI app" } },
            " ",
        ]);
        expect(item.title).toBe("AI app");
    });
});

describe("what the server says", () => {
    // In braces: a function returned from `beforeEach` would run again as the clean-up.
    beforeEach(() => {
        get.mockReset();
    });

    it("a server without the part offers nothing and shows nothing", async () => {
        get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        expect(await loadTaskAiAsks("tok", 1)).toEqual({ supported: false, asks: [] });
    });

    it("offers the row only when told", async () => {
        get.mockResolvedValue({ data: { supported: true, asks: [] } });
        expect((await loadTaskAiAsks("tok", 2))?.supported).toBe(true);
        get.mockResolvedValue({ data: {} });
        expect((await loadTaskAiAsks("tok", 3))?.supported).toBe(false);
    });

    it("drops a row it cannot show", () => {
        expect(mapAiAsk({ ask_id: 1, comment_id: 1, state: "sleeping" })).toBeNull();
        expect(mapAiAsk({ ask_id: 1, state: "waiting" })).toBeNull();
    });
});

describe("the line under the comment", () => {
    it("waiting: says so and offers Cancel", async () => {
        const { onAct } = show(ask());
        expect(screen.getByText("Waiting for your AI app")).toBeTruthy();
        expect(buttons()).toEqual(["Cancel"]);
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() => expect(onAct).toHaveBeenCalledWith(expect.anything(), "cancel"));
    });

    it("seen: names the app, and can be marked done", () => {
        show(ask({ state: "seen", seenApp: "claude", seenAt: "2027-01-02T05:35:00Z" }));
        expect(screen.getByText(/^Seen by Claude /)).toBeTruthy();
        expect(buttons()).toEqual(["Mark done", "Cancel"]);
    });

    it("done: See reply shows the reply, Ask again asks again", async () => {
        const { onAct, onSeeReply } = show(
            ask({
                state: "done",
                doneApp: "other",
                doneAt: "2027-01-02T06:02:00Z",
                doneCommentId: 4,
            })
        );
        expect(screen.getByText(/^Done by your AI app /)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "See reply" }));
        expect(onSeeReply).toHaveBeenCalledWith(4);
        fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
        await waitFor(() => expect(onAct).toHaveBeenCalledWith(expect.anything(), "again"));
    });

    it("done by the person: no app is named and there is no reply", () => {
        show(ask({ state: "done", doneAt: "2027-01-02T06:02:00Z" }));
        expect(screen.getByText(/^Done /)).toBeTruthy();
        expect(buttons()).toEqual(["Ask again"]);
    });

    it("a teammate reads it and can change nothing", () => {
        show(ask({ mine: false, state: "done", askerName: "Ken" }));
        expect(screen.getByText("Asked Ken’s AI app · Done")).toBeTruthy();
        expect(buttons()).toEqual([]);
    });

    it("closed with its task: no buttons", () => {
        show(ask({ state: "closed" }));
        expect(screen.getByText("Closed with the task")).toBeTruthy();
        expect(buttons()).toEqual([]);
    });
});
