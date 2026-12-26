/**
 * The Mac app and a browser linked to it show one card (MIP-3655): who raises it, what happens when
 * the server cannot say, and how the link is made and undone.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLinkedApp, type LinkedAppState } from "../hooks/common/useLinkedApp";
import { enFull as en } from "../i18n/locales/en/full";
import { setLive } from "../services/channel/liveConnection";
import { resetCardReceiptsForTests } from "../services/notifications/cardReceipts";
import { appCardArrived, noteLinkRequest } from "../services/notifications/linkedApp";
import { LinkedAppRow } from "../services/notifications/LinkedAppRow";
import { NotificationManager } from "../services/notifications/notificationManager";
import type { NotificationIntent } from "../services/notifications/types";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("../services/api", () => ({ authApi: () => api }));

const cards: string[] = [];
class FakeNotification {
    static permission = "granted";
    constructor(title: string) {
        cards.push(title);
    }
    close() {}
}
const bridge = () => ({ onCapture: vi.fn(), setUnread: vi.fn(), showWindow: vi.fn() });
const focus = (inUse: boolean) => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(inUse ? "visible" : "hidden");
    vi.spyOn(document, "hasFocus").mockReturnValue(inUse);
};
const event = (over: Partial<NotificationIntent> = {}): NotificationIntent => ({
    id: "activity:mention_chat:a1",
    pushKey: "a1",
    category: "mention_chat",
    title: "Alice",
    body: "b",
    ...over,
});
const answer = {
    id: "agent_run_done:r1",
    category: "agent_run_done",
    pushKey: undefined,
} as const;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
    cards.length = 0;
    localStorage.clear();
    sessionStorage.clear();
    resetCardReceiptsForTests();
    api.get.mockReset().mockResolvedValue({ data: {} });
    api.post.mockReset().mockResolvedValue({ data: { linked: false } });
    api.delete.mockReset().mockResolvedValue({ data: null });
    vi.stubGlobal("Notification", FakeNotification);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
    vi.stubGlobal("BroadcastChannel", undefined);
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    focus(false);
    setLive(true);
});
afterEach(() => {
    cleanup();
    delete window.genosDesktop;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

const linkedManager = (quiet: boolean | Promise<boolean>) => {
    const manager = new NotificationManager({ currentUserId: "me" });
    manager.setPushActive(false);
    const ask = vi.fn(async (_question: object) => quiet);
    manager.setOtherHalf(ask);
    const toasts: string[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent.title));
    return { manager, ask, toasts };
};

describe("before a card", () => {
    it("the page asks whether the other one takes care of it", async () => {
        const { manager } = linkedManager(true);
        expect(manager.notify(event())).toBe("waiting");
        await settle();
        expect(cards).toEqual([]);
    });

    it("raises it when the other one does not", async () => {
        linkedManager(false).manager.notify(event());
        await settle();
        expect(cards).toEqual(["Alice"]);
    });

    it("asks nothing in the window that is in use", async () => {
        focus(true);
        const { manager, ask, toasts } = linkedManager(true);
        expect(manager.notify(event())).toBe("toast");
        expect([toasts, ask.mock.calls]).toEqual([["Alice"], []]);
    });

    it("a browser that was just left asks only whether the person went to the app", async () => {
        // The app asks too, is told that the person is in the browser, and stays quiet.
        const { manager, ask } = linkedManager(false);
        manager.setServerHoldsPush(() => true);
        manager.notify(event());
        await settle();
        expect(ask).toHaveBeenCalledWith({ justLeft: true });
        expect(cards).toEqual(["Alice"]);
    });

    it("the browser asks for its own AI answer by name: the app does not know a short one", async () => {
        const { manager, ask } = linkedManager(false);
        manager.notify(event(answer));
        await settle();
        expect(ask).toHaveBeenCalledWith({ tag: "agent_run_done:r1" });
        expect(cards).toEqual(["Alice"]);
    });

    it("the app does not ask for its own AI answer: nobody else knows it", async () => {
        window.genosDesktop = bridge();
        const { manager, ask } = linkedManager(true);
        manager.notify(event(answer));
        await settle();
        expect(ask).not.toHaveBeenCalled();
        expect(cards).toEqual(["Alice"]);
    });
});

describe("while the server answers", () => {
    const later = () => {
        let answer!: (quiet: boolean) => void;
        const quiet = new Promise<boolean>((ok) => (answer = ok));
        return { ...linkedManager(quiet), answer };
    };

    it("a person who comes back and sees it gets no card, else a toast", async () => {
        const seen = later();
        seen.manager.notify(event({ isOnScreen: () => true }));
        focus(true);
        seen.answer(false);
        await settle();
        expect([cards, seen.toasts]).toEqual([[], []]);

        focus(false);
        const back = later();
        back.manager.notify(event());
        focus(true);
        back.answer(false);
        await settle();
        expect([cards, back.toasts]).toEqual([[], ["Alice"]]);
    });

    it("no card is put over an app the person is back in", async () => {
        window.genosDesktop = bridge();
        const { manager, answer: say, toasts } = later();
        const raised = manager.showHanded({
            id: "c",
            apps: [],
            messageId: null,
            tag: "reactions:a1",
            title: "T",
            body: "",
            url: "/",
            icon: null,
        });
        focus(true);
        say(false);
        await raised;
        expect([cards, toasts]).toEqual([[], []]);
    });

    it("the app always asks, also just after it was left", async () => {
        window.genosDesktop = bridge();
        const { manager, ask } = linkedManager(true);
        manager.setServerHoldsPush(() => true);
        manager.notify(event());
        await settle();
        expect(ask).toHaveBeenCalledWith({ justLeft: false });
        expect(cards).toEqual([]);
    });
});

describe("a card handed to the app", () => {
    const card = {
        id: "c",
        messageId: null,
        apps: ["x"],
        tag: "reactions:a9",
        title: "Bo reacted",
        body: "",
        url: "/x",
        icon: null,
    };

    it("is raised once, whichever comes first: it, or the page's own", async () => {
        window.genosDesktop = bridge();
        const { manager } = linkedManager(false);
        await manager.showHanded(card);
        await manager.showHanded(card);
        expect(cards).toEqual(["Bo reacted"]);

        await manager.showHanded({ ...card, tag: "mention_chat:a1", title: "handed first" });
        expect(manager.notify(event())).toBe("ignored-duplicate");
        manager.notify(
            event({ id: "activity:mention_chat:a2", pushKey: "a2", title: "own first" })
        );
        await manager.showHanded({ ...card, tag: "mention_chat:a2" });
        await settle();
        expect(cards).toEqual(["Bo reacted", "handed first", "own first"]);
    });

    it.each([
        ["an Inbox item", "inbox:7", "inbox"],
        ["an AI answer", "agent_run_done:r1", "agent_run_done"],
    ] as const)(
        "handed first, %s is not raised again by the page",
        async (_what, tag, category) => {
            vi.useFakeTimers();
            window.genosDesktop = bridge();
            const manager = new NotificationManager({ currentUserId: "me" });
            await manager.showHanded({ ...card, tag, title: "handed" });
            // Later than another tab's card would be taken for this one.
            vi.setSystemTime(Date.now() + 15_000);
            const own = manager.notify(event({ id: tag, pushKey: undefined, category }));
            expect([own, cards]).toEqual(["ignored-duplicate", ["handed"]]);
        }
    );

    it("is told from the page's own by the message, not by the chat", async () => {
        window.genosDesktop = bridge();
        const { manager } = linkedManager(false);
        const chat = { ...card, tag: "chats:c1" };
        const own = (n: number) =>
            manager.notify(
                event({
                    id: `chat:1:c1:${n}`,
                    category: "chats",
                    pushKey: "c1",
                    messageId: `m${n}`,
                })
            );
        own(1);
        await manager.showHanded({ ...chat, messageId: "m1" });
        // The page skips what the project's bot writes, the server does not.
        await manager.showHanded({ ...chat, messageId: "m2", title: "Bot" });
        await manager.showHanded({ ...chat, messageId: "m3", title: "Third" });
        expect(own(3)).toBe("ignored-duplicate");
        own(4);
        await settle();
        expect(cards.sort()).toEqual(["Alice", "Alice", "Bot", "Third"]);
    });

    it("comes again for the same thing later on", async () => {
        vi.useFakeTimers();
        window.genosDesktop = bridge();
        const { manager } = linkedManager(false);
        await manager.showHanded(card);
        vi.setSystemTime(Date.now() + 3_600_000);
        await manager.showHanded(card);
        expect(cards).toHaveLength(2);
    });

    it("is not raised while the person works in the linked browser", async () => {
        window.genosDesktop = bridge();
        await linkedManager(true).manager.showHanded(card);
        expect(cards).toEqual([]);
    });

    it("in the app in use, only an answer asked for in the browser is said", async () => {
        window.genosDesktop = bridge();
        focus(true);
        const { manager, toasts } = linkedManager(false);
        await manager.showHanded(card);
        await manager.showHanded({ ...card, tag: "agent_run_done:r2", title: "Ready" });
        expect([toasts, cards]).toEqual([["Ready"], []]);
    });
});

describe("the link", () => {
    interface Props {
        enabled: boolean;
        session?: string;
        accessToken?: string | null;
    }
    const start = () => {
        const manager = new NotificationManager({ currentUserId: "me" });
        const getToken = () => "token";
        return renderHook(
            (props: Props) =>
                useLinkedApp({ manager, accessToken: "token", getToken, session: "s", ...props }),
            { initialProps: { enabled: true } as Props }
        );
    };
    const paths = (mock: typeof api.post) => mock.mock.calls.map(([path]) => path);

    it("the app opened by the browser answers once", async () => {
        window.genosDesktop = bridge();
        window.history.replaceState(null, "", "/workspace?linkBrowser=the-code&x=2");
        noteLinkRequest();
        expect(window.location.search).toBe("?x=2");
        api.post.mockResolvedValue({ data: { linked: true } });
        const { result } = start();
        await waitFor(() => expect(result.current.linkResult).toBe("linked"));
        expect(api.post).toHaveBeenCalledWith(
            "/user/app-link/",
            expect.objectContaining({ side: "app", code: "the-code" }),
            expect.anything()
        );
        cleanup();
        api.post.mockClear();
        start();
        await settle();
        expect(paths(api.post)).not.toContain("/user/app-link/");
    });

    it("the app says that it did not work", async () => {
        window.genosDesktop = bridge();
        window.history.replaceState(null, "", "/workspace?linkBrowser=1");
        noteLinkRequest();
        const { result } = start();
        await waitFor(() => expect(result.current.linkResult).toBe("failed"));
        expect(result.current.linked).toBe(false);
    });

    it("the address does nothing in a browser", () => {
        window.history.replaceState(null, "", "/workspace?linkBrowser=1");
        noteLinkRequest();
        expect(sessionStorage.length).toBe(0);
        window.history.replaceState(null, "", "/");
    });

    it.each([
        ["linked to a browser", true],
        ["linked to none", false],
    ])("the app goes on saying that it runs, %s", async (_how, linked) => {
        vi.useFakeTimers();
        window.genosDesktop = bridge();
        api.post.mockResolvedValue({ data: { linked } });
        start();
        await act(() => vi.advanceTimersByTimeAsync(0));
        await act(() => vi.advanceTimersByTimeAsync(100_000));
        expect(api.post).toHaveBeenCalledTimes(3);
        expect(fetch).not.toHaveBeenCalled();
    });

    it("says nothing on a timer in a browser, or with cards off", async () => {
        vi.useFakeTimers();
        start();
        await act(() => vi.advanceTimersByTimeAsync(100_000));
        cleanup();
        window.genosDesktop = bridge();
        const { rerender } = start();
        rerender({ enabled: false });
        api.post.mockClear();
        await act(() => vi.advanceTimersByTimeAsync(100_000));
        expect(api.post).not.toHaveBeenCalled();
    });

    it("the app withdraws when the live connection drops, cards are off, or it goes away", async () => {
        window.genosDesktop = bridge();
        api.post.mockResolvedValue({ data: { linked: true } });
        const { rerender, unmount } = start();
        await settle();
        const withdrawn = () => vi.mocked(fetch).mock.calls.length;
        const before = withdrawn();
        act(() => setLive(false));
        expect(withdrawn()).toBe(before + 1);
        act(() => setLive(true));
        await settle();
        rerender({ enabled: false });
        expect(withdrawn()).toBe(before + 2);
        rerender({ enabled: true });
        await settle();
        unmount();
        expect(withdrawn()).toBe(before + 3);
    });

    it.each([
        ["app", true],
        ["browser", false],
    ])("a sign-out in the %s ends the link, under the id it had", async (_side, inApp) => {
        if (inApp) window.genosDesktop = bridge();
        api.post.mockResolvedValue({ data: { linked: true } });
        api.get.mockResolvedValue({ data: { linked: true, appSeen: true } });
        const { result, rerender } = start();
        await waitFor(() => expect(result.current.linked).toBe(true));
        const id = localStorage.getItem("genos.deviceId");
        localStorage.clear();
        rerender({ enabled: true, session: "", accessToken: null });
        const ended = vi
            .mocked(fetch)
            .mock.calls.filter(([url]) => String(url).endsWith("/user/app-link/"));
        expect(ended).toHaveLength(1);
        expect(JSON.parse(String(ended[0][1]!.body))).toEqual({ device_id: id });
        expect(result.current.linked).toBe(false);
    });

    it("the app reports again once linked, whatever its first report brings", async () => {
        window.genosDesktop = bridge();
        window.history.replaceState(null, "", "/workspace?linkBrowser=1");
        noteLinkRequest();
        let first!: (value: unknown) => void;
        let reports = 0;
        api.post.mockImplementation((path: string) => {
            if (path === "/user/app-link/") return Promise.resolve({ data: { linked: true } });
            if (++reports === 1) return new Promise((ok) => (first = ok));
            return Promise.resolve({ data: { linked: true } });
        });
        const { result } = start();
        await waitFor(() => expect(reports).toBe(2));
        await act(async () => first({ data: { linked: false } }));
        expect(result.current.linked).toBe(true);
    });

    it("an answer from before an undo does not bring the link back", async () => {
        api.get.mockResolvedValue({ data: { linked: true, running: true, appSeen: true } });
        const { result } = start();
        await waitFor(() => expect(result.current.linked).toBe(true));
        let late!: (value: unknown) => void;
        api.get.mockReturnValue(new Promise((ok) => (late = ok)));
        act(() => void window.dispatchEvent(new Event("focus")));
        act(() => result.current.unlink());
        await waitFor(() => expect(result.current.linked).toBe(false));
        await act(async () => late({ data: { linked: true, running: true, appSeen: true } }));
        expect(result.current.linked).toBe(false);
    });

    it("the browser opens the app with the code it got", async () => {
        const assign = vi.fn();
        vi.stubGlobal("location", { ...window.location, assign });
        api.post.mockResolvedValue({ data: { linked: false, code: "a_b-1" } });
        const { result } = start();
        act(() => result.current.link());
        await waitFor(() => expect(assign).toHaveBeenCalled());
        expect(assign).toHaveBeenCalledWith(
            `dev.genosai.desktop:/open?path=${encodeURIComponent("/workspace?linkBrowser=a_b-1")}`
        );
    });

    it("says it when a click came to nothing", async () => {
        const { result } = start();
        await settle();
        api.post.mockRejectedValue(new Error("offline"));
        act(() => result.current.link());
        expect(result.current.linking).toBe(true);
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.linking).toBe(false);
        api.delete.mockRejectedValue(new Error("offline"));
        act(() => result.current.unlink());
        expect(result.current).toMatchObject({ undoing: true, failed: false });
        await waitFor(() =>
            expect(result.current).toMatchObject({ undoing: false, failed: true })
        );
    });

    it("a failed question counts as no: the card is shown", async () => {
        api.get.mockResolvedValueOnce({ data: { linked: true, appSeen: true } });
        const manager = new NotificationManager({ currentUserId: "me" });
        manager.setPushActive(false);
        const getToken = () => "token";
        const { result } = renderHook(() =>
            useLinkedApp({ manager, accessToken: "token", getToken, session: "s", enabled: true })
        );
        await waitFor(() => expect(result.current.linked).toBe(true));
        api.get.mockRejectedValue(new Error("offline"));
        manager.notify(event());
        await settle();
        expect(cards).toEqual(["Alice"]);
    });

    it("hands arriving cards to the app only", async () => {
        const manager = new NotificationManager({ currentUserId: "me" });
        const shown = vi.spyOn(manager, "showHanded").mockResolvedValue();
        const getToken = () => "token";
        const useHook = () =>
            useLinkedApp({ manager, accessToken: "token", getToken, session: "s", enabled: true });
        localStorage.setItem("genos.deviceId", "this-app");
        const card = {
            id: "c1",
            messageId: null,
            apps: ["other", "this-app"],
            tag: "t:1",
            title: "T",
            body: "",
            url: "/",
            icon: null,
        };
        renderHook(useHook);
        appCardArrived(card);
        expect(shown).not.toHaveBeenCalled();
        cleanup();
        window.genosDesktop = bridge();
        renderHook(useHook);
        // The app of another computer of the same person hears it as well.
        appCardArrived({ ...card, apps: ["other"] });
        expect(shown).not.toHaveBeenCalled();
        appCardArrived(card);
        expect(shown).toHaveBeenCalledWith(card);
        // Its word that the card came: without it the server sends the browser's push.
        expect(api.post).toHaveBeenLastCalledWith(
            "/user/presence/app/",
            { device_id: "this-app", card: "c1" },
            expect.anything()
        );
        await settle();
    });
});

describe("the row in Settings", () => {
    const text = en.services.notifications.linkedApp;
    const row = (over: Partial<LinkedAppState>) => {
        const state: LinkedAppState = {
            linked: false,
            appSeen: true,
            running: true,
            linking: false,
            undoing: false,
            failed: false,
            link: vi.fn(),
            unlink: vi.fn(),
            look: vi.fn(),
            linkResult: null,
            closeLinkResult: vi.fn(),
            ...over,
        };
        render(
            <CssVarsProvider>
                <LinkedAppRow state={state} />
            </CssVarsProvider>
        );
        return state;
    };

    it("offers the link only to a person who has the app", async () => {
        row({ appSeen: false });
        expect(screen.queryByText(text.title)).toBeNull();
        cleanup();
        const state = row({});
        await userEvent.click(screen.getByRole("button", { name: text.use }));
        expect(state.link).toHaveBeenCalled();
    });

    it("says that the app is being opened, or that a click came to nothing", () => {
        row({ linking: true });
        expect(screen.getByText(text.opening)).toBeTruthy();
        cleanup();
        row({ failed: true });
        expect(screen.getByText(text.retry)).toBeTruthy();
    });

    it("offers the link again while the app does not run: it may have been signed out", () => {
        row({ linked: true, running: false });
        expect(screen.getByText(text.idle)).toBeTruthy();
        expect(screen.getByRole("button", { name: text.use })).toBeTruthy();
        expect(screen.getByRole("button", { name: text.undo })).toBeTruthy();
    });

    it.each([
        ["browser", false, text.on],
        ["app", true, text.onInApp],
    ])("can be undone in the %s", async (_side, inApp, status) => {
        if (inApp) window.genosDesktop = bridge();
        const state = row({ linked: true });
        expect(screen.getByText(status)).toBeTruthy();
        await userEvent.click(screen.getByRole("button", { name: text.undo }));
        expect(state.unlink).toHaveBeenCalled();
    });
});
