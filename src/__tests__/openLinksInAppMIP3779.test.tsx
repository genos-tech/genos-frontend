/**
 * A Genos link clicked in another program opens in the Mac app (MIP-3779): which page loads count,
 * what is handed over, when it is not, the page that stands in for the workspace, and the switch.
 */
import { useEffect } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LinkedAppState } from "../hooks/common/useLinkedApp";
import { enFull as en } from "../i18n/locales/en/full";
import { fetchAppLink, mayBeLinked, requestAppLink } from "../services/notifications/linkedApp";
import { LinkedAppRow } from "../services/notifications/LinkedAppRow";
import { OpenInAppGate } from "../services/notifications/OpenInAppGate";
import {
    handOver,
    isOneItem,
    noteArrival,
    noteOwnLink,
    opensLinksInApp,
    OWN_LINK_MS,
    setOpensLinksInApp,
    takeArrival,
    TOO_LATE_MS,
    watchOwnLinks,
} from "../services/notifications/openLinksInApp";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("../services/api", () => ({ authApi: () => api }));
const auth = vi.hoisted(() => ({ accessToken: "token" as string | null }));
const bootstrap = vi.hoisted(() => ({ holdBootstrap: vi.fn() }));
vi.mock("../services/bootstrap/bootstrapAdapter", () => bootstrap);
vi.mock("../context/authState", () => ({ useAuth: () => auth }));

const UUID = "0b9a7a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
const TASK = "/workspace/tasks/project/1/task/6201";
const linked = { linked: true, running: true, appSeen: true };
const nativeOpen = window.open;
const nativeLocation = window.location;
const assign = vi.fn();

const touchDevice = () =>
    vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(pointer: coarse)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
    }));
const loadedAs = (type: string) =>
    vi
        .spyOn(performance, "getEntriesByType")
        .mockReturnValue([{ type } as unknown as PerformanceEntry]);
const referredBy = (address: string) =>
    vi.spyOn(document, "referrer", "get").mockReturnValue(address);

/** A new tab, loading `address`. */
const load = (address: string) => {
    window.history.replaceState(null, "", address);
    noteArrival();
    return takeArrival();
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("isSigningIn", "yes");
    api.get.mockReset().mockResolvedValue({ data: linked });
    api.post.mockReset();
    auth.accessToken = "token";
    assign.mockReset();
    loadedAs("navigate");
    referredBy("");
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    vi.spyOn(performance, "now").mockReturnValue(500);
});
afterEach(() => {
    cleanup();
    takeArrival();
    delete window.genosDesktop;
    delete window.ReactNativeWebView;
    window.open = nativeOpen;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    nativeLocation.hash = "";
});

describe("which addresses are one item", () => {
    it.each([
        [TASK, ""],
        [`${TASK}/comment/9`, ""],
        [`${TASK}/`, ""],
        [TASK, "?activity=4,5"],
        [TASK, "?activity=4%2C5"],
        ["/workspace/tasks/project/1/milestone/384", ""],
        ["/workspace/notes/my/12", ""],
        ["/workspace/notes/shared/12", ""],
        ["/workspace/notes/team/12", ""],
        ["/workspace/notes/task/project/1/task/5795/note/994", ""],
        ["/workspace/notes/task/project/1/note/994", ""],
        ["/workspace/notes/my/12", `?block=${UUID}`],
        ["/workspace/notes/task/project/1/task/5795/note/994", "?comment=Ab_9-x"],
        [`/workspace/notes/chat/gm/${UUID}/thread/0/note/3`, ""],
        [`/workspace/notes/chat/dm/${UUID}/thread/${UUID}/note/3`, ""],
        [`/workspace/chat/dm/${UUID}`, ""],
        [`/workspace/chat/gm/${UUID}/thread/${UUID}`, ""],
        [`/workspace/chat/gm/${UUID}/message/42`, ""],
        [`/workspace/chat/pm/${UUID}/thread/77/comment/9`, ""],
        [`/workspace/chat/mdm/${UUID}/thread/${UUID}/message/${UUID}`, ""],
        [`/workspace/v3/${UUID}`, ""],
        [`/workspace/v3/${UUID}/t/${UUID}`, ""],
    ])("%s%s is", (pathname, search) => {
        expect(isOneItem(pathname, search, "")).toBe(true);
    });

    it.each([
        ["/workspace", ""],
        ["/workspace/", ""],
        ["/workspace", "?linkBrowser=abc"],
        ["/workspace", "?settings=security"],
        ["/workspace/genos", ""],
        ["/workspace/inbox", ""],
        ["/workspace/todo/2026-12-25/item/4", ""],
        ["/workspace/integrations", "?connected=github"],
        ["/workspace/tasks", ""],
        ["/workspace/tasks/project/1", ""],
        ["/workspace/tasks/project/1", "?view=custom&dashboard=5"],
        [TASK, "?code=abc"],
        [TASK, "?billing=success"],
        [TASK, "?activity=4&token=abc"],
        ["/workspace/notes/my/12", "?activity=4"],
        ["/workspace/notes/my/12", "?block=a&token=b"],
        ["/workspace/notes/my/12", "?block="],
        ["/workspace/notes/my/12", "?comment=a%2Fb"],
        ["/workspace/notes/my/12", `?block=${"a".repeat(65)}`],
        [TASK, "?comment=abc"],
        [`/workspace/chat/dm/${UUID}`, "?block=abc"],
        [`${TASK}%2fx`, ""],
        ["/workspace/tasks/project/1%5C/task/5", ""],
        ["/workspace/chat/dm/not-an-id", ""],
        [`/workspace/chat/dm/${UUID}/x`, ""],
        ["/oauth/success", ""],
        ["/signin", ""],
    ])("%s%s is not", (pathname, search) => {
        expect(isOneItem(pathname, search, "")).toBe(false);
    });

    it("an address with a # would not arrive whole in the app", () => {
        expect(isOneItem(`/workspace/v3/${UUID}`, "", `#message-${UUID}`)).toBe(false);
    });
});

