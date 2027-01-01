/**
 * MIP-3878: inside the phone app a screen waits with the app's own look, and only until its first
 * content. In a browser nothing changes.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RouteLoadingFallback } from "../components/ui/misc/RouteLoadingFallback";
import { TodaySkeleton } from "../features/today/TodaySkeleton";
import { tellWhenDrawn } from "../features/webPart/tellWhenDrawn";
import { appShape, keepTime, LOADING_SHAPES } from "../features/webPart/waitingShape";
import { SETTLED_MS, startOver, waitsLikeApp } from "../features/webPart/waitingState";
import { enterWebPart, type WebPartView } from "../features/webPart/webPart";
import { I18nProvider } from "../i18n";

const at = (address: string) => window.history.replaceState(null, "", address);

const inApp = (view: WebPartView, address = "/workspace/tasks") => {
    window.ReactNativeWebView = { postMessage: () => {} };
    enterWebPart(view);
    at(address);
};

const shown = (node: React.ReactNode) => render(<I18nProvider>{node}</I18nProvider>);

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    startOver();
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
    sessionStorage.clear();
    document.body.innerHTML = "";
    at("/");
});

describe("the outline is the screen's", () => {
    it.each([
        ["/app/workspace/notes/my/1?team=t1", "note"],
        ["/app/workspace/tasks/project/1/task/2?team=t1&view=description", "description"],
        ["/app/workspace/tasks/project/1?team=t1&view=board", "board"],
        ["/app/workspace/tasks/project/1?team=t1", "project"],
        ["/app/workspace/tasks?team=t1&view=today", "dashboard"],
        ["/app/workspace/settings?team=t1&tab=account", "settings"],
    ])("%s before the entry has run: %s", (address, shape) => {
        window.ReactNativeWebView = { postMessage: () => {} };
        at(address);
        expect(appShape()).toBe(shape);
    });

    it.each<[WebPartView, string, string]>([
        ["board", "/workspace/tasks/project/1", "board"],
        ["screen", "/workspace/settings", "settings"],
        ["screen", "/workspace/notes/my/1", "note"],
    ])("the %s view at %s: %s", (view, address, shape) => {
        inApp(view, address);
        expect(appShape()).toBe(shape);
    });

    it("ends above the mark, which stands at 74% of a small phone's height", () => {
        for (const lines of Object.values(LOADING_SHAPES)) {
            const height = lines.reduce((sum, line) => sum + line.height + line.after, 18);
            expect(height).toBeLessThanOrEqual(410);
        }
    });
});

describe("the motions", () => {
    afterEach(() => vi.restoreAllMocks());

    it("stand where the clock says, however late the page painted them", () => {
        vi.spyOn(Date, "now").mockReturnValue(1_800_000_001_000);
        vi.spyOn(performance, "now").mockReturnValue(5_000);
        const motion = { startTime: 0, effect: { getTiming: () => ({ duration: 1_500 }) } };
        const root = { getAnimations: () => [motion] } as unknown as Element;
        keepTime(root);
        expect(motion.startTime).toBe(5_000 - (1_800_000_001_000 % 1_500));
    });

    it("are left alone where the browser cannot say what moves", () => {
        expect(() => keepTime(document.createElement("div"))).not.toThrow();
    });
});

describe("when it is used", () => {
    it("is not used in a browser", () => {
        at("/workspace/tasks");
        shown(<TodaySkeleton label="Loading today" />);
        expect(waitsLikeApp()).toBe(false);
        expect(screen.getByTestId("today-skeleton")).toBeInTheDocument();
    });

    it("takes the place of a loading state in the app, and says that it is loading", () => {
        inApp("dashboard");
        const { container } = shown(<TodaySkeleton label="Loading today" />);
        expect(screen.getByRole("status", { name: "Loading today" })).toHaveAttribute(
            "data-app-waiting",
            "dashboard"
        );
        expect(screen.queryByTestId("today-skeleton")).not.toBeInTheDocument();
        expect(container.querySelector("img.app-waiting-mark")).not.toBeNull();
    });

    it("covers the screen while the code of the screen is fetched", () => {
        inApp("board", "/workspace/tasks/project/1");
        shown(<RouteLoadingFallback />);
        expect(screen.getByRole("status")).toHaveAttribute("data-app-waiting", "board");
    });

    it("is over once the first load has settled, even with nothing to show", () => {
        vi.useFakeTimers();
        inApp("board", "/workspace/tasks/project/1");
        const leave = tellWhenDrawn();
        shown(<RouteLoadingFallback />).unmount();
        vi.advanceTimersByTime(SETTLED_MS);
        expect(waitsLikeApp()).toBe(false);
        leave();
        expect(waitsLikeApp()).toBe(true);
    });

    it("goes on when one wait follows another", () => {
        vi.useFakeTimers();
        inApp("dashboard");
        shown(<RouteLoadingFallback />).unmount();
        vi.advanceTimersByTime(SETTLED_MS / 2);
        shown(<TodaySkeleton label="Loading today" />);
        vi.advanceTimersByTime(SETTLED_MS);
        expect(waitsLikeApp()).toBe(true);
    });

    it("goes on while the frame of an HTML note is still covered", () => {
        vi.useFakeTimers();
        inApp("screen", "/workspace/notes/my/1");
        shown(<RouteLoadingFallback />);
        document.body.insertAdjacentHTML("beforeend", '<iframe referrerpolicy="no-referrer">');
        const leave = tellWhenDrawn();
        vi.advanceTimersByTime(SETTLED_MS);
        expect(waitsLikeApp()).toBe(true);
        leave();
    });
});
