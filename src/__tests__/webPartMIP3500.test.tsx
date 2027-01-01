import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestOpenSettings, useOpenSettingsRequest } from "../components/layout/settingsEvents";
import { PublicPageLoadFailed } from "../components/ui/feedback/ScreenLoadFailed";
import { useOpenTasksInApp } from "../features/webPart/useOpenTasksInApp";
import {
    cameFrom,
    canBuyHere,
    enterWebPart,
    FROM_APP_EVENT,
    inWebPart,
    openInApp,
    tokenFromApp,
    webPartView,
    type WebPartView,
} from "../features/webPart/webPart";
import { readWebPartAddress } from "../features/webPart/webPartAddress";
import WebPartEntry from "../features/webPart/WebPartEntry";
import WebPartGuard from "../features/webPart/WebPartGuard";
import { passkeysSupported } from "../services/passkeyCeremony";
import { refreshSession } from "../services/refreshSession";
import { downloadFile } from "../utils/downloadUtils";

const apiGet = vi.hoisted(() => vi.fn());
vi.mock("../services/api", async (original) => ({
    ...(await original<typeof import("../services/api")>()),
    authApi: (token: string | null) => (token ? { get: apiGet } : undefined),
}));

const said: { type: string; url?: string }[] = [];
/** The app around the page: it hears what the page says, and answers a token question. */
const startApp = (token: string | null | "silent") => {
    window.ReactNativeWebView = {
        postMessage: (message) => {
            const heard = JSON.parse(message);
            said.push(heard);
            if (heard.type === "need-token" && token !== "silent") answer(token);
        },
    };
};
const answer = (token: string | null) =>
    window.dispatchEvent(
        new MessageEvent(FROM_APP_EVENT, {
            data: JSON.stringify(
                token ? { type: "token", accessToken: token } : { type: "token-unavailable" }
            ),
        })
    );
/** The phone's own setting for light and dark. */
const stubPhone = (dark: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({
        matches: dark && query.includes("dark"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
    }));
const jwt = (minutes: number, mark = "a") =>
    `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + minutes * 60, mark }))}.s`;

beforeEach(() => {
    said.length = 0;
    sessionStorage.clear();
    localStorage.clear();
    apiGet.mockReset();
});
afterEach(() => {
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("in a browser", () => {
    it("is never a web part, even with the mark in storage", () => {
        sessionStorage.setItem("genos-web-part", "screen");
        expect(inWebPart()).toBe(false);
        expect(canBuyHere()).toBe(true);
    });

    it("renews with the cookie, as before", async () => {
        const fetched = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ access: "from-cookie" }),
        });
        vi.stubGlobal("fetch", fetched);
        expect(await refreshSession()).toEqual({ kind: "ok", access: "from-cookie" });
        expect(fetched.mock.calls[0][1]).toMatchObject({ credentials: "include" });
    });

    it("is not changed by another company's web view, which never opens /app", () => {
        startApp("silent");
        expect(inWebPart()).toBe(false);
    });
});

describe("the token from the app", () => {
    beforeEach(() => enterWebPart("screen"));

    it("comes from the app and never from the cookie", async () => {
        const fetched = vi.fn();
        vi.stubGlobal("fetch", fetched);
        const token = jwt(30);
        startApp(token);
        expect(await refreshSession()).toEqual({ kind: "ok", access: token });
        expect(fetched).not.toHaveBeenCalled();
    });

    it("is asked for again when the app hands out the same one that is about to end", async () => {
        const old = jwt(4, "old");
        startApp(old);
        await refreshSession();
        expect(await refreshSession()).toEqual({ kind: "transient" });
        const fresh = jwt(30, "fresh");
        startApp(fresh);
        expect(await refreshSession()).toEqual({ kind: "ok", access: fresh });
    });

    it("missing is no sign-out", async () => {
        startApp(null);
        expect(await refreshSession()).toEqual({ kind: "transient" });
    });

    it("is not waited for without an end, and other messages are no answer", async () => {
        vi.useFakeTimers();
        startApp("silent");
        const asked = tokenFromApp();
        window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: "{" }));
        window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: "null" }));
        await vi.advanceTimersByTimeAsync(20_000);
        expect(await asked).toBeNull();
    });
});