describe("which page loads count", () => {
    it("a link from outside does, with no referrer or another site's", () => {
        expect(load(TASK)).toMatchObject({ path: TASK });
        sessionStorage.clear();
        referredBy("https://mail.google.com/");
        expect(load(`${TASK}?activity=4`)).toMatchObject({ path: `${TASK}?activity=4` });
    });

    it.each(["reload", "back_forward", "prerender"])("a %s does not", (type) => {
        loadedAs(type);
        expect(load(TASK)).toBeNull();
    });

    it("a second load in the same tab does not: a reload after Open here, a sign-in return", () => {
        expect(load(TASK)).not.toBeNull();
        expect(load(TASK)).toBeNull();
    });

    it("a tab that first showed another page of Genos does not", () => {
        expect(load("/workspace")).toBeNull();
        expect(load(TASK)).toBeNull();
    });

    it("a page of Genos as the referrer does not", () => {
        referredBy(`${window.location.origin}/workspace/inbox`);
        expect(load(TASK)).toBeNull();
    });

    it("a window opened by Genos does not; one opened by another site does", () => {
        vi.stubGlobal("opener", { location: { origin: window.location.origin } });
        expect(load(TASK)).toBeNull();
        sessionStorage.clear();
        vi.stubGlobal("opener", {
            get location(): Location {
                throw new Error("another origin");
            },
        });
        expect(load(TASK)).not.toBeNull();
    });

    it("never inside the app, or a screen of the phone app", () => {
        window.genosDesktop = { onCapture: () => () => {} };
        expect(load(TASK)).toBeNull();
        delete window.genosDesktop;
        sessionStorage.clear();
        window.ReactNativeWebView = { postMessage: () => {} };
        expect(load(TASK)).toBeNull();
    });

    it("never in a frame", () => {
        vi.stubGlobal("self", {});
        expect(load(TASK)).toBeNull();
    });

    it("never on a touch device", () => {
        touchDevice();
        expect(load(TASK)).toBeNull();
    });

    it("not while signed out, and not with the switch off", () => {
        localStorage.removeItem("isSigningIn");
        expect(load(TASK)).toBeNull();
        sessionStorage.clear();
        localStorage.setItem("isSigningIn", "yes");
        setOpensLinksInApp(false);
        expect(load(TASK)).toBeNull();
        sessionStorage.clear();
        setOpensLinksInApp(true);
        expect(load(TASK)).not.toBeNull();
    });

    it("not for a clicked notification; the mark leaves the address", () => {
        expect(load(`${TASK}#from-notification`)).toBeNull();
        expect(window.location.hash).toBe("");
        expect(window.location.pathname).toBe(TASK);
    });

    it("not without storage, which alone says whether this is a reload", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        expect(load(TASK)).toBeNull();
    });
});

