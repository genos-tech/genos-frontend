/**
 * A send of a box that holds a connected app's draft names the draft in the message's metadata
 * (MIP-3520): the server compares the text and decides the AI mark. Any other send names none.
 */
import { BlockNoteEditor } from "@blocknote/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    appDraftKey,
    forgetAppDrafts,
    sendWithAppDraft,
} from "../features/chat/appDrafts/appDraftStore";
import { AppDraftStrip } from "../features/chat/appDrafts/AppDraftStrip";
import { sendChatMessage } from "../features/chat/services/sendChatMessage";

const server = vi.hoisted(() => ({ list: vi.fn(), discard: vi.fn(), send: vi.fn() }));

vi.mock("../services/runtimeConfig/runtimeConfigService", () => ({
    runtimeConfigService: {
        subscribe: () => () => {},
        getSnapshot: () => ({ config: { chat_drafts: true }, isLoaded: true }),
    },
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        listChatDrafts: server.list,
        discardChatDraft: server.discard,
        send: server.send,
    },
}));

const CHAT = "0b0c6f0e-6f57-4d55-8a0e-2f7a3b1c9d11";
const key = appDraftKey(CHAT);

const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));

const useTheDraft = async () => {
    render(<AppDraftStrip channelId={CHAT} editor={BlockNoteEditor.create()} hasText={false} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Use" }));
    await flush();
};

/** The chat box's send, as `bnChatEditor` makes it. */
const sendFromTheBox = () =>
    act(async () => {
        await sendWithAppDraft(key, (draftId) =>
            sendChatMessage({
                chat: { chatId: CHAT },
                content: [{ type: "paragraph", content: [] }],
                myself: {},
                draftId,
            } as unknown as Parameters<typeof sendChatMessage>[0])
        );
    });

beforeEach(() => {
    server.list.mockReset().mockResolvedValue([
        {
            id: "d1",
            channel_id: CHAT,
            thread_root_id: null,
            body: [{ type: "paragraph", content: [{ type: "text", text: "Yes.", styles: {} }] }],
            app: "claude",
            updated_at: "2026-12-24T05:02:00+00:00",
        },
    ]);
    server.discard.mockReset().mockResolvedValue(undefined);
    server.send.mockReset().mockResolvedValue({});
});

afterEach(() => {
    cleanup();
    forgetAppDrafts();
    localStorage.clear();
});

describe("sending from a box that holds a draft", () => {
    it("names the draft in the message's metadata", async () => {
        await useTheDraft();
        await sendFromTheBox();
        expect(server.send.mock.calls[0][2].metadata).toEqual({ draftId: "d1" });
        expect(server.discard).toHaveBeenCalledWith("d1");
    });

    it("sends no metadata when the box was never filled from the draft", async () => {
        render(
            <AppDraftStrip channelId={CHAT} editor={BlockNoteEditor.create()} hasText={false} />
        );
        await flush();
        await sendFromTheBox();
        expect(server.send.mock.calls[0][2]).not.toHaveProperty("metadata");
    });
});
