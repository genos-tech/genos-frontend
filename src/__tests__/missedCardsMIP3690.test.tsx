/**
 * What the Mac app did not hear while the computer slept or was offline (MIP-3690): a card for each
 * chat or page that the server still calls unread, or one for all of them when they are many.
 */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMissedCards } from "../hooks/common/useMissedCards";
import { channelService } from "../services/channel/channelService";
import {
    heardUntil,
    noteHeard,
    resetHeardForTests,
    setLive,
} from "../services/channel/liveConnection";
import { resetCardReceiptsForTests } from "../services/notifications/cardReceipts";
import { NotificationManager } from "../services/notifications/notificationManager";

const loadActivityHistory = vi.hoisted(() => vi.fn());
vi.mock("../features/chat/components/sidebar/activity/services/loadActivityHistory", () => ({
    loadActivityHistory,
}));

const START = new Date("2026-12-24T10:00:00Z").getTime();
const HOUR = 3_600_000;
const at = (ms: number) => new Date(ms).toISOString();
const bo = { userId: "bo", userName: "Bo", userEmail: "", avatarImgPath: "" };
const myself = { userId: "me", userName: "Me", teamId: "t1" } as never;
const useCM = { allChats: [] } as never;
const useTEM = { teamMemberProfiles: {}, currentTeam: {} } as never;

/** A group chat with something unread, sent after the computer went to sleep. */
const chat = (n: number, over: object = {}, message: object = {}) => ({
    id: `c${n}`,
    kind: 2,
    unreadCount: 2,
    latestMessage: {
        id: `m${n}`,
        seq: n,
        channelId: `c${n}`,
        channelKind: 2,
        sender: bo,
        bodyText: `text ${n}`,
        body: [],
        mentions: [],
        isThreadReply: false,
        tsSent: at(START + n * 1000),
        ...message,
    },
    ...over,
});
/** A mention in a task body, unread. */
const mention = (n: number, over: object = {}) => ({
    activityId: `a${n}`,
    activityType: 3,
    chatType: 5,
    chatId: 1,
    taskId: n,
    projectId: 1,
    displayId: `GEN-${n}`,
    senderId: "bo",
    senderName: "Bo",
    mentionedUserIds: ["me"],
    isRead: false,
    isThread: false,
    firstLineContent: `task ${n}`,
    messageUniqueKey: `a${n}`,
    tsSent: at(START + n * 1000),
    ...over,
});

const cards: { title: string; body?: string }[] = [];
const titles = () => cards.map((c) => c.title);
const bridge = () => ({
    onCapture: vi.fn(),
    setUnread: vi.fn(),
    showWindow: vi.fn(),
    notify: vi.fn((card: { title: string; body?: string }) => void cards.push(card)),
});
const focus = (inUse: boolean) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(inUse ? "visible" : "hidden");
    vi.spyOn(document, "hasFocus").mockReturnValue(inUse);
};
class FakeNotification {
    static permission = "granted";
}

const server = (channels: object[], activity: object[] = []) => {
    vi.spyOn(channelService, "listChannels").mockResolvedValue(channels as never);
    loadActivityHistory.mockResolvedValue({ activity });
};
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