describe("the address", () => {
    it("gives the page, the team and the view", () => {
        expect(
            readWebPartAddress("/app/workspace/notes/my/12", "?team=t1&lang=ja&x=1", "#b")
        ).toEqual({ address: "/workspace/notes/my/12?x=1#b", team: "t1", view: "screen" });
        expect(
            readWebPartAddress("/app/workspace/tasks/project/1/task/2", "?view=description", "")
        ).toEqual({
            address: "/workspace/tasks/project/1/task/2",
            team: null,
            view: "description",
        });
    });

    it.each([
        "/app/workspace/plans",
        "/app/workspace",
        "/app/workspace/notesx",
        "/app/signin",
        "/app//evil.example/workspace/notes",
        "/workspace/notes/my/1",
    ])("refuses %s", (path) => expect(readWebPartAddress(path, "", "")).toBeNull());
});

const Here = () => {
    const { pathname } = useLocation();
    return <p data-testid="here">{pathname}</p>;
};

describe("the pages about many tasks", () => {
    const view = (address: string) => {
        const { pathname, search } = new URL(address, "https://genosai.dev");
        return readWebPartAddress(pathname, search, "");
    };

    it.each([
        [
            "/app/workspace/tasks/project/1?view=board&team=t",
            "board",
            "/workspace/tasks/project/1",
        ],
        ["/app/workspace/tasks/project/1?team=t", "project", "/workspace/tasks/project/1"],
        [
            "/app/workspace/tasks/project/1?view=setup&team=t",
            "setup",
            "/workspace/tasks/project/1",
        ],
        ["/app/workspace/tasks?view=today&team=t", "dashboard", "/workspace/tasks?view=today"],
        ["/app/workspace/tasks/project/1/task/2", "screen", "/workspace/tasks/project/1/task/2"],
        ["/app/workspace/settings?lang=ja", "screen", "/workspace/settings"],
    ])("%s", (address, wanted, page) => {
        expect(view(address)).toMatchObject({ view: wanted, address: page });
        enterWebPart(view(address)!.view);
        expect(webPartView()).toBe(wanted);
    });

    const tapped = (over: object) => ({
        allTasks: [
            { id: "25", projectId: 2 },
            { id: "39", projectId: 7, isMilestone: true, milestoneId: 8 },
        ],
        currentPreviewKind: "task",
        currentPreviewMilestoneId: -1,
        currentPreviewTaskId: 25,
        isTaskPreviewVisible: true,
        setCurrentPreviewTaskId: vi.fn(),
        setIsTaskPreviewVisible: vi.fn(),
        ...over,
    });
    type Preview = Parameters<typeof useOpenTasksInApp>[0];
    type Milestones = Parameters<typeof useOpenTasksInApp>[1];
    const start = (first: object, active = true, milestones: object = {}) => {
        startApp("silent");
        const hook = renderHook(
            ({ now }) =>
                useOpenTasksInApp(now as unknown as Preview, milestones as Milestones, active),
            { initialProps: { now: tapped(first) } }
        );
        const links = () =>
            said
                .filter((one) => one.type === "open-link")
                .map((one) => new URL(one.url!).pathname);
        return { ...hook, links };
    };

    it("hand a tapped task to the app, once, and close it here", () => {
        vi.useFakeTimers();
        const { rerender, links } = start({});
        expect(links()).toEqual(["/workspace/tasks/project/2/task/25"]);
        const closed = tapped({ currentPreviewTaskId: -1, isTaskPreviewVisible: false });
        // Its address opens it again by itself.
        rerender({ now: closed });
        rerender({ now: tapped({}) });
        expect(links()).toHaveLength(1);
        // The person taps it again later.
        rerender({ now: closed });
        vi.advanceTimersByTime(3_000);
        rerender({ now: tapped({}) });
        expect(links()).toHaveLength(2);
    });

    it("a milestone is handed over as the task that stands for it", () => {
        const { links } = start({
            currentPreviewKind: "milestone",
            currentPreviewMilestoneId: 8,
            currentPreviewTaskId: -1,
        });
        expect(links()).toEqual(["/workspace/tasks/project/7/task/39"]);
    });

    it("a milestone whose task is in no list is known by its project's milestones", () => {
        const { links } = start(
            {
                allTasks: [],
                currentPreviewKind: "milestone",
                currentPreviewMilestoneId: 8,
                currentPreviewTaskId: -1,
            },
            true,
            { 7: [{ milestoneId: 8, projectId: 7, taskId: 40 }] }
        );
        expect(links()).toEqual(["/workspace/tasks/project/7/task/40"]);
    });

    it("a milestone that no list names does not open by itself much later", () => {
        vi.useFakeTimers();
        const unknown = tapped({
            allTasks: [],
            currentPreviewKind: "milestone",
            currentPreviewMilestoneId: 8,
            currentPreviewTaskId: -1,
        });
        const { rerender, links } = start({});
        rerender({ now: unknown });
        vi.advanceTimersByTime(1_000);
        expect(unknown.setIsTaskPreviewVisible).not.toHaveBeenCalled();
        vi.advanceTimersByTime(2_500);
        expect(unknown.setIsTaskPreviewVisible).toHaveBeenCalledWith(false);
        expect(links()).toHaveLength(1);
    });

    it("closes what opened without a task, but only once it is sure there is none", () => {
        vi.useFakeTimers();
        const none = tapped({ currentPreviewTaskId: -1 });
        const { rerender, links } = start({ currentPreviewTaskId: -1 });
        rerender({ now: none });
        vi.advanceTimersByTime(100);
        rerender({ now: tapped({}) });
        expect(links()).toHaveLength(1);
        rerender({ now: none });
        expect(none.setIsTaskPreviewVisible).not.toHaveBeenCalled();
        vi.advanceTimersByTime(600);
        expect(none.setIsTaskPreviewVisible).toHaveBeenCalledWith(false);
    });

    it("in a browser a task opens as before", () => {
        expect(start({}, false).links()).toEqual([]);
    });
});

