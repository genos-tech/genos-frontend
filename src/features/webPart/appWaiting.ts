/**
 * The phone app's one waiting look, "Taking shape": the outline of the screen being opened. The app
 * draws the same numbers while the web view is covered (`shared/loading-shape.ts` in genos-mobile),
 * so nothing moves when this page takes over. Change both.
 */
import { inAppWebMode, inWebPart, webPartView } from "./webPart";
import { readWebPartAddress } from "./webPartAddress";

/** A part of the width of the outline, or pixels. A `space` is room with nothing in it. */
export type Width = number | `${number}%`;
export type Piece = Width | { space: Width };

export interface Line {
    height: number;
    radius: number;
    /** The room under the line. */
    after: number;
    pieces: readonly Piece[];
}

/** A line of text, round at its ends. */
const text = (width: Width, after = 14, height = 14): Line => ({
    height,
    radius: height / 2,
    after,
    pieces: [width],
});

const line = (height: number, radius: number, after: number, ...pieces: Piece[]): Line => ({
    height,
    radius,
    after,
    pieces,
});

const times = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value);

/** Two columns of a board, the second one only peeking in. */
const card = line(88, 12, 12, "74%", "22%");

export const LOADING_SHAPES = {
    note: [
        text("66%", 22, 26),
        text("100%"),
        text("92%"),
        text("74%", 36),
        line(112, 12, 26, "100%"),
        text("96%"),
        text("58%"),
    ],
    description: [
        text("100%"),
        text("92%"),
        text("74%", 30),
        ...["62%", "78%", "54%"].map((width) => line(16, 4, 16, 16, width as Width)),
        text("88%"),
        text("52%"),
    ],
    board: [line(18, 9, 16, "34%", { space: "40%" }, "18%"), ...times(3, card)],
    project: [
        text("40%", 18, 22),
        line(30, 15, 20, 72, 72, 72),
        ...["74%", "58%", "82%", "64%", "70%", "52%"].map((width) =>
            line(22, 11, 22, 22, width as Width)
        ),
    ],
    dashboard: [
        line(64, 12, 10, "48%", "48%"),
        line(64, 12, 26, "48%", "48%"),
        text("36%", 18, 18),
        ...["72%", "60%", "80%", "56%"].map((width) => line(18, 4, 18, 18, width as Width)),
    ],
    settings: [
        text("28%", 12),
        ...times(2, line(44, 12, 2, "100%")),
        line(44, 12, 24, "100%"),
        text("34%", 12, 14),
        ...times(3, line(44, 12, 2, "100%")),
    ],
} satisfies Record<string, readonly Line[]>;

export type LoadingShape = keyof typeof LOADING_SHAPES;

/**
 * Puts the motions of `root` where the clock says they stand. The app's cover counts from the clock
 * too, so the light does not jump when it lifts. Counting from the first paint would not do: a busy
 * page gets there late.
 */
export const keepTime = (root: Element | null): void => {
    for (const motion of root?.getAnimations?.({ subtree: true }) ?? []) {
        const period = Number(motion.effect?.getTiming().duration);
        if (period > 0) motion.startTime = performance.now() - (Date.now() % period);
    }
};

/** The outline for the screen of the app that this page is. */
export const appShape = (): LoadingShape => {
    const { pathname, search, hash } = window.location;
    // Before the entry has run, only the address says which screen it is.
    const view = inWebPart() ? webPartView() : readWebPartAddress(pathname, search, hash)?.view;
    if (view && view !== "screen") return view;
    return pathname.includes("/workspace/settings") ? "settings" : "note";
};

/** No wait for this long: the screen's first load is over, with something to show or not. */
export const SETTLED_MS = 1_000;

let waits = 0;
let settled = false;
let settling: number | undefined;

/** Said by each `AppWaiting` as it comes. Returns how it says that it has gone. */
export const waitStarted = (): (() => void) => {
    waits += 1;
    window.clearTimeout(settling);
    return () => {
        waits -= 1;
        if (waits === 0) settling = window.setTimeout(() => (settled = true), SETTLED_MS);
    };
};

/** The screen was left: the next one waits as the app does. */
export const startOver = (): void => {
    window.clearTimeout(settling);
    settled = false;
};

/**
 * Whether a wait should look like the app's own: inside the phone app, and only during the first
 * load of the screen. A later wait, for a part of a screen in use, stays as in a browser.
 */
export const waitsLikeApp = (): boolean => !settled && inAppWebMode();