/** Every way the web app can open an address of its own in another tab or window. */
describe("a link opened from inside Genos", () => {
    const anchor = (attributes: Record<string, string>) => {
        const element = document.createElement("a");
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        element.innerHTML = "<span>the task</span>";
        // As the editor's own handler does: nothing after the window hears of it.
        element.addEventListener("mousedown", (event) => event.stopImmediatePropagation(), true);
        document.body.appendChild(element);
        return element.firstChild as HTMLElement;
    };

    beforeEach(() => watchOwnLinks());
    afterEach(() => void (document.body.innerHTML = ""));

    it.each([
        ["a click (also with Cmd or Ctrl)", "click"],
        ["a middle click", "auxclick"],
        ["the context menu's Open in new tab", "contextmenu"],
        ["a press that the editor stops", "mousedown"],
        ["a drag to the tab bar", "dragstart"],
    ])("by %s, with no referrer and no opener", (_name, type) => {
        const target = anchor({ href: TASK, target: "_blank", rel: "noopener noreferrer" });
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
        expect(load(TASK)).toBeNull();
    });

    it("by the address written in full", () => {
        const target = anchor({ href: `${window.location.origin}${TASK}` });
        target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        expect(load(TASK)).toBeNull();
    });

    it("by window.open, as the editor's links are", () => {
        const opened = vi.fn();
        window.open = opened;
        watchOwnLinks();
        window.open(TASK, "_blank", "noopener,noreferrer");
        expect(opened).toHaveBeenCalledWith(TASK, "_blank", "noopener,noreferrer");
        expect(load(TASK)).toBeNull();
    });

    it("only that address, and only for a short while", () => {
        noteOwnLink(TASK);
        expect(load("/workspace/notes/my/12")).not.toBeNull();
        sessionStorage.clear();
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + OWN_LINK_MS + 1);
        expect(load(TASK)).not.toBeNull();
    });

    it("an address of another site is not noted", () => {
        noteOwnLink("https://example.com/workspace/notes/my/12");
        expect(load("/workspace/notes/my/12")).not.toBeNull();
    });
});

describe("handing over", () => {
    const arrive = () => {
        const arrival = load(TASK)!;
        vi.stubGlobal("location", { ...nativeLocation, assign });
        return arrival;
    };
    const wanted = () => true;

    it("asks the app for the path, when the browser is linked and the app runs", async () => {
        const arrival = arrive();
        await expect(handOver("token", arrival, wanted)).resolves.toBe(true);
        expect(assign).toHaveBeenCalledWith(
            `dev.genosai.desktop:/open?path=${encodeURIComponent(TASK)}`
        );
        expect(api.get).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["not linked", { data: { ...linked, linked: false } }],
        ["the app does not run", { data: { ...linked, running: false } }],
    ])("not when %s", async (_name, answer) => {
        api.get.mockResolvedValue(answer);
        await expect(handOver("token", arrive(), wanted)).resolves.toBe(false);
        expect(assign).not.toHaveBeenCalled();
    });

    it("not when the server does not answer", async () => {
        api.get.mockRejectedValue(new Error("offline"));
        await expect(handOver("token", arrive(), wanted)).resolves.toBe(false);
        expect(assign).not.toHaveBeenCalled();
    });

    it("not when the page has been shown in the browser meanwhile", async () => {
        await expect(handOver("token", arrive(), () => false)).resolves.toBe(false);
        expect(assign).not.toHaveBeenCalled();
    });

    it("not from a tab nobody looks at", async () => {
        const arrival = arrive();
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
        await expect(handOver("token", arrival, wanted)).resolves.toBe(false);
        expect(assign).not.toHaveBeenCalled();
    });
});

