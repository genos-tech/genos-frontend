/**
 * A sign-out in one tab signs the other tabs of the browser out (MIP-3664). The tab under test is
 * always the OTHER one: it hears of the sign-out from the browser's storage.
 */

import { useEffect, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../context/authState";
import { initDB } from "../db/config";
import { closeLocalCache } from "../db/localCacheGate";
import { DatabaseUtils } from "../db/utils/database";
import { AuthGuard, GuestGuard } from "../features/admin/authGuard";
import {
    keepUnsavedBody,
    UNSAVED_TASK_BODY_PREFIX,
} from "../features/tasks/services/unsavedTaskBody";
import { refreshSession } from "../services/refreshSession";
import { readDraft, writeDraft } from "../utils/editorDraftStorage";

import "fake-indexeddb/auto";

vi.mock("../services/refreshSession", () => ({ refreshSession: vi.fn() }));
vi.mock("../services/analytics", () => ({ analytics: { reset: vi.fn() } }));
vi.mock("../services/privateProfileStore", async (original) => ({
    ...(await original<typeof import("../services/privateProfileStore")>()),
    ensurePrivateProfile: vi.fn().mockResolvedValue({}),
}));

const refresh = vi.mocked(refreshSession);
const wipe = vi.spyOn(DatabaseUtils, "wipeLocalCache");
const fetchSpy = vi.fn();

const leaving = vi.fn();
let auth: ReturnType<typeof useAuth>;

/** Stands in for the workspace: a field saved on blur, and a save made as the page is left. */
const Workspace = () => {
    const { accessToken } = useAuth();
    const [title, setTitle] = useState("");
    const [saved, setSaved] = useState("");
    useEffect(() => {
        if (saved) leaving(`title:${saved}`);
    }, [saved]);
    useEffect(
        () => () => {
            keepUnsavedBody("u1", 1, [{ type: "paragraph", content: "words" }], "base");
            leaving("unmount");
        },
        []
    );
    return (
        <>
            <p>workspace {accessToken}</p>
            <input
                aria-label="title"
                value={title}
                onBlur={() => setSaved(title)}
                onChange={(e) => setTitle(e.target.value)}
            />
        </>
    );
};
const Probe = () => {
    auth = useAuth();
    return null;
};

const openTab = async (path: string) => {
    window.history.pushState({}, "", path);
    render(
        <BrowserRouter>
            <AuthProvider>
                <Probe />
                <Routes>
                    <Route element={<GuestGuard />}>
                        <Route element={<input aria-label="email" />} path="/signin" />
                        <Route element={<input aria-label="name" />} path="/signup" />
                    </Route>
                    <Route element={<p>invite</p>} path="/accept-invite" />
                    <Route element={<p>app question</p>} path="/oauth/app" />
                    <Route element={<AuthGuard />}>
                        <Route element={<p>teams</p>} path="/jointeam" />
                        <Route element={<Workspace />} path="/workspace/*" />
                    </Route>
                    <Route element={<p>not found</p>} path="*" />
                </Routes>
            </AuthProvider>
        </BrowserRouter>
    );
    await act(async () => {});
};

/** What the first tab's sign-out leaves in the shared storage. */
const storageOfASignOut = () => {
    for (const key of ["isSigningIn", "userName", "teamId", "teamName"])
        localStorage.setItem(key, "");
};
const hear = async (key: string | null, newValue: string | null) => {
    await act(async () => {
        window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
    });
};
const signOutInFirstTab = async () => {
    storageOfASignOut();
    await hear("isSigningIn", "");
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchSpy);
    refresh.mockResolvedValue({ kind: "ok", access: "token-1" });
    localStorage.setItem("isSigningIn", "yes");
    localStorage.setItem("userId", "u1");
    localStorage.setItem("userName", "Ada");
    localStorage.setItem("teamId", "team-1");
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("signed out in another tab", () => {
    it.each(["/workspace/tasks", "/jointeam"])("%s goes to the sign-in page", async (path) => {
        await openTab(path);
        expect(auth.accessToken).toBe("token-1");
        await signOutInFirstTab();
        expect(window.location.pathname).toBe("/signin");
        expect(await screen.findByLabelText("email")).toBeTruthy();
        expect(auth.accessToken).toBeNull();
    });

    it("cleans up as a sign-out here would, without a request of its own", async () => {
        await openTab("/workspace/tasks");
        refresh.mockClear();
        // Written by this tab after the first one had already swept the storage.
        writeDraft("chat:1", [{ type: "paragraph" }]);
        localStorage.setItem("spotlight:session:v1:team-1", "{}");
        localStorage.setItem("signInEmail", "ada@example.com");
        localStorage.setItem("pendingInviteToken", "invite");
        await signOutInFirstTab();
        expect(readDraft("chat:1")).toBeNull();
        expect(localStorage.getItem("spotlight:session:v1:team-1")).toBeNull();
        expect(localStorage.getItem("userName")).toBe("");
        expect(wipe).toHaveBeenCalledTimes(1);
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(refresh).not.toHaveBeenCalled();
        // What a sign-out keeps stays.
        expect(localStorage.getItem("userId")).toBe("u1");
        expect(localStorage.getItem("signInEmail")).toBe("ada@example.com");
        expect(localStorage.getItem("pendingInviteToken")).toBe("invite");
    });

    it("lets a field and the page save what was typed, and writes none of it to storage", async () => {
        await openTab("/workspace/tasks");
        const field = screen.getByLabelText("title");
        field.focus();
        fireEvent.change(field, { target: { value: "New title" } });
        await signOutInFirstTab();
        expect(leaving.mock.calls.flat()).toEqual(["title:New title", "unmount"]);
        const kept = Object.keys(localStorage).filter((k) =>
            k.startsWith(UNSAVED_TASK_BODY_PREFIX)
        );
        expect(kept).toEqual([]);
    });

    it("takes no answer to a cache load that was on its way", async () => {
        await openTab("/workspace/tasks");
        const opening = initDB();
        const refused = expect(opening).rejects.toThrow();
        await signOutInFirstTab();
        await refused;
        await expect(initDB()).rejects.toThrow();
        // The next sign-in in this tab has its cache back.
        act(() => auth.setAccessToken("token-2"));
        (await initDB()).close();
    });

    it("a page still loading its session ends signed out, whatever the answer is", async () => {
        for (const late of [
            { kind: "ok", access: "late" },
            { kind: "unauthenticated" },
        ] as const) {
            cleanup();
            wipe.mockClear();
            localStorage.setItem("isSigningIn", "yes");
            let answer: (r: Awaited<ReturnType<typeof refreshSession>>) => void = () => {};
            refresh.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
            await openTab("/workspace/tasks");
            await signOutInFirstTab();
            expect(window.location.pathname).toBe("/signin");
            // Somebody signs in again in the first tab before the answer.
            localStorage.setItem("isSigningIn", "yes");
            localStorage.setItem("userName", "Grace");
            await act(async () => answer(late));
            expect(auth.accessToken).toBeNull();
            expect(wipe).toHaveBeenCalledTimes(1);
            expect(localStorage.getItem("userName")).toBe("Grace");
        }
    });

    it("notices it on return from the browser's back/forward cache, which hears no events", async () => {
        await openTab("/workspace/tasks");
        storageOfASignOut();
        const back = new Event("pageshow");
        Object.defineProperty(back, "persisted", { value: true });
        await act(async () => void window.dispatchEvent(back));
        expect(window.location.pathname).toBe("/signin");
    });

    it("starts afresh when the workspace is opened again after a sign-in in the first tab", async () => {
        await openTab("/workspace/tasks");
        await signOutInFirstTab();
        localStorage.setItem("isSigningIn", "yes");
        const reload = vi.fn();
        const { origin } = window.location;
        const pathname = "/workspace/tasks";
        vi.stubGlobal("location", { origin, href: origin + pathname, pathname, reload });
        await act(async () => {
            window.history.pushState({}, "", "/workspace/tasks");
            window.dispatchEvent(new PopStateEvent("popstate"));
        });
        expect(reload).toHaveBeenCalledTimes(1);
        expect(screen.queryByText(/workspace/)).toBeNull();
    });
});

it("signed out here, and signed in again from another tab: a renewed session has its cache back", async () => {
    await openTab("/signup");
    act(() => auth.setAccessToken(null));
    closeLocalCache();
    await expect(initDB()).rejects.toThrow("Signed out");

    localStorage.setItem("isSigningIn", "yes");
    cleanup();
    await openTab("/workspace");
    expect(screen.getByText("workspace token-1")).toBeInTheDocument();
    (await initDB()).close();
});

describe("pages a signed-out person may be on", () => {
    it.each([
        ["/signin", "email"],
        ["/signup", "name"],
    ])("%s stays, with what was typed", async (path, label) => {
        localStorage.setItem("isSigningIn", "");
        await openTab(path);
        fireEvent.change(screen.getByLabelText(label), { target: { value: "typed" } });
        screen.getByLabelText(label).focus();
        await signOutInFirstTab();
        expect(window.location.pathname).toBe(path);
        expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe("typed");
        expect(document.activeElement).toBe(screen.getByLabelText(label));
    });

    it.each([
        ["/accept-invite", "invite"],
        ["/oauth/app", "app question"],
        ["/some-old-link", "not found"],
    ])("%s stays, and asks for no session", async (path, text) => {
        await openTab(path);
        act(() => auth.setAccessToken("token-1"));
        refresh.mockClear();
        await signOutInFirstTab();
        expect(window.location.pathname).toBe(path);
        expect(screen.getByText(text)).toBeTruthy();
        expect(auth.accessToken).toBeNull();
        expect(refresh).not.toHaveBeenCalled();
    });
});

describe("what only looks like a sign-out changes nothing", () => {
    const stillHere = () => {
        expect(screen.getByText("workspace token-1")).toBeTruthy();
        expect(window.location.pathname).toBe("/workspace/tasks");
        expect(leaving).not.toHaveBeenCalled();
        expect(wipe).not.toHaveBeenCalled();
    };

    it("a team switch, a sign-in, and other keys", async () => {
        await openTab("/workspace/tasks");
        localStorage.setItem("teamId", "team-2");
        await hear("teamId", "team-2");
        await hear("isSigningIn", "yes");
        await hear("userName", "");
        stillHere();
    });

    it("a sign-in that replaces the session: all storage cleared, or the flag removed", async () => {
        await openTab("/workspace/tasks");
        localStorage.clear();
        await hear(null, null);
        await hear("isSigningIn", null);
        stillHere();
    });

    it("a sign-out already followed by a new sign-in: the new session's storage is left alone", async () => {
        await openTab("/workspace/tasks");
        writeDraft("chat:1", [{ type: "paragraph" }]);
        // The event arrives late: this tab was asleep.
        await hear("isSigningIn", "");
        stillHere();
        expect(readDraft("chat:1")).not.toBeNull();
    });
});
