/**
 * The desktop app (MIP-3502): a browser on the same computer may show the same notification.
 * The app says so once, after it raised one itself, the next time the window is looked at.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearUserScopedLocalStorage } from "../context/authState";
import { BROWSER_NOTIFY_HINT_KEY } from "../features/desktop/browserNotifyHint";
import { DesktopBrowserNotifyHint } from "../features/desktop/DesktopBrowserNotifyHint";
import type { LinkResult } from "../hooks/common/useLinkedApp";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { resetCardReceiptsForTests } from "../services/notifications/cardReceipts";
import { NotificationManager } from "../services/notifications/notificationManager";
import { clearSignOutLocalStorage } from "../utils/signOutLeftovers";

const text = en.services.notifications.desktopBrowserHint;

let visibility: DocumentVisibilityState;
let permission: NotificationPermission;
class FakeNotification {
    static get permission() {
        return permission;
    }
    onclick: (() => void) | null = null;
    close() {}
}

const bridge = () => ({ onCapture: vi.fn(), setUnread: vi.fn(), showWindow: vi.fn() });

let sent = 0;
const raise = (userId = "me") =>
    new NotificationManager({ currentUserId: userId }).notify({
        id: `chat:1:c1:m${++sent}`,
        category: "chats",
        title: "Alice",
        body: "Hello",
    } as Parameters<NotificationManager["notify"]>[0]);

const look = () =>
    act(() => {
        visibility = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
    });
const lookAway = () =>
    act(() => {
        visibility = "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
    });

const closeLinkResult = vi.fn();
const show = (userId = "me", link: { linked?: boolean; linkResult?: LinkResult } = {}) =>
    render(
        <CssVarsProvider>
            <DesktopBrowserNotifyHint
                linkedApp={{ linked: false, linkResult: null, closeLinkResult, ...link }}
                userId={userId}
            />
        </CssVarsProvider>
    );

const hint = () => screen.queryByText(text.title);

beforeEach(() => {
    localStorage.clear();
    visibility = "hidden";
    permission = "granted";
    vi.stubGlobal("Notification", FakeNotification);
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    window.genosDesktop = bridge();
});
afterEach(() => {
    resetCardReceiptsForTests();
    cleanup();
    delete window.genosDesktop;
    document.getElementById("genos-banner-region")?.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("the hint about a second notification", () => {
    it("waits for the app's first notification, then for the person to look", () => {
        show();
        look();
        expect(hint()).toBeNull();
        lookAway();
        expect(raise()).toBe("browser");
        expect(hint()).toBeNull();
        look();
        expect(hint()).toBeTruthy();
        expect(screen.getByText(text.body)).toBeTruthy();
    });

    it("also comes when the window gets the focus", () => {
        show();
        raise();
        visibility = "visible";
        act(() => void window.dispatchEvent(new Event("focus")));
        expect(hint()).toBeTruthy();
    });

    it("comes at the next start when the window was not looked at before", () => {
        raise();
        visibility = "visible";
        show();
        expect(hint()).toBeTruthy();
    });

    it("is gone for good once closed", async () => {
        const user = userEvent.setup();
        show();
        raise();
        look();
        await user.click(screen.getByRole("button", { name: en.common.actions.close }));
        expect(hint()).toBeNull();
        lookAway();
        raise();
        look();
        expect(hint()).toBeNull();
        cleanup();
        show();
        expect(hint()).toBeNull();
    });

    it("can be closed with the keyboard", async () => {
        const user = userEvent.setup();
        show();
        raise();
        look();
        const close = screen.getByRole("button", { name: en.common.actions.close });
        close.focus();
        await user.keyboard("{Enter}");
        expect(hint()).toBeNull();
    });

    it("does not come once a browser is linked", () => {
        show("me", { linked: true });
        raise();
        look();
        expect(hint()).toBeNull();
    });

    it("says what came of a link, and does not ask again after it", async () => {
        const user = userEvent.setup();
        const { linked, failed } = en.services.notifications.linkedApp;
        raise();
        show("me", { linked: true, linkResult: "linked" });
        expect(screen.getByText(linked.title)).toBeTruthy();
        await user.click(screen.getByRole("button", { name: en.common.actions.close }));
        expect(closeLinkResult).toHaveBeenCalled();
        cleanup();
        visibility = "visible";
        show();
        expect(hint()).toBeNull();
        cleanup();
        show("me", { linkResult: "failed" });
        expect(screen.getByText(failed.title)).toBeTruthy();
    });

    it("is kept per person, also across a sign-out and another sign-in", async () => {
        const user = userEvent.setup();
        show();
        raise();
        look();
        await user.click(screen.getByRole("button", { name: en.common.actions.close }));
        cleanup();

        clearSignOutLocalStorage();
        clearUserScopedLocalStorage();

        raise("me");
        show("me");
        expect(hint()).toBeNull();
        cleanup();
        show("someone-else");
        expect(hint()).toBeNull();
        lookAway();
        raise("someone-else");
        look();
        expect(hint()).toBeTruthy();
    });

    it("comes as well after the app raised one with its own sound (MIP-3549)", () => {
        const notify = vi.fn();
        window.genosDesktop = { ...bridge(), notify };
        show();
        expect(raise()).toBe("browser");
        expect(notify).toHaveBeenCalledOnce();
        look();
        expect(hint()).toBeTruthy();
    });

    it("does not count a notification the app could not raise", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        window.genosDesktop = {
            ...bridge(),
            notify: vi.fn(() => {
                throw new Error("no");
            }),
        };
        show();
        expect(raise()).toBe("ignored-permission");
        look();
        expect(hint()).toBeNull();
        expect(localStorage.getItem(BROWSER_NOTIFY_HINT_KEY)).toBeNull();
    });

    it("does not count an in-app toast or a notification that was not allowed", () => {
        show();
        look();
        expect(raise()).toBe("toast");
        lookAway();
        permission = "denied";
        expect(raise()).toBe("ignored-permission");
        look();
        expect(hint()).toBeNull();
    });

    it("does nothing in a normal browser", () => {
        delete window.genosDesktop;
        show();
        expect(raise()).toBe("browser");
        look();
        expect(hint()).toBeNull();
        expect(localStorage.getItem(BROWSER_NOTIFY_HINT_KEY)).toBeNull();
    });

    it("has its words in every language", () => {
        for (const messages of [ja, zh, es, fr, hi, ar]) {
            const local = messages.services!.notifications!.desktopBrowserHint!;
            for (const key of Object.keys(text) as (keyof typeof text)[]) {
                expect(local[key]).toBeTruthy();
                expect(local[key]).not.toBe(text[key]);
            }
            // The hint names the button as that language's Settings screen does.
            const { linkedApp } = messages.services!.notifications!;
            expect(local.body).toContain(linkedApp!.use);
            for (const [key, english] of Object.entries(en.services.notifications.linkedApp)) {
                const own = linkedApp![key as keyof typeof linkedApp];
                expect(own).toBeTruthy();
                expect(own).not.toEqual(english);
            }
        }
        expect(text.body).toContain(en.services.notifications.linkedApp.use);
    });
});