const start = (manager = new NotificationManager({ currentUserId: "me" })) => {
    const hook = renderHook(
        (accessToken: string) => useMissedCards({ myself, accessToken, manager, useCM, useTEM }),
        { initialProps: "token" }
    );
    return { manager, ...hook };
};
/** Connected, then the computer sleeps for an hour and the app connects again. */
const sleepAndWake = async () => {
    act(() => {
        setLive(true);
        noteHeard();
    });
    vi.setSystemTime(Date.now() + HOUR);
    act(() => setLive(false));
    act(() => setLive(true));
    await settle();
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    cards.length = 0;
    localStorage.clear();
    resetCardReceiptsForTests();
    resetHeardForTests();
    loadActivityHistory.mockReset();
    vi.stubGlobal("Notification", FakeNotification);
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    window.genosDesktop = bridge();
    focus(false);
    setLive(false);
    server([]);
});
afterEach(() => {
    cleanup();
    delete window.genosDesktop;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("after the app could not hear", () => {
    it("raises one card for each unread chat and page, the oldest first", async () => {
        server([chat(2)], [mention(1)]);
        start();
        await sleepAndWake();
        expect(cards.map((c) => [c.title, c.body])).toEqual([
            [expect.stringContaining("Bo mentioned you"), "task 1"],
            [expect.stringContaining("Bo"), "text 2"],
        ]);
        expect(loadActivityHistory).toHaveBeenCalledWith(myself, "token", at(START));
    });

    it("says a chat once, by the mention in it", async () => {
        const inChat = mention(1, { chatType: 2, chatId: "c2", taskId: 0, chatName: "Ops" });
        server([chat(2)], [inChat, mention(3, { chatType: 2, chatId: "c2", taskId: 0 })]);
        start();
        await sleepAndWake();
        expect(cards.map((c) => c.body)).toEqual(["task 3"]);
    });

    it("says a reply in a thread the person is in", async () => {
        const reply = mention(1, {
            activityType: 1,
            chatType: 2,
            chatId: "c1",
            taskId: 0,
            isThread: true,
            threadId: "root",
            mentionedUserIds: [],
        });
        server([], [reply]);
        start();
        await sleepAndWake();
        expect(cards).toEqual([
            expect.objectContaining({
                title: expect.stringContaining("Bo replied"),
                body: "task 1",
            }),
        ]);
    });

    it("raises one card for all of them above five", async () => {
        server(
            [1, 2, 3].map((n) => chat(n)),
            [4, 5, 6].map((n) => mention(n))
        );
        start();
        await sleepAndWake();
        expect(cards).toEqual([
            expect.objectContaining({
                title: "While you were away",
                body: "New in chats and pages: 6",
            }),
        ]);
    });

    it("says nothing of what was read, is older, is one's own, or is no message", async () => {
        server(
            [
                chat(1, { unreadCount: 0 }),
                chat(2, {}, { tsSent: at(START - 1000) }),
                chat(3, {}, { sender: { ...bo, userId: "me" } }),
                chat(4, { archived: true }),
                // Genos wrote it itself, such as a report (MIP-4152).
                chat(10, {}, { sender: null }),
            ],
            [
                // A repeating task made its next one (MIP-4152).
                mention(11, { isQuiet: true }),
                mention(5, { isRead: true }),
                mention(6, { tsSent: at(START - 1000) }),
                mention(7, { activityType: 2 }),
                mention(8, { isDeleted: true }),
                mention(9, { activityType: 1, isTaskClosed: true, mentionedUserIds: [] }),
            ]
        );
        start();
        await sleepAndWake();
        expect(cards).toEqual([]);
    });

    it("says the message of a person that has a report under it (MIP-4152)", async () => {
        const report = { id: "m9", sender: null, bodyText: "Your day" };
        server([chat(9, {}, report), chat(8, {}, { metadata: { quiet: true } })]);
        const { latestMessage: said } = chat(1, {}, { id: "m1", bodyText: "Can you look?" });
        const deleted = {
            id: "m2",
            bodyText: "Gone",
            tsSent: said.tsSent,
            deletedAt: said.tsSent,
        };
        const delta = vi.spyOn(channelService, "fetchMessagesDelta").mockImplementation(
            async (id) =>
                ({
                    data: {
                        messages:
                            id === "c9"
                                ? [{ ...said, ...deleted }, said, { ...said, ...report }]
                                : [],
                    },
                }) as never
        );
        start();
        await sleepAndWake();
        expect(cards.map((c) => c.body)).toEqual(["Can you look?"]);
        expect(delta).toHaveBeenCalledWith("c9", at(START));
    });

    it("says nothing of a reaction, also with its switch on: a message is worth more", async () => {
        server([], [mention(3, { activityType: 2, latestReaction: { emoji: "🎉", sender: bo } })]);
        const manager = new NotificationManager({ currentUserId: "me" });
        manager.setGroupEnabled("reactions", true);
        start(manager);
        await sleepAndWake();
        expect(cards).toEqual([]);
    });

    it("leaves out a muted chat and a kind that is switched off", async () => {
        server([chat(1), chat(2)], [mention(3)]);
        const manager = new NotificationManager({ currentUserId: "me" });
        manager.mute(2, "c1");
        manager.setGroupEnabled("mentions", false);
        start(manager);
        await sleepAndWake();
        expect(cards.map((c) => c.body)).toEqual(["text 2"]);
    });

    it("does not say again what it heard before the connection dropped", async () => {
        server([chat(1), chat(2)]);
        const { manager } = start();
        act(() => {
            setLive(true);
            noteHeard();
        });
        manager.notify({
            id: "chat:2:c1:1",
            messageId: "m1",
            category: "chats",
            title: "live",
            body: "text 1",
        });
        await sleepAndWake();
        expect(cards.map((c) => c.body)).toEqual(["text 1", "text 2"]);
        // Nor what it has said now, when the connection drops once more.
        cards.length = 0;
        act(() => setLive(false));
        act(() => setLive(true));
        await settle();
        expect(cards).toEqual([]);
    });

    it("says nothing while the person is in the app", async () => {
        server([chat(1)]);
        focus(true);
        const { manager } = start();
        const toasts = vi.fn();
        manager.subscribeToasts(toasts);
        await sleepAndWake();
        expect([cards, toasts.mock.calls]).toEqual([[], []]);
    });

    it("leaves it to the linked browser, which gets what it missed as pushes", async () => {
        server([chat(1)]);
        const { manager } = start();
        manager.setOtherHalf(async () => false);
        await sleepAndWake();
        expect(cards).toEqual([]);
    });

    it("asks again with the renewed token when the server could not be asked", async () => {
        server([chat(1)]);
        loadActivityHistory.mockResolvedValueOnce(undefined);
        const { rerender } = start();
        await sleepAndWake();
        expect(cards).toEqual([]);
        rerender("renewed");
        await settle();
        expect(titles()).toHaveLength(1);
        rerender("renewed-again");
        await settle();
        expect(loadActivityHistory).toHaveBeenCalledTimes(2);
    });

    it("asks again when the token was renewed while the first question was still open", async () => {
        server([chat(1)]);
        let fail = () => {};
        loadActivityHistory.mockImplementationOnce(
            () => new Promise((resolve) => (fail = () => resolve(undefined)))
        );
        const { rerender } = start();
        await sleepAndWake();
        rerender("renewed");
        act(() => fail());
        await settle();
        expect(loadActivityHistory).toHaveBeenLastCalledWith(myself, "renewed", at(START));
        expect(titles()).toHaveLength(1);
    });

    it("asks nothing at the first connection, nor in a browser", async () => {
        start();
        act(() => setLive(true));
        await settle();
        cleanup();
        delete window.genosDesktop;
        start();
        await sleepAndWake();
        expect(loadActivityHistory).not.toHaveBeenCalled();
    });
});

describe("since when the app may not have heard", () => {
    it("is the last word before a silence, also when one late word follows it", () => {
        noteHeard();
        vi.setSystemTime(START + 25_000);
        noteHeard();
        expect(heardUntil()).toBe(START + 25_000);
        // Woken after an hour: what the server sent before it gave up arrives only now.
        vi.setSystemTime(START + HOUR);
        noteHeard();
        expect(heardUntil()).toBe(START + 25_000);
        vi.setSystemTime(START + HOUR + 25_000);
        noteHeard();
        expect(heardUntil()).toBe(START + 25_000);
        // Pinged as usual ever since: that silence is over.
        vi.setSystemTime(START + HOUR + 75_000);
        noteHeard();
        expect(heardUntil()).toBe(START + HOUR + 75_000);
    });
});