describe("the entry", () => {
    const open = (path: string) =>
        render(
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route element={<WebPartEntry />} path="/app/*" />
                    <Route element={<Here />} path="*" />
                </Routes>
            </MemoryRouter>
        );
    const me = { id: "u1", username: "Sam", email: "s@example.com", ts_created_at: "" };
    const teams = [
        { teamId: "guest", teamName: "Other", isGuest: true },
        { teamId: "t1", teamName: "One" },
        { teamId: "t2", teamName: "Two" },
    ];
    beforeEach(() => {
        apiGet.mockImplementation(async (url: string) => ({
            data: url.startsWith("/user/me/") ? me : teams,
        }));
    });

    it("signs the page in and goes on to the note, in the app's team", async () => {
        startApp(jwt(30));
        open("/app/workspace/notes/my/12?team=t2");
        expect((await screen.findByTestId("here")).textContent).toBe("/workspace/notes/my/12");
        expect(localStorage.getItem("userId")).toBe("u1");
        expect(localStorage.getItem("teamId")).toBe("t2");
        expect(inWebPart()).toBe(true);
        expect(canBuyHere()).toBe(false);
        // The token itself is written nowhere.
        expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain("h.");
    });

    it("starts the workspace on the project of the address, not on the first one", async () => {
        startApp(jwt(30));
        localStorage.setItem("lastProjectId", "3");
        open("/app/workspace/tasks/project/12?team=t2&view=board");
        await screen.findByTestId("here");
        expect(localStorage.getItem("lastProjectId")).toBe("12");
    });

    it("leaves the project alone for an address without one", async () => {
        startApp(jwt(30));
        localStorage.setItem("lastProjectId", "3");
        open("/app/workspace/notes/my/12?team=t2");
        await screen.findByTestId("here");
        expect(localStorage.getItem("lastProjectId")).toBe("3");
    });

    it("opens what a guest was given from a team of their own", async () => {
        startApp(jwt(30));
        open("/app/workspace/notes/task/project/0/task/0/note/3?team=guest");
        await screen.findByTestId("here");
        expect(localStorage.getItem("teamId")).toBe("t1");
    });

    it.each([
        ["a team that is not theirs", "/app/workspace/notes/my/12?team=nope", jwt(30)],
        ["no token", "/app/workspace/notes/my/12?team=t1", null],
        ["a page that is not for the app", "/app/workspace/plans", jwt(30)],
    ])("offers to try again with %s", async (_what, path, token) => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        startApp(token);
        open(path);
        expect(await screen.findByRole("button")).toBeTruthy();
        expect(inWebPart()).toBe(false);
        expect(localStorage.getItem("isSigningIn")).toBeNull();
        expect(said.at(-1)).toEqual({ type: "ready" });
    });

    it("opens the account's own page for who is in no team", async () => {
        apiGet.mockImplementation(async (url: string) => ({
            data: url.startsWith("/user/me/") ? me : [],
        }));
        startApp(jwt(30));
        open("/app/workspace/account?lang=ja");
        expect((await screen.findByTestId("here")).textContent).toBe("/workspace/account");
        expect(localStorage.getItem("userId")).toBe("u1");
        expect(localStorage.getItem("teamId")).toBeNull();
        expect(inWebPart()).toBe(true);
    });

    it("opens nothing else for who is in no team", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        apiGet.mockImplementation(async (url: string) => ({
            data: url.startsWith("/user/me/") ? me : [],
        }));
        startApp(jwt(30));
        open("/app/workspace/settings?tab=account");
        expect(await screen.findByRole("button")).toBeTruthy();
        expect(localStorage.getItem("isSigningIn")).toBeNull();
    });

    it.each([
        ["dark", true],
        ["light", false],
    ])("says that it could not open in %s when the phone is", async (scheme, matches) => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        stubPhone(matches);
        startApp(null);
        open("/app/workspace/notes/my/12?team=t1");
        await screen.findByRole("alert");
        expect(document.documentElement).toHaveAttribute("data-joy-color-scheme", scheme);
    });

    it("says in the phone's dark that its own code did not arrive", async () => {
        stubPhone(true);
        render(<PublicPageLoadFailed />);
        await screen.findByRole("alert");
        expect(document.documentElement).toHaveAttribute("data-joy-color-scheme", "dark");
    });
});

