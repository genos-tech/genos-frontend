import { renderHook } from "@testing-library/react";
import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadSpecificNote } from "../features/notes/common/services/loadSpecificNote";
import { loadBriefingToday, sinceForView } from "../features/today/briefingToday";
import { askContentFirst, contentPath } from "../features/webPart/askContentFirst";
import { askWhen, isHeld, type Read } from "../features/webPart/askWhen";
import { enterWebPart, type WebPartView } from "../features/webPart/webPart";
import { authApi } from "../services/api";
import { createBootstrapAdapter, primeGet } from "../services/bootstrap/bootstrapAdapter";
import { loadInitialData } from "../services/loadInitialData";
import { handOverToken, refreshSession } from "../services/refreshSession";

// MIP-3743: a screen of the phone app asks for what it draws first, and for the rest once it is
// drawn, at the first tap or key, or never. A browser asks for everything at once, as before.

vi.mock("../db/workers/channels", () => ({
    activityChannel: { request: vi.fn(async () => {}) },
    inboxChannel: { request: vi.fn(async () => {}) },
    notesChannel: { request: vi.fn(async () => {}), start: vi.fn() },
    tasksChannel: { request: vi.fn(async () => {}) },
    usersChannel: { request: vi.fn(async () => {}) },
}));

const ALL: Read[] = [
    "projects",
    "noteLists",
    "channels",
    "live",
    "presence",
    "team",
    "mentionGroups",
    "todos",
];

const inApp = (path: string, view: WebPartView = "screen") => {
    window.history.pushState({}, "", path);
    window.ReactNativeWebView = { postMessage: () => {} };
    enterWebPart(view);
};

/** The reads that have been asked for, of all of them. */
const askAll = () => {
    const asked: Read[] = [];
    const stops = ALL.map((read) => askWhen(read, () => asked.push(read)));
    return { asked, stop: () => stops.forEach((one) => one()) };
};

const draw = () => {
    document.body.innerHTML = '<div class="bn-editor">The plan</div>';
};

beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    document.body.innerHTML = "";
});

afterEach(async () => {
    delete window.ReactNativeWebView;
    vi.useRealTimers();
    window.history.pushState({}, "", "/");
});

