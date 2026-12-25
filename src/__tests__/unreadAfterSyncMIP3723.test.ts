/**
 * The chat list comes with the server's unread counts. A message that list already counted
 * (history sync, reconnect replay) adds nothing to them; a newer one does (MIP-3723).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ChannelService } from "../services/channel/channelService";
import { ChannelKind, type Channel, type Message } from "../types/channel";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));

const _origWarn = console.warn;
console.warn = vi.fn();
afterAll(() => {
    console.warn = _origWarn;
});

const message = (seq: number): Message => ({
    id: `m-${seq}`,
    channelId: "ch-1",
    channelKind: ChannelKind.DM,
    sender: {
        userId: "user-b",
        userName: "B",
        userEmail: "b@x",
        avatarImgPath: null,
        isSystemUser: false,
    },
    seq,
    body: [],
    bodyText: "hi",
    parentId: null,
    threadRootId: null,
    isThreadReply: false,
    replyCount: 0,
    reactions: [],
    mentions: [],
    attachments: [],
    metadata: {},
    taskId: null,
    displayId: null,
    taskStatus: null,
    editedAt: null,
    deletedAt: null,
    tsSent: `2026-01-01T00:00:0${seq}Z`,
    tsUpdated: `2026-01-01T00:00:0${seq}Z`,
});

const listed = (latest: number, unreadCount: number): Channel => ({
    id: "ch-1",
    kind: ChannelKind.DM,
    title: "B",
    profileImageUrl: "",
    projectId: null,
    legacyChatId: null,
    ownerId: null,
    isPrivate: true,
    latestMessage: message(latest),
    unreadCount,
    tsCreated: "2026-01-01T00:00:00Z",
    tsUpdated: "2026-01-01T00:00:00Z",
});

describe("unread count and synced history", () => {
    let svc: ChannelService;
    const unread = () => svc.getSnapshot().channels.get("ch-1")?.unreadCount;
    beforeEach(() => {
        svc = new ChannelService();
        svc.setCurrentUserId("user-me");
    });

    it("keeps a chat read elsewhere as read when its history arrives", () => {
        svc.ingestChannels([listed(3, 0)]);
        svc.ingestMessages([message(1), message(2), message(3)]);
        expect(unread()).toBe(0);
    });

    it("does not count the listed unread ones twice", () => {
        svc.ingestChannels([listed(3, 2)]);
        svc.ingestMessages([message(2), message(3)]);
        expect(unread()).toBe(2);
    });

    it("counts a newer message once, however often it arrives", () => {
        svc.ingestChannels([listed(3, 0)]);
        svc.handleMessageCreated(message(4));
        svc.handleMessageCreated(message(4));
        svc.ingestMessages([message(4)]);
        expect(unread()).toBe(1);
    });
});