describe("the guard", () => {
    let go: (to: string) => void = () => {};
    const Mover = () => {
        go = useNavigate();
        return null;
    };
    const mount = (first = "/workspace/notes/my/1", view: WebPartView = "screen") => {
        startApp("silent");
        enterWebPart(view);
        return render(
            <MemoryRouter initialEntries={[first]}>
                <WebPartGuard />
                <Mover />
                <Here />
            </MemoryRouter>
        );
    };
    const here = () => screen.getByTestId("here").textContent;

    it("stays on notes, and hands any other page to the app", async () => {
        mount();
        act(() => go("/workspace/notes/my/2"));
        expect(here()).toBe("/workspace/notes/my/2");
        expect(said).toEqual([]);
        act(() => go("/workspace/chat/dm/5?m=1"));
        await waitFor(() => expect(here()).toBe("/workspace/notes/my/2"));
        expect(said).toEqual([
            { type: "open-link", url: "http://localhost:3000/workspace/chat/dm/5?m=1" },
        ]);
    });

    it("never goes to the plans page and says nothing about it", async () => {
        mount();
        act(() => go("/workspace/plans#credit-packs"));
        await waitFor(() => expect(here()).toBe("/workspace/notes/my/1"));
        expect(said).toEqual([]);
    });

    it("asks the app to go back when the page signs out", () => {
        mount();
        act(() => go("/signin"));
        expect(said).toEqual([{ type: "close" }]);
    });

    it("closes a project that is gone in place of showing another one", () => {
        mount("/workspace/tasks/project/9", "board");
        act(() => go("/workspace/tasks/project/7"));
        expect(said).toEqual([{ type: "close" }]);
    });

    it("lets a person go to another project, and an address be put right", () => {
        const { unmount } = mount("/workspace/tasks/project/9", "project");
        fireEvent.pointerDown(document.body);
        act(() => go("/workspace/tasks/project/7/task/1"));
        unmount();
        mount("/workspace/tasks/project/0/task/5", "description");
        act(() => go("/workspace/tasks/project/9/task/5"));
        expect(said).toEqual([]);
    });

    it("opens no window itself, and gives `window.open` back", () => {
        const original = window.open;
        const { unmount } = mount();
        expect(window.open("https://example.com/a")).toBeNull();
        expect(said).toEqual([{ type: "open-link", url: "https://example.com/a" }]);
        unmount();
        expect(window.open).toBe(original);
    });

    it("hands a file to the app by the address it came from", async () => {
        mount();
        window.open(cameFrom("blob:http://localhost/1", "https://api.example.com/media/a.pdf"));
        await downloadFile("https://api.example.com/media/b.pdf", "b.pdf");
        expect(said).toEqual([
            { type: "open-link", url: "https://api.example.com/media/a.pdf" },
            { type: "open-link", url: "https://api.example.com/media/b.pdf" },
        ]);
    });

    it("ignores what is no address", () => {
        startApp("silent");
        expect(() => openInApp("http://")).not.toThrow();
        expect(said).toEqual([]);
    });
});