describe("what a screen asks for, and when", () => {
    beforeEach(() => vi.useFakeTimers());
    // Lets whatever still waits for a drawn screen go, so no test hands it to the next.
    afterEach(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
    });

    it("asks for everything at once in a browser", () => {
        window.history.pushState({}, "", "/workspace/notes/my/1");
        expect(askAll().asked).toEqual(ALL);
    });

    it("asks for nothing before a note is drawn, and no to-dos or projects then", async () => {
        inApp("/workspace/notes/my/1");
        const { asked, stop } = askAll();
        await vi.advanceTimersByTimeAsync(100);
        expect(asked).toEqual([]);

        draw();
        await vi.advanceTimersByTimeAsync(0);
        expect(asked).toEqual(["noteLists", "channels", "live", "presence", "team"]);

        window.dispatchEvent(new Event("pointerdown"));
        expect(asked.slice(5)).toEqual(["projects", "mentionGroups", "todos"]);
        stop();
    });

    it("asks at a key press too, once", () => {
        inApp("/workspace/notes/my/1");
        const run = vi.fn();
        askWhen("todos", run);
        window.dispatchEvent(new Event("keydown"));
        window.dispatchEvent(new Event("pointerdown"));
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("holds back a loader that several places start, until its time", async () => {
        window.history.pushState({}, "", "/workspace/notes/my/1");
        expect(isHeld("presence")).toBe(false);

        inApp("/workspace/notes/chat/1/abc/note/3");
        // A chat's note names its chat: its list is not held.
        expect(isHeld("channels")).toBe(false);
    });

    it("asks for a task's or a chat's note list at once: it draws the note", () => {
        inApp("/workspace/notes/chat/1/abc/note/3");
        const run = vi.fn();
        askWhen("noteLists", run);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("asks for the projects and their pictures at once on a task screen", () => {
        inApp("/workspace/tasks/project/1", "board");
        const run = vi.fn();
        askWhen("projects", run);
        askWhen("channels", run);
        expect(run).toHaveBeenCalledTimes(2);
    });

    it("has no use for the chats before a description is drawn", () => {
        inApp("/workspace/tasks/project/1/task/2", "description");
        const run = vi.fn();
        askWhen("channels", run)();
        expect(run).not.toHaveBeenCalled();
    });

    it("does not wait for ever on a screen with nothing to draw", async () => {
        inApp("/workspace/tasks/project/1", "board");
        const run = vi.fn();
        askWhen("live", run);
        await vi.advanceTimersByTimeAsync(4_999);
        expect(run).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("asks for nothing once the screen is gone", async () => {
        inApp("/workspace/notes/my/1");
        const { asked, stop } = askAll();
        stop();
        draw();
        window.dispatchEvent(new Event("pointerdown"));
        await vi.advanceTimersByTimeAsync(5_000);
        expect(asked).toEqual([]);
    });
});

describe("the read that draws the screen", () => {
    const API = "http://api.test";
    let sent: string[] = [];
    let fail = false;
    const real: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
        sent.push(axios.getUri(config).replace(API, ""));
        if (fail) throw new Error("offline");
        return { data: { n: sent.length }, status: 200, statusText: "OK", headers: {}, config };
    };
    const before = axios.defaults.adapter;
    const token = `h.${btoa(JSON.stringify({ user_id: "u1" }))}.s`;
    const myself = { userId: "u1", teamId: "t1" } as never;

    beforeEach(() => {
        sent = [];
        fail = false;
        vi.stubEnv("VITE_API_BASE_URL", `${API}/api/v2`);
        axios.defaults.adapter = createBootstrapAdapter(real);
    });
    afterEach(() => {
        axios.defaults.adapter = before;
        vi.unstubAllEnvs();
    });

    it("is asked once: the note's loader gets the early answer", async () => {
        askContentFirst({ address: "/workspace/notes/my/12", view: "screen" }, "t1", token);
        const note = await loadSpecificNote(myself, 1, 12, token);
        expect(note).toEqual({ n: 1 });
        expect(sent).toEqual(["/api/v2/note/personal/single/?team_id=t1&user_id=u1&note_id=12"]);
        // Once only: a later read is a real one.
        expect(await loadSpecificNote(myself, 1, 12, token)).toEqual({ n: 2 });
    });

    it("is asked once: the dashboard's loader gets the early answer", async () => {
        const target = { address: "/workspace/tasks", view: "dashboard" } as const;
        askContentFirst(target, "t1", token);
        await loadBriefingToday(token, "t1", sinceForView("u1", "t1"));
        expect(sent).toHaveLength(1);
    });

    it("has the address of each loader", () => {
        const path = (address: string, view: WebPartView = "screen") =>
            contentPath({ address, view }, "t1", "u1");
        const who = "team_id=t1&user_id=u1&note_id=";
        expect(path("/workspace/notes/shared/4")).toBe(`/note/personal/single/?${who}4`);
        expect(path("/workspace/notes/task/project/1/task/2/note/5")).toBe(
            `/note/task/single/?${who}5`
        );
        expect(path("/workspace/notes/chat/1/abc/note/6")).toBe(`/note/chat/single/?${who}6`);
        expect(path("/workspace/tasks/project/1/task/2", "description")).toBe(
            "/task/getTask/?team_id=t1&project_id=1&task_id=2&attachments=meta"
        );
        expect(path("/workspace/tasks?view=today", "dashboard")).toBe(
            "/briefing/today/?team_id=t1&suggested=later"
        );
        expect(path("/workspace/tasks?view=mine", "dashboard")).toBeNull();
        expect(path("/workspace/tasks/project/1", "board")).toBeNull();
        expect(path("/workspace/settings")).toBeNull();
        expect(path("/workspace/notes")).toBeNull();
    });

    it("is left to the loader when it failed, after a write, or for another token", async () => {
        const path = "/note/personal/single/?team_id=t1&user_id=u1&note_id=12";

        fail = true;
        primeGet(path, token);
        await expect(authApi(token)!.get(path)).rejects.toThrow("offline");
        expect(sent).toHaveLength(2);

        fail = false;
        sent = [];
        primeGet(path, token);
        await authApi(token)!.post("/note/personal/update/", {});
        await authApi(token)!.get(path);
        expect(sent).toHaveLength(3);

        sent = [];
        primeGet(path, token);
        await authApi("other")!.get(path);
        expect(sent).toHaveLength(2);
    });
});

describe("the loading screen of a note", () => {
    const myself = { userId: "u1", userName: "Sam", teamId: "t1", teamName: "One" } as never;
    const boot = (who: never) => {
        const setIsLoading = vi.fn();
        const hook = renderHook(
            (user: never) => loadInitialData(user, "token", setIsLoading, () => {}, false),
            { initialProps: who }
        );
        return { setIsLoading, ...hook };
    };
    const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

    it("stays until the team is known: entering it would build the screen twice", async () => {
        inApp("/workspace/notes/my/1");
        const { setIsLoading, rerender, unmount } = boot({
            userId: "u1",
            userName: "Sam",
            teamId: "",
        } as never);
        await wait();
        expect(setIsLoading).not.toHaveBeenCalled();

        rerender(myself);
        await wait();
        expect(setIsLoading).toHaveBeenCalledWith(false);
        unmount();
    });
});

describe("the token of the entry", () => {
    const tokenFor = (minutes: number) =>
        `h.${btoa(JSON.stringify({ user_id: "u1", exp: Date.now() / 1000 + minutes * 60 }))}.s`;

    const app = () => {
        const said: string[] = [];
        const answer = tokenFor(30);
        window.ReactNativeWebView = {
            postMessage: (message: string) => {
                said.push((JSON.parse(message) as { type: string }).type);
                const data = JSON.stringify({ type: "token", accessToken: answer });
                window.dispatchEvent(new MessageEvent("genos-native", { data }));
            },
        };
        enterWebPart("screen");
        return { said, answer };
    };

    it("starts the workspace without a second question to the app, once", async () => {
        const { said, answer } = app();
        const token = tokenFor(20);
        handOverToken(token);
        expect(await refreshSession()).toEqual({ kind: "ok", access: token });
        expect(said).toEqual([]);

        expect(await refreshSession()).toEqual({ kind: "ok", access: answer });
        expect(said).toEqual(["need-token"]);
    });

    it("is not used when it is about to run out", async () => {
        const { said, answer } = app();
        handOverToken(tokenFor(1));
        expect(await refreshSession()).toEqual({ kind: "ok", access: answer });
        expect(said).toEqual(["need-token"]);
    });
});
