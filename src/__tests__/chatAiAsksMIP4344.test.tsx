/**
 * "Ask your AI app" in chat (MIP-4344): under the person's own asking message, where the ask stands
 * and what came of it. One read per chat, none for a message without the mention.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AI_APP_MENTION_ID } from "../components/editors/aiAppId";
import { ChatAiAskLine } from "../features/chat/components/bubbles/ChatAiAskLine";
import { chatAiAsksSupported } from "../features/chat/services/chatAiAsks";

const api = { get: vi.fn(), post: vi.fn() };
vi.mock("../services/api", () => ({ authApi: () => api }));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "token-1" }));

const chip = { type: "mention", props: { userId: AI_APP_MENTION_ID, userName: "AI app" } };
const asking = [{ type: "paragraph", content: [chip], children: [] }];
const plain = [{ type: "paragraph", content: [], children: [] }];

const row = (over: object = {}) => ({
    ask_id: 7,
    message_id: "m-1",
    state: "waiting",
    seen_at: null,
    seen_app: null,
    done_at: null,
    done_app: null,
    result: null,
    ...over,
});
const answers = (...asks: object[]) =>
    api.get.mockResolvedValue({ data: { supported: true, asks } });

const line = (messageId: string, content: unknown = asking) => (
    <ChatAiAskLine channelId="c-1" content={content} messageId={messageId} version="1" />
);

beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset().mockResolvedValue({ data: { ok: true } });
});

afterEach(cleanup);

describe("the line under an asking message", () => {
    it("reads once for the messages of a chat and shows where each ask stands", async () => {
        answers(
            row(),
            row({
                ask_id: 8,
                message_id: "m-2",
                state: "done",
                done_app: "claude",
                done_at: "2027-01-02T09:00:00Z",
                result: "Fixed the export.",
            })
        );
        render(
            <>
                {line("m-1")}
                {line("m-2")}
            </>
        );

        expect(await screen.findByText("Fixed the export.")).toBeTruthy();
        expect(screen.getAllByTestId("task-ai-ask")).toHaveLength(2);
        expect(api.get).toHaveBeenCalledTimes(1);
    });

    it("cancels, then reads again", async () => {
        answers(row());
        render(line("m-1"));
        const cancel = await screen.findByRole("button", { name: "Cancel" });
        answers();
        fireEvent.click(cancel);

        await waitFor(() => expect(screen.queryByTestId("chat-ai-ask")).toBeNull());
        expect(api.post.mock.calls[0][1]).toEqual({
            channel_id: "c-1",
            ask_id: 7,
            action: "cancel",
        });
    });

    it("asks nothing for a message without the mention", () => {
        render(line("m-1", plain));
        expect(api.get).not.toHaveBeenCalled();
    });

    it("is not offered by a server without the route", async () => {
        const gone = new AxiosError("no route");
        gone.response = { status: 404 } as AxiosError["response"];
        api.get.mockRejectedValue(gone);
        expect(await chatAiAsksSupported("token-1", "c-1")).toBe(false);
    });
});