describe("what this browser knows about its link", () => {
    it("may be linked until the server says it is not, and again once it says it is", async () => {
        expect(mayBeLinked()).toBe(true);
        api.get.mockResolvedValue({ data: { ...linked, linked: false } });
        await fetchAppLink("token");
        expect(mayBeLinked()).toBe(false);
        api.get.mockResolvedValue({ data: linked });
        await fetchAppLink("token");
        expect(mayBeLinked()).toBe(true);
    });

    it("keeps what it knew when the server does not answer", async () => {
        api.get.mockResolvedValue({ data: { ...linked, linked: false } });
        await fetchAppLink("token");
        api.get.mockRejectedValue(new Error("offline"));
        await fetchAppLink("token");
        expect(mayBeLinked()).toBe(false);
    });

    it("asking for a link forgets that it was not linked", async () => {
        api.get.mockResolvedValue({ data: { ...linked, linked: false } });
        await fetchAppLink("token");
        api.post.mockResolvedValue({ data: { code: "abc" } });
        await requestAppLink("token");
        expect(mayBeLinked()).toBe(true);
    });

    it("another device id, after a sign-out, knows nothing", async () => {
        api.get.mockResolvedValue({ data: { ...linked, linked: false } });
        await fetchAppLink("token");
        localStorage.removeItem("genos.deviceId");
        expect(mayBeLinked()).toBe(true);
    });
});

describe("the page in place of the workspace", () => {
    const Workspace = () => {
        // As the workspace's own first requests: in an effect of a child.
        useEffect(() => mounted(bootstrap.holdBootstrap.mock.lastCall?.[0] ?? false), []);
        return <p>the workspace</p>;
    };
    const mounted = vi.fn();
    const gate = () => (
        <CssVarsProvider>
            <OpenInAppGate>
                <Workspace />
            </OpenInAppGate>
        </CssVarsProvider>
    );
    const arrive = () => {
        window.history.replaceState(null, "", TASK);
        noteArrival();
        vi.stubGlobal("location", { ...nativeLocation, assign });
    };
    beforeEach(() => {
        mounted.mockReset();
        bootstrap.holdBootstrap.mockReset();
    });

    const page = en.services.notifications.linkedApp;
    const link = `dev.genosai.desktop:/open?path=${encodeURIComponent(TASK)}`;
    const shown = async () => {
        arrive();
        const view = render(gate());
        await screen.findByRole("heading", { name: page.asked });
        expect(assign).toHaveBeenCalledTimes(1);
        return view;
    };
    const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
    const pressOpenInApp = () => press(page.openInApp);

    it("asks the app and offers it or the browser, without loading the workspace", async () => {
        await shown();
        expect(assign).toHaveBeenCalledWith(link);
        expect(screen.getByRole("button", { name: page.openInApp })).toBeTruthy();
        expect(screen.getByRole("button", { name: page.openHere })).toBeTruthy();
        expect(screen.queryByText("the workspace")).toBeNull();
        expect(mounted).not.toHaveBeenCalled();
    });

    it("loads nothing while it is asking", async () => {
        api.get.mockReturnValue(new Promise(() => {}));
        arrive();
        render(gate());
        await waitFor(() => expect(api.get).toHaveBeenCalled());
        expect(mounted).not.toHaveBeenCalled();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("waits for the sign-in to be renewed before it asks", async () => {
        auth.accessToken = null;
        arrive();
        const view = render(gate());
        expect(api.get).not.toHaveBeenCalled();
        expect(mounted).not.toHaveBeenCalled();
        auth.accessToken = "token";
        view.rerender(gate());
        await screen.findByRole("heading", { name: page.asked });
        expect(api.get).toHaveBeenCalledTimes(1);
    });

    it("holds the bootstrap while the page shows, and lets it go before the workspace", async () => {
        await shown();
        expect(bootstrap.holdBootstrap.mock.lastCall).toEqual([true]);
        await press(page.openHere);
        expect(mounted).toHaveBeenCalledWith(false);
    });

    it("shows the workspace at once when the browser is chosen", async () => {
        await shown();
        await press(page.openHere);
        expect(screen.getByText("the workspace")).toBeTruthy();
        expect(screen.queryByRole("heading")).toBeNull();
        expect(assign).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["the app does not run", { data: { ...linked, running: false } }],
        ["the browser is not linked", { data: { ...linked, linked: false } }],
    ])("shows the workspace when %s", async (_name, answer) => {
        api.get.mockResolvedValue(answer);
        arrive();
        render(gate());
        await screen.findByText("the workspace");
        expect(assign).not.toHaveBeenCalled();
    });

    it("shows the workspace when the server does not answer", async () => {
        api.get.mockRejectedValue(new Error("offline"));
        arrive();
        render(gate());
        await screen.findByText("the workspace");
        expect(assign).not.toHaveBeenCalled();
    });

    it("gives up waiting, and a late answer then opens nothing", async () => {
        vi.spyOn(performance, "now").mockReturnValue(TOO_LATE_MS - 20);
        let answer: (value: unknown) => void = () => {};
        api.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        arrive();
        render(gate());
        await screen.findByText("the workspace");
        await act(async () => answer({ data: linked }));
        expect(assign).not.toHaveBeenCalled();
        expect(screen.getByText("the workspace")).toBeTruthy();
    });

    it("does not hold the page back in a browser known not to be linked", () => {
        api.get.mockResolvedValue({ data: { ...linked, linked: false } });
        return fetchAppLink("token").then(() => {
            api.get.mockClear();
            arrive();
            render(gate());
            expect(screen.getByText("the workspace")).toBeTruthy();
            expect(api.get).not.toHaveBeenCalled();
        });
    });

    it("does not hold the page back without a network", () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        arrive();
        render(gate());
        expect(screen.getByText("the workspace")).toBeTruthy();
    });

    it("shows the workspace at once for a load that does not count", () => {
        window.history.replaceState(null, "", "/workspace");
        noteArrival();
        render(gate());
        expect(screen.getByText("the workspace")).toBeTruthy();
        expect(api.get).not.toHaveBeenCalled();
    });

    it("Open in the app asks for the same link again, after the same question", async () => {
        await shown();
        await pressOpenInApp();
        await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
        expect(assign).toHaveBeenLastCalledWith(link);
        expect(api.get).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId("CheckRoundedIcon")).toBeTruthy();
        expect(screen.getByRole("heading", { name: page.asked })).toBeTruthy();
    });

    it.each([
        ["the app no longer runs", { data: { ...linked, running: false } }],
        ["the browser is no longer linked", { data: { ...linked, linked: false } }],
    ])("says so instead when %s", async (_name, answer) => {
        await shown();
        api.get.mockResolvedValue(answer);
        await pressOpenInApp();
        await screen.findByRole("heading", { name: page.notRunning });
        expect(assign).toHaveBeenCalledTimes(1);
        expect(mounted).not.toHaveBeenCalled();
    });

    it("says it did not work when the server does not answer, and works on a next try", async () => {
        await shown();
        api.get.mockRejectedValueOnce(new Error("offline"));
        await pressOpenInApp();
        await screen.findByRole("heading", { name: page.retry });
        expect(assign).toHaveBeenCalledTimes(1);
        await pressOpenInApp();
        await screen.findByRole("heading", { name: page.asked });
        expect(assign).toHaveBeenCalledTimes(2);
    });

    it("does not open the app when the person chose the browser while it was asking", async () => {
        await shown();
        let answer: (value: unknown) => void = () => {};
        api.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        await pressOpenInApp();
        await press(page.openHere);
        await act(async () => answer({ data: linked }));
        expect(assign).toHaveBeenCalledTimes(1);
    });
});