describe("the settings from another page", () => {
    const listen = () => {
        const heard = vi.fn();
        const hook = renderHook(() => useOpenSettingsRequest(heard));
        return { heard, ...hook };
    };
    afterEach(() => window.history.replaceState(null, "", "/"));

    it("open in the app's own screen, on the tab that was asked for", () => {
        startApp("silent");
        enterWebPart("dashboard");
        window.history.replaceState(null, "", "/workspace/tasks");
        const { heard, unmount } = listen();
        requestOpenSettings("developer");
        expect(new URL(said[0].url!).pathname).toBe("/workspace/settings");
        expect(new URL(said[0].url!).search).toBe("?tab=developer");
        expect(heard).not.toHaveBeenCalled();
        unmount();
    });

    it("change the tab when they are what the screen shows", () => {
        startApp("silent");
        enterWebPart("screen");
        window.history.replaceState(null, "", "/workspace/settings");
        const { heard, unmount } = listen();
        requestOpenSettings("spotlight");
        expect(heard).toHaveBeenCalledWith("spotlight");
        expect(said).toEqual([]);
        unmount();
    });

    it("open here in a browser", () => {
        const { heard, unmount } = listen();
        requestOpenSettings("developer");
        expect(heard).toHaveBeenCalledWith("developer");
        unmount();
    });
});

it("asks for no passkey in the app, where the system refuses it", () => {
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    expect(passkeysSupported()).toBe(true);
    startApp("silent");
    enterWebPart("screen");
    expect(passkeysSupported()).toBe(false);
    vi.unstubAllGlobals();
});

describe("no way to buy in the app", () => {
    /** The pages that sell are not drawn there at all, and the guard turns their address back. */
    const SELLERS = [
        "features/billing/",
        "services/billingApi.ts",
        "components/layout/settings/PlanUsageSection.tsx",
        "features/webPart/",
        "lp/",
        "main.tsx",
    ];
    const sources = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sources(path);
            return /\.tsx?$/.test(entry.name) ? [path] : [];
        });

    it("every other file that leads to the plans page asks `canBuyHere` first", () => {
        const root = join(__dirname, "..");
        const missing = sources(root)
            .filter((path) => {
                const name = path.slice(root.length + 1).replace(/\\/g, "/");
                if (SELLERS.some((one) => name.startsWith(one))) return false;
                const code = readFileSync(path, "utf8")
                    .replace(/\/\*[\s\S]*?\*\//g, "")
                    .replace(/^\s*\/\/.*$/gm, "");
                return (
                    /workspace\/plans|\bPLANS_PATH|CREDIT_PACKS_PATH|openBillingPortal|startCheckout/.test(
                        code
                    ) && !code.includes("canBuyHere()")
                );
            })
            .map((path) => path.slice(root.length + 1));
        expect(missing).toEqual([]);
    });

    it("every file that says to buy something asks `canBuyHere`, too", () => {
        const root = join(__dirname, "..");
        const words =
            /\b(upgrad\w*|buy|purchase|see plans|compare plans|plan & usage|core (plan )?(or|and) (above|up)|core plan)\b/i;
        const english = join(root, "i18n/locales/en");
        const keys = new Set(
            readdirSync(english).flatMap((file) =>
                [
                    ...readFileSync(join(english, file), "utf8").matchAll(
                        /(\w+):\s*"((?:[^"\\]|\\.)*)"/g
                    ),
                ]
                    .filter(([, , text]) => words.test(text))
                    .map(([, key]) => key)
            )
        );
        expect(keys.size).toBeGreaterThan(20);
        // Names that also stand for other texts, and what the phone app never shows.
        for (const shared of [
            "body",
            "description",
            "heading",
            "limitReached",
            "plan",
            "planBody",
        ])
            keys.delete(shared);
        const used = new RegExp(`\\.(${[...keys].join("|")})\\b`);
        const missing = sources(root)
            .map((path) => path.slice(root.length + 1).replace(/\\/g, "/"))
            .filter((name) => !SELLERS.some((one) => name.startsWith(one)))
            .filter((name) => !name.startsWith("i18n/") && !name.startsWith("manual/"))
            .filter((name) => {
                const code = readFileSync(join(root, name), "utf8");
                return used.test(code) && !code.includes("canBuyHere()");
            });
        expect(missing).toEqual([
            // Says what came of a payment; App.tsx leaves it out of the phone app.
            "components/layout/BillingReturnSnackbar.tsx",
            // The labels of two buttons that AgentTurn shows only where one can buy.
            "features/agentQA/agentTurnLabels.ts",
            // Folders are imported from the web app's sidebar, which the phone app never shows.
            "features/notes/common/services/runFolderImport.ts",
        ]);
    });
});
