/**
 * The desktop app (MIP-3502): it gets no Web Push, so a hidden window raises its own notifications;
 * a click brings the window forward; and the unread number goes to the Dock. A browser is as before.
 */
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAppBadge } from "../hooks/common/useAppBadge";
import { NotificationManager } from "../services/notifications/notificationManager";

const shown: { title: string; onclick: (() => void) | null }[] = [];
class FakeNotification {
    static permission = "granted";
    onclick: (() => void) | null = null;
    constructor(public title: string) {
        shown.push(this);
    }
    close() {}
}

const message = (manager: NotificationManager) =>
    manager.notify({
        id: "chat:1:c1:m1",
        category: "chats",
        title: "Alice",
        body: "Hello",
    } as Parameters<NotificationManager["notify"]>[0]);

const desktop = () => ({
    onCapture: vi.fn(),
    setUnread: vi.fn(),
    showWindow: vi.fn(),
});

beforeEach(() => {
    shown.length = 0;
    vi.stubGlobal("Notification", FakeNotification);
    vi.stubGlobal("PushManager", class {});
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
});
afterEach(() => {
    delete window.genosDesktop;
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("a hidden window", () => {
    it("leaves a pushed category to Web Push in a browser", () => {
        expect(message(new NotificationManager({ currentUserId: "me" }))).toBe(
            "ignored-push-owned"
        );
        expect(shown).toHaveLength(0);
    });

    it("raises it itself in the desktop app, once", () => {
        window.genosDesktop = desktop();
        const manager = new NotificationManager({ currentUserId: "me" });
        manager.setPushActive(true);
        expect(message(manager)).toBe("browser");
        expect(message(manager)).toBe("ignored-duplicate");
        expect(shown.map((n) => n.title)).toEqual(["Alice"]);
    });

    it("leaves a notification for the person to find, where no push keeps a copy", () => {
        vi.useFakeTimers();
        window.genosDesktop = desktop();
        const close = vi.spyOn(FakeNotification.prototype, "close");
        message(new NotificationManager({ currentUserId: "me" }));
        vi.advanceTimersByTime(60_000);
        expect(close).not.toHaveBeenCalled();
        vi.useRealTimers();
    });

    it("comes forward when the notification is clicked", () => {
        const bridge = desktop();
        window.genosDesktop = bridge;
        const open = vi.fn();
        message(new NotificationManager({ currentUserId: "me", onOpenIntent: open }));
        shown[0]!.onclick!();
        expect(bridge.showWindow).toHaveBeenCalledOnce();
        expect(open).toHaveBeenCalledOnce();
    });
});

describe("the unread number", () => {
    it("goes to the desktop app, and is cleared when the workspace is left", () => {
        const bridge = desktop();
        window.genosDesktop = bridge;
        const view = renderHook(({ count }) => useAppBadge(count), { initialProps: { count: 3 } });
        view.rerender({ count: 5 });
        expect(bridge.setUnread.mock.calls).toEqual([[3], [5]]);
        view.unmount();
        expect(bridge.setUnread).toHaveBeenLastCalledWith(0);
    });

    it("needs nothing from an older app or a browser", () => {
        window.genosDesktop = { onCapture: vi.fn() };
        const view = renderHook(() => useAppBadge(2));
        expect(() => view.unmount()).not.toThrow();
        delete window.genosDesktop;
        expect(() => renderHook(() => useAppBadge(2)).unmount()).not.toThrow();
    });
});
