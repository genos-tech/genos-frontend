/** The phone app keeps one web view and sends it from page to page (MIP-3847). */
import { useEffect } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KeptPage } from "../features/webPart/KeptPage";
import {
    FROM_APP_EVENT,
    inWebPart,
    keptVisit,
    startVisit,
    tellApp,
    WEB_PART_IDLE,
} from "../features/webPart/webPart";
import { readWebPartAddress } from "../features/webPart/webPartAddress";
import WebPartEntry from "../features/webPart/WebPartEntry";

const apiGet = vi.hoisted(() => vi.fn());
const preloaded = vi.hoisted(() => vi.fn());
const first = vi.hoisted(() => ({ askContentFirst: vi.fn(), askProjectRowsFirst: vi.fn() }));
vi.mock("../features/webPart/askContentFirst", () => first);
vi.mock("../services/api", async (original) => ({
    ...(await original<typeof import("../services/api")>()),
    authApi: (token: string | null) => (token ? { get: apiGet } : undefined),
}));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: async () => [
        { teamId: "t1", teamName: "One" },
        { teamId: "t2", teamName: "Two" },
        // For the test of who is asked once: no other test has signed in to them.
        { teamId: "t3", teamName: "Three" },
        { teamId: "t4", teamName: "Four" },
    ],
    membershipTeams: (all: unknown[]) => all,
}));
vi.mock("../features/admin/services/rememberMyself", () => ({ rememberMyself: vi.fn() }));
vi.mock("../features/webPart/preloadScreen", () => ({ preloadWebPartScreens: preloaded }));

type Said = { type: string; visit?: number; listening?: boolean; url?: string };
let said: Said[] = [];
/** The app around the page: it hears what the page says, and hands out a token when asked. */
const startApp = () => {
    window.ReactNativeWebView = {
        postMessage: (message) => {
            const heard = JSON.parse(message) as Said;
            said.push(heard);
            if (heard.type === "need-token") say({ type: "token", accessToken: "short" });
        },
    };
};
const say = (message: object) =>
    window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: JSON.stringify(message) }));

/** Frames are drawn by hand: a page says `ready` only once it is painted. */
let frames: FrameRequestCallback[] = [];
const paint = () => frames.splice(0).forEach((frame) => frame(0));

beforeEach(() => {
    said = [];
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
    sessionStorage.clear();
    localStorage.clear();
    apiGet.mockReset();
    apiGet.mockResolvedValue({ data: { id: "u1" } });
    preloaded.mockReset();
    first.askContentFirst.mockReset();
    first.askProjectRowsFirst.mockReset();
    startApp();
});
afterEach(() => {
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
    vi.unstubAllGlobals();
});

describe("what the page says", () => {
    it("has no number in a view of its own, and is not held back", () => {
        tellApp({ type: "ready" });
        expect(said).toEqual([{ type: "ready" }]);
    });

    it("carries the number of its visit, and says ready only once it is painted", () => {
        startVisit(4);
        tellApp({ type: "open-link", url: "https://genosai.dev/x" });
        tellApp({ type: "ready" });
        expect(said).toEqual([{ type: "open-link", url: "https://genosai.dev/x", visit: 4 }]);
        paint();
        expect(said).toHaveLength(1);
        // The app has sent the page on meanwhile: the word is still of the page that said it.
        startVisit(5);
        paint();
        expect(said[1]).toEqual({ type: "ready", visit: 4 });
    });

    it("that it listens is not held back: a view that is not drawn yet can be sent on", () => {
        startVisit(0);
        tellApp({ type: "ready", listening: true });
        expect(said).toEqual([{ type: "ready", listening: true, visit: 0 }]);
    });
});

