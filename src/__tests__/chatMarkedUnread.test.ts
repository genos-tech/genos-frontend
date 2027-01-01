/**
 * A person's own "unread" mark on a chat: the store marks it, shows it as unread, and takes the
 * mark off when the chat is opened.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { channelToLegacyChat } from "../features/chat/adapters/v3ToLegacy";
import { channelService } from "../services/channel/channelService";
import type { Channel } from "../types/channel";

const post = vi.fn();
const del = vi.fn();

vi.mock("axios", () => ({
    default: {
        create: () => ({ get: vi.fn(), post, patch: vi.fn(), delete: del }),
        isAxiosError: (e: unknown) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
    },
}));

vi.mock("../db", () => ({
    initDB: vi.fn(async () => {
        throw new Error("no idb in this test");
    }),
    STORES: new Proxy({}, { get: (_t, k) => String(k) }),
}));

let next = 0;
const newId = () => `33333333-3333-4333-8333-${String(++next).padStart(12, "0")}`;

const channel = (id: string, markedUnread = false) =>
    ({
        id,
        kind: 2,
        title: "g",
        profileImageUrl: "",
        projectId: null,
        ownerId: null,
        isPrivate: true,
        legacyChatId: null,
        latestMessage: {
            id: "m1",
            channelId: id,
            seq: 4,
            body: [],
            bodyText: "hi",
            sender: { userId: "u-me" },
            tsSent: "2026-01-01T00:00:00Z",
            attachments: [],
            reactions: [],
            mentions: [],
        },
        unreadCount: 0,
        markedUnread,
        tsCreated: "2026-01-01T00:00:00Z",
        tsUpdated: "2026-01-01T00:00:00Z",
    }) as unknown as Channel;

const held = (id: string) => channelService.getSnapshot().channels.get(id);

const unreadInList = (id: string) => {
    const chat = channelToLegacyChat({
        channel: held(id)!,
        isPinned: false,
        currentUserId: "u-me",
    });
    return Number(chat.lastReadMessageId) < chat.latestMessage.messageId;
};

beforeEach(() => {
    post.mockReset().mockResolvedValue({ status: 204 });
    del.mockReset().mockResolvedValue({ status: 204 });
    channelService.setAccessToken("tok");
    channelService.setCurrentUserId("u-me");
});

describe("marking a chat unread", () => {
    it("asks the server, then shows the chat as unread even with my message last", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id));
        expect(unreadInList(id)).toBe(false);

        await channelService.markUnread(id);

        expect(post).toHaveBeenCalledWith(`/api/v3/channels/${id}/unread/`);
        expect(held(id)?.markedUnread).toBe(true);
        expect(unreadInList(id)).toBe(true);
    });

    it("changes nothing and throws when the server cannot be reached", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id));
        post.mockRejectedValue(new Error("Network Error"));

        await expect(channelService.markUnread(id)).rejects.toBeTruthy();

        expect(unreadInList(id)).toBe(false);
    });
});

describe("taking the mark off", () => {
    it("clears a marked chat on the server and here", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id, true));

        await channelService.clearUnread(id);

        expect(del).toHaveBeenCalledWith(`/api/v3/channels/${id}/unread/`);
        expect(unreadInList(id)).toBe(false);
    });

    it("asks nothing for a chat that is not marked", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id));
        await channelService.clearUnread(id);
        expect(del).not.toHaveBeenCalled();
    });

    it("keeps the mark when the server cannot be reached", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id, true));
        del.mockRejectedValue(new Error("Network Error"));

        await expect(channelService.clearUnread(id)).resolves.toBeUndefined();

        expect(unreadInList(id)).toBe(true);
    });
});

describe("opening a chat", () => {
    it("clears the mark of a listed chat once, not one made while it stays open", async () => {
        const id = newId();
        channelService.handleChannelCreated(channel(id, true));

        const stop = channelService.clearUnreadOnOpen(id);
        await vi.waitFor(() => expect(held(id)?.markedUnread).toBe(false));
        await channelService.markUnread(id);
        channelService.ingestChannels([channel(id, true)]);
        stop();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("waits for the chat's row when the list is not in yet", async () => {
        const id = newId();
        const stop = channelService.clearUnreadOnOpen(id);
        expect(del).not.toHaveBeenCalled();

        channelService.ingestChannels([channel(id, true)]);
        await vi.waitFor(() => expect(held(id)?.markedUnread).toBe(false));
        channelService.ingestChannels([channel(id, true)]);
        stop();

        expect(del).toHaveBeenCalledTimes(1);
    });

    it("stops waiting when the chat is left first", () => {
        const id = newId();
        channelService.clearUnreadOnOpen(id)();
        channelService.ingestChannels([channel(id, true)]);
        expect(del).not.toHaveBeenCalled();
    });
});