describe("the switch in Settings", () => {
    const state = (over: Partial<LinkedAppState> = {}): LinkedAppState => ({
        linked: true,
        running: true,
        appSeen: true,
        linking: false,
        undoing: false,
        failed: false,
        look: vi.fn(),
        link: vi.fn(),
        unlink: vi.fn(),
        linkResult: null,
        closeLinkResult: vi.fn(),
        ...over,
    });
    const show = (value: LinkedAppState) =>
        render(
            <CssVarsProvider>
                <LinkedAppRow state={value} />
            </CssVarsProvider>
        );
    const label = en.services.notifications.linkedApp.openLinks;

    it("is on once the browser is linked, and is kept in this browser", async () => {
        const value = state();
        const first = show(value);
        expect(value.look).toHaveBeenCalled();
        const toggle = screen.getByRole("switch", { name: label }) as HTMLInputElement;
        expect(toggle.checked).toBe(true);
        await userEvent.click(toggle);
        expect(opensLinksInApp()).toBe(false);
        first.unmount();
        show(state());
        expect((screen.getByRole("switch", { name: label }) as HTMLInputElement).checked).toBe(
            false
        );
    });

    it("is not there for a browser that is not linked", () => {
        show(state({ linked: false }));
        expect(screen.queryByRole("switch")).toBeNull();
    });

    it("is not there in the app, or on a touch device", () => {
        window.genosDesktop = { onCapture: () => () => {} };
        show(state());
        expect(screen.queryByRole("switch")).toBeNull();
        cleanup();
        delete window.genosDesktop;
        touchDevice();
        show(state());
        expect(screen.queryByRole("switch")).toBeNull();
    });
});
