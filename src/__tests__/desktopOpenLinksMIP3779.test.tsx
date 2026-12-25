/** In the Mac app, a link from another program opens in the running page (MIP-3779). */
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { opensInPage, useDesktopOpenLinks } from "../features/desktop/useDesktopOpenLinks";

type Handler = (path: string) => boolean;

/** The app's bridge: keeps the handler it was given. */
const app = () => {
    const state: { handler: Handler | null; given: number } = { handler: null, given: 0 };
    window.genosDesktop = {
        onCapture: () => () => {},
        onOpen: (handler) => {
            state.handler = handler;
            state.given += 1;
            return () => {
                if (state.handler === handler) state.handler = null;
            };
        },
    };
    return state;
};

afterEach(() => {
    delete window.genosDesktop;
    window.history.replaceState(null, "", "/");
});

describe("which links the page opens itself", () => {
    it.each([
        "/workspace",
        "/workspace/tasks/project/1/task/5795",
        "/workspace/tasks/project/1/task/5795?activity=4",
        "/workspace/notes/my/12?block=abc",
        "/workspace/chat/dm/x",
        "/workspace?settings=security",
    ])("%s", (path) => {
        expect(opensInPage(path, "/workspace/inbox")).toBe(true);
    });

    it.each([
        // Read as the page loads (MIP-3655).
        ["/workspace?linkBrowser=abc", "/workspace/inbox"],
        ["/signin", "/workspace/inbox"],
        ["/workspaces", "/workspace/inbox"],
        // Signed in, and still choosing a team.
        ["/workspace/inbox", "/jointeam"],
    ])("not %s from %s", (path, from) => {
        expect(opensInPage(path, from)).toBe(false);
    });
});

describe("the handler", () => {
    it("opens with the router, the newest of its functions, and is given once", () => {
        window.history.replaceState(null, "", "/workspace/inbox");
        const bridge = app();
        const first = vi.fn();
        const second = vi.fn();
        const { rerender } = renderHook(({ go }) => useDesktopOpenLinks(go, true), {
            initialProps: { go: first },
        });
        rerender({ go: second });

        expect(bridge.handler?.("/workspace/notes/my/12")).toBe(true);

        expect(second).toHaveBeenCalledWith("/workspace/notes/my/12");
        expect(first).not.toHaveBeenCalled();
        expect(bridge.given).toBe(1);
    });

    it("answers false for a link the app must load", () => {
        window.history.replaceState(null, "", "/workspace/inbox");
        const bridge = app();
        const go = vi.fn();
        renderHook(() => useDesktopOpenLinks(go, true));

        expect(bridge.handler?.("/workspace?linkBrowser=abc")).toBe(false);
        expect(go).not.toHaveBeenCalled();
    });

    it("is there only while a person is signed in", () => {
        const bridge = app();
        const { rerender } = renderHook(({ signedIn }) => useDesktopOpenLinks(vi.fn(), signedIn), {
            initialProps: { signedIn: false },
        });
        expect(bridge.handler).toBeNull();
        rerender({ signedIn: true });
        expect(bridge.handler).not.toBeNull();
        rerender({ signedIn: false });
        expect(bridge.handler).toBeNull();
    });

    it("does nothing in a browser, or in an app older than onOpen", () => {
        expect(() => renderHook(() => useDesktopOpenLinks(vi.fn(), true))).not.toThrow();
        window.genosDesktop = { onCapture: () => () => {} };
        expect(() => renderHook(() => useDesktopOpenLinks(vi.fn(), true))).not.toThrow();
    });
});