/** Stands for the workspace: what it shows is its own address, and it remembers being taken down. */
const taken: string[] = [];
const Workspace = () => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    useEffect(
        () => () => {
            taken.push(pathname);
            tellApp({ type: "open-link", url: "from-the-page-that-goes" });
        },
        // Only when it is taken down, with the address it had then.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );
    return (
        <>
            <p data-testid="page">{pathname}</p>
            <button onClick={() => navigate("/workspace/notes/my/99")}>step</button>
        </>
    );
};

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const open = (address: string) =>
    render(
        <MemoryRouter initialEntries={[address]}>
            <KeptPage />
            <Routes>
                <Route element={<WebPartEntry />} path="/app/*" />
                <Route element={<Workspace />} path="/workspace/*" />
            </Routes>
            <Where />
        </MemoryRouter>
    );

describe("sent from page to page", () => {
    beforeEach(() => {
        taken.length = 0;
    });

    it("says nothing about it in a view of its own", async () => {
        open("/app/workspace/notes/my/1?team=t1");
        await screen.findByText("/workspace/notes/my/1", { selector: "[data-testid=page]" });
        expect(said.filter((one) => one.listening)).toEqual([]);
        say({ type: "open", path: "/app/workspace/notes/my/2?team=t1&kept=3" });
        expect(screen.getByTestId("page").textContent).toBe("/workspace/notes/my/1");
    });

    it("takes the page before down whole, and then draws the next one", async () => {
        open("/app/workspace/notes/my/1?team=t1&kept=1");
        await screen.findByTestId("page");
        expect(said).toContainEqual({ type: "ready", listening: true, visit: 1 });

        act(() => void say({ type: "open", path: "/app/workspace/notes/my/2?team=t1&kept=2" }));
        await waitFor(() =>
            expect(screen.getByTestId("page").textContent).toBe("/workspace/notes/my/2")
        );
        expect(taken).toEqual(["/workspace/notes/my/1"]);
        expect(keptVisit()).toBe(2);
        // The number that only the entry needs is gone from the page's address.
        expect(screen.getByTestId("where").textContent).toBe("/workspace/notes/my/2");
    });

    it("waits between screens with nothing of the page before on it", async () => {
        open("/app/workspace/notes/my/1?team=t1&kept=1");
        await screen.findByTestId("page");
        act(() => void say({ type: "open", path: `${WEB_PART_IDLE}?team=t1&kept=2` }));
        await waitFor(() => expect(screen.queryByTestId("page")).toBeNull());
        expect(screen.getByTestId("where").textContent).toBe(WEB_PART_IDLE);
        await waitFor(() => expect(preloaded).toHaveBeenCalled());
    });

    it("starts each page with the storage of a new view, keeping who and the device's choices", async () => {
        open("/app/workspace/notes/my/1?team=t1&kept=1");
        await screen.findByTestId("page");
        // What a page writes about itself, and would be drawn first by the next one.
        localStorage.setItem("noteTabs:t1", '{"selectedTabIndex":0}');
        localStorage.setItem("lastOpenTaskNoteId", "7");
        sessionStorage.setItem("something", "of the page");
        localStorage.setItem("customStatus", "set on this page");
        localStorage.setItem("genos-locale", "ja");
        // Typed, and its save failed.
        localStorage.setItem("genos.unsavedNoteBody.v1.u1.1-7", "words");
        localStorage.setItem("genos.unsavedTaskBody.v1.u1.7", "more words");

        act(() => void say({ type: "open", path: "/app/workspace/notes/my/2?team=t1&kept=2" }));
        await waitFor(() =>
            expect(screen.getByTestId("page").textContent).toBe("/workspace/notes/my/2")
        );
        expect(localStorage.getItem("noteTabs:t1")).toBeNull();
        expect(localStorage.getItem("lastOpenTaskNoteId")).toBeNull();
        expect(sessionStorage.getItem("something")).toBeNull();
        expect(inWebPart()).toBe(true);
        expect(localStorage.getItem("genos-locale")).toBe("ja");
        expect(localStorage.getItem("genos.unsavedNoteBody.v1.u1.1-7")).toBe("words");
        expect(localStorage.getItem("genos.unsavedTaskBody.v1.u1.7")).toBe("more words");
        expect(localStorage.getItem("customStatus")).toBe("set on this page");
        expect(localStorage.getItem("teamId")).toBe("t1");
        expect(keptVisit()).toBe(2);
    });

    it("leaves the storage alone in a view of its own", async () => {
        localStorage.setItem("noteTabs:t1", "kept");
        open("/app/workspace/notes/my/1?team=t1");
        await screen.findByTestId("page");
        expect(localStorage.getItem("noteTabs:t1")).toBe("kept");
    });

    it("asks who it is once for a team, and again for another", async () => {
        open(`${WEB_PART_IDLE}?team=t3&kept=0`);
        await waitFor(() => expect(preloaded).toHaveBeenCalled());
        const asked = apiGet.mock.calls.length;
        expect(asked).toBeGreaterThan(0);
        act(() => void say({ type: "open", path: "/app/workspace/notes/my/1?team=t3&kept=1" }));
        await screen.findByTestId("page");
        expect(apiGet.mock.calls.length).toBe(asked);
        expect(localStorage.getItem("teamId")).toBe("t3");
        act(() => void say({ type: "open", path: "/app/workspace/notes/my/1?team=t4&kept=2" }));
        await waitFor(() => expect(localStorage.getItem("teamId")).toBe("t4"));
        expect(apiGet.mock.calls.length).toBeGreaterThan(asked);
    });

    it("asks for what a page draws before the page is there, in a view that waited too", async () => {
        open(`${WEB_PART_IDLE}?team=t1&kept=0`);
        await waitFor(() => expect(preloaded).toHaveBeenCalled());
        expect(first.askContentFirst).not.toHaveBeenCalled();
        const pageThere: boolean[] = [];
        first.askProjectRowsFirst.mockImplementation(() =>
            pageThere.push(screen.queryByTestId("page") !== null)
        );
        const board = "/app/workspace/tasks/project/1?team=t1&view=board&kept=1";
        act(() => void say({ type: "open", path: board }));
        await screen.findByTestId("page");
        const target = expect.objectContaining({ view: "board" });
        expect(first.askContentFirst).toHaveBeenCalledWith(target, "t1", "short");
        expect(first.askProjectRowsFirst).toHaveBeenCalledWith(target, "t1", "u1", "short");
        expect(pageThere).toEqual([false]);
    });

    it("goes on without a token: the page then says itself what it cannot fetch", async () => {
        open(`${WEB_PART_IDLE}?team=t1&kept=0`);
        await waitFor(() => expect(preloaded).toHaveBeenCalled());
        window.ReactNativeWebView = {
            postMessage: (message) => {
                if (JSON.parse(message).type === "need-token") say({ type: "token-unavailable" });
            },
        };
        act(() => void say({ type: "open", path: "/app/workspace/tasks?team=t1&kept=1" }));
        await screen.findByTestId("page");
        expect(first.askContentFirst).not.toHaveBeenCalled();
        expect(first.askProjectRowsFirst).not.toHaveBeenCalled();
    });

    it("goes only to a page of the entry, and only when the app says open", async () => {
        open("/app/workspace/notes/my/1?team=t1&kept=1");
        await screen.findByTestId("page");
        act(() => {
            say({ type: "open", path: "/workspace/notes/my/2" });
            say({ type: "open", path: "https://other.example/app/x" });
            say({ type: "open", path: "/pricing" });
            say({ type: "token", path: "/app/workspace/notes/my/2" });
            window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: "{" }));
            window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: "null" }));
        });
        expect(screen.getByTestId("page").textContent).toBe("/workspace/notes/my/1");
    });
});

it("the number of a visit is not part of the page's own address", () => {
    expect(readWebPartAddress("/app/workspace/tasks", "?team=t1&kept=7&view=today", "")).toEqual({
        address: "/workspace/tasks?view=today",
        team: "t1",
        view: "dashboard",
    });
    expect(
        readWebPartAddress("/app/workspace/tasks/project/1", "?view=board&kept=7", "")?.address
    ).toBe("/workspace/tasks/project/1");
});
