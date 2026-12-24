/**
 * One event, one card (MIP-3654).
 *
 * The push shows the card and the page stays quiet, but only once it knows that the push came. A
 * page's card and a service worker's card do not replace each other, even with the same tag, so
 * "both raise it and share a tag" was two cards.
 *
 * Both directions are failures, and both are silent in review: two cards, or none.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    linkMessageToActivity,
    pageCardShown,
    PUSH_WAIT_MS,
    pushCardShown,
    resetCardReceiptsForTests,
} from "../services/notifications/cardReceipts";
import type { NotificationCategory } from "../services/notifications/categories";
import { NotificationManager } from "../services/notifications/notificationManager";
import type { NotificationIntent } from "../services/notifications/types";

const cards: string[] = [];
class FakeNotification {
    static permission = "granted";
    onclick: (() => void) | null = null;
    constructor(title: string) {
        cards.push(title);
    }
    close() {}
}

const page = (visibility: DocumentVisibilityState, focus: boolean) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
    vi.spyOn(document, "hasFocus").mockReturnValue(focus);
};

const setup = () => {
    const manager = new NotificationManager({ currentUserId: "me" });
    manager.setPushActive(true);
    const toasts: string[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent.title));
    return { manager, toasts };
};

const event = (over: Partial<NotificationIntent> = {}): NotificationIntent => ({
    id: "activity:mention_chat:a1",
    pushKey: "a1",
    category: "mention_chat",
    title: "Alice",
    body: "b",
    ...over,
});

beforeEach(() => {
    vi.useFakeTimers();
    cards.length = 0;
    localStorage.clear();
    resetCardReceiptsForTests();
    FakeNotification.permission = "granted";
    vi.stubGlobal("Notification", FakeNotification);
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
    page("hidden", false);
});
afterEach(() => {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const wait = (ms = PUSH_WAIT_MS) => vi.advanceTimersByTimeAsync(ms);

describe("where the message appears", () => {
    it("inside Genos, and nowhere else, while it is the active window", async () => {
        page("visible", true);
        const { manager, toasts } = setup();
        expect(manager.notify(event())).toBe("toast");
        await wait();
        expect([toasts, cards]).toEqual([["Alice"], []]);
    });

    it.each<[string, DocumentVisibilityState]>([
        ["visible beside another program", "visible"],
        ["in a hidden tab", "hidden"],
    ])("on the push's card when Genos is %s", async (_name, visibility) => {
        page(visibility, false);
        const { manager, toasts } = setup();
        expect(manager.notify(event())).toBe("ignored-push-owned");
        pushCardShown("mention_chat:a1");
        await wait();
        expect([toasts, cards]).toEqual([[], []]);
    });

    it("on the push's card when the push was faster than the event", async () => {
        pushCardShown("mention_chat:a1");
        setup().manager.notify(event());
        await wait();
        expect(cards).toEqual([]);
    });

    it("on a card even for the chat that is open, when the window is not in use", async () => {
        page("visible", false);
        const { manager } = setup();
        manager.setActiveSurface({ chatId: "c1", chatType: 1 });
        manager.notify(event({ source: { chatId: "c1", chatType: 1 } }));
        await wait();
        expect(cards).toEqual(["Alice"]);
    });
});

describe("no card is lost", () => {
    it("raises the page's own when no push arrives", async () => {
        setup().manager.notify(event());
        await wait(PUSH_WAIT_MS - 1);
        expect(cards).toEqual([]);
        await wait(1);
        expect(cards).toEqual(["Alice"]);
    });

    it("raises it at once where no push can come", () => {
        const { manager } = setup();
        manager.setPushActive(false);
        expect(manager.notify(event())).toBe("browser");
        expect(cards).toEqual(["Alice"]);
    });

    it("raises it at once while the server still thinks Genos is in use and sends no push", () => {
        const { manager } = setup();
        manager.setServerHoldsPush(() => true);
        expect(manager.notify(event())).toBe("browser");
    });

    it("waits for a reminder's push even then: the server never holds it back", () => {
        const { manager } = setup();
        manager.setServerHoldsPush(() => true);
        expect(manager.notify(event({ id: "todo_reminder:1", category: "todo_reminder" }))).toBe(
            "ignored-push-owned"
        );
    });

    it("waits while it is not known yet whether push works", () => {
        expect(new NotificationManager({ currentUserId: "me" }).notify(event())).toBe(
            "ignored-push-owned"
        );
    });

    it("says it inside Genos when the person is back before the wait ends", async () => {
        const { manager, toasts } = setup();
        manager.notify(event());
        page("visible", true);
        await wait();
        expect([toasts, cards]).toEqual([["Alice"], []]);
    });

    it("says it in a window that is only visible when cards are not allowed", () => {
        page("visible", false);
        FakeNotification.permission = "denied";
        const { manager, toasts } = setup();
        expect(manager.notify(event())).toBe("toast");
        expect(toasts).toEqual(["Alice"]);
    });

    it("but not over the very chat that is on screen", () => {
        page("visible", false);
        FakeNotification.permission = "denied";
        const { manager, toasts } = setup();
        manager.setActiveSurface({ chatId: "c1", chatType: 1 });
        expect(manager.notify(event({ source: { chatId: "c1", chatType: 1 } }))).toBe(
            "ignored-active-surface"
        );
        expect(toasts).toEqual([]);
    });

    it("listens first when the page wakes up from sleep: the push's word waited for it", async () => {
        const { manager } = setup();
        manager.notify(event());
        // Asleep: the clock went on, the page did not.
        vi.setSystemTime(Date.now() + 60_000);
        await wait();
        pushCardShown("activity:mention_chat:a1");
        await wait(1000);
        expect(cards).toEqual([]);
    });

    it("another chat's push does not count", async () => {
        const chat = { id: "chat:1:c1:7", category: "chats" as const, pushKey: "c1" };
        setup().manager.notify(event(chat));
        pushCardShown("chats:c2");
        await wait();
        expect(cards).toEqual(["Alice"]);
    });

    it("an old push of the same chat does not count: its tag names the chat only", async () => {
        pushCardShown("chats:c1");
        await wait(11_000);
        setup().manager.notify(event({ id: "chat:1:c1:7", category: "chats", pushKey: "c1" }));
        await wait();
        expect(cards).toEqual(["Alice"]);
    });
});

describe("old news after the wait", () => {
    it("is not told when the person came back, read it and left again", async () => {
        const { manager, toasts } = setup();
        manager.notify(event({ source: { chatId: "c1", chatType: 1 } }));
        page("visible", true);
        manager.setActiveSurface({ chatId: "c1", chatType: 1 });
        page("hidden", false);
        await wait();
        expect([toasts, cards]).toEqual([[], []]);
    });

    it("is not told for an AI answer the person is reading by now", async () => {
        const { manager, toasts } = setup();
        manager.notify(
            event({ id: "agent_run_done:r1", category: "agent_run_done", isOnScreen: () => true })
        );
        page("visible", true);
        await wait();
        expect([toasts, cards]).toEqual([[], []]);
    });

    it("is not told when notifications were paused meanwhile", async () => {
        const { manager } = setup();
        manager.notify(event());
        manager.setSnoozeUntil(new Date(Date.now() + 60_000).toISOString());
        await wait();
        expect(cards).toEqual([]);
    });
});

describe("a reply in a thread", () => {
    const reply = event({
        id: "thread:2:c1:t1:7",
        category: "thread_replies",
        messageId: "m7",
        pushKey: undefined,
    });

    it("is known by the activity the server filed for it", async () => {
        setup().manager.notify(reply);
        linkMessageToActivity("m7", "a7");
        pushCardShown("thread_replies:a7");
        await wait();
        expect(cards).toEqual([]);
    });

    it("gets the page's card when its push does not come", async () => {
        setup().manager.notify(reply);
        linkMessageToActivity("m7", "a7");
        await wait();
        expect(cards).toEqual(["Alice"]);
    });

    it("gets none when the person is not in the thread, as before", async () => {
        setup().manager.notify(reply);
        await wait();
        expect(cards).toEqual([]);
    });

    it("is held to the same people where the page raises the card itself", async () => {
        const { manager } = setup();
        manager.setPushActive(false);
        expect(manager.notify(reply)).toBe("waiting");
        await wait();
        expect(cards).toEqual([]);
        manager.notify({ ...reply, id: "thread:2:c1:t1:8", messageId: "m8" });
        linkMessageToActivity("m8", "a8");
        await wait();
        expect(cards).toEqual(["Alice"]);
    });

    it("also sent to the chat, stays quiet outside the thread when chats are off", async () => {
        const { manager } = setup();
        vi.spyOn(manager, "isCategoryEnabled").mockImplementation((c) => c !== "chats");
        manager.notify({ ...reply, pushKey: "c1" });
        await wait();
        expect(cards).toEqual([]);
    });

    it("also sent to the chat, is pushed as a chat message outside the thread", async () => {
        const { manager } = setup();
        manager.notify({ ...reply, pushKey: "c1" });
        pushCardShown("chats:c1");
        await wait();
        expect(cards).toEqual([]);
        manager.notify({ ...reply, id: "thread:2:c1:t1:8", messageId: "m8", pushKey: "c9" });
        await wait();
        expect(cards).toEqual(["Alice"]);
    });
});

describe("two Genos windows in one browser", () => {
    const otherInUse = (inUse: boolean) =>
        localStorage.setItem(
            "genos.windowInUse",
            JSON.stringify({ id: "other", at: Date.now(), inUse })
        );

    it("leaves it to the one in use", async () => {
        otherInUse(true);
        const { manager, toasts } = setup();
        expect(manager.notify(event())).toBe("ignored-other-window");
        await wait();
        expect([toasts, cards]).toEqual([[], []]);
    });

    it("does not count one that was left, or one that is gone", () => {
        const { manager } = setup();
        manager.setPushActive(false);
        otherInUse(false);
        expect(manager.notify(event())).toBe("browser");
        otherInUse(true);
        vi.setSystemTime(Date.now() + 11_000);
        expect(manager.notify(event({ id: "x" }))).toBe("browser");
    });

    it("still tells of an AI answer, which only the window that asked knows about", async () => {
        otherInUse(true);
        setup().manager.notify(
            event({ id: "agent_run_done:r1", category: "agent_run_done", pushKey: undefined })
        );
        await wait();
        expect(cards).toEqual(["Alice"]);
    });

    it("raises one card when both are hidden and no push comes", async () => {
        setup().manager.notify(event());
        pageCardShown("activity:mention_chat:a1"); // the other window was a moment faster
        await wait();
        expect(cards).toEqual([]);
    });
});

describe("the page's card", () => {
    it("is not closed by a timer: it goes away by itself and stays in the computer's list", async () => {
        const close = vi.spyOn(FakeNotification.prototype, "close");
        const { manager } = setup();
        manager.setPushActive(false);
        manager.notify(event());
        await wait(60_000);
        expect(close).not.toHaveBeenCalled();
    });

    it.each<[NotificationCategory, string]>([
        ["task_closed", "task_closed:a1"],
        ["agent_run_done", "agent_run_done:r1"],
        ["message_reminder", "message_reminder:5"],
        ["task_reminder", "task_reminder:5"],
        ["ai_app_task_created", "ai_app_task_created:a1"],
        ["ai_apps", "ai_app:a1"],
    ])("stays away for %s when its push came: these showed two", async (category, tag) => {
        setup().manager.notify(event({ id: tag, category }));
        pushCardShown(tag);
        await wait();
        expect(cards).toEqual([]);
    });
});
