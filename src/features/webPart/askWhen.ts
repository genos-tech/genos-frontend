/**
 * When a screen of the phone app asks the server for what it does not draw first (MIP-3743).
 *
 * A screen asks at once for what it shows. What only adds to it is asked for once it is drawn, and
 * what only a tap or typing can bring up, at the first of those. A browser asks for all of it at
 * once, as before. What no screen of the app can show (the inbox, huddles) is not asked for at all:
 * the loader itself checks `inWebPart()`.
 */
import { useEffect, useState } from "react";

import { whenDrawn } from "./tellWhenDrawn";
import { inWebPart, webPartView } from "./webPart";
import { surfaceOf } from "./webPartAddress";

export type Read =
    /** The team's projects, and the tasks of the one that is open. */
    | "projects"
    /** The lists of notes. */
    | "noteLists"
    | "channels"
    /** Live updates: both sockets, and the change tokens read again at a focus. */
    | "live"
    /** "I am here", for the others and for push. */
    | "presence"
    /** Whether the person still belongs to the team. */
    | "team"
    | "mentionGroups"
    /** Only the `#` menu shows to-dos in these screens. */
    | "todos";

type When = "now" | "drawn" | "touch";

/** How long a screen may have nothing to show before what waits for it is asked for anyway. */
const NOTHING_TO_DRAW_MS = 5_000;

const whenFor = (read: Read, pathname: string): When => {
    const surface = surfaceOf(pathname);
    const settings = surface === "/workspace/settings";
    switch (read) {
        case "projects":
            if (surface === "/workspace/tasks") return "now";
            return settings ? "drawn" : "touch";
        case "noteLists":
            // A task's note and a chat's note are drawn from their list's row.
            return /^\/workspace\/notes\/(task|chat)\//.test(pathname) ? "now" : "drawn";
        case "channels":
            // A chat's note names its chat, and the task screens draw the projects' pictures,
            // which are their chats'.
            if (/^\/workspace\/notes\/chat\//.test(pathname)) return "now";
            return surface === "/workspace/tasks" && webPartView() !== "description"
                ? "now"
                : "drawn";
        case "mentionGroups":
            // A tab of the settings lists them.
            return settings ? "drawn" : "touch";
        case "todos":
            return "touch";
        default:
            return "drawn";
    }
};

const isNow = (read: Read): boolean =>
    !inWebPart() || whenFor(read, window.location.pathname) === "now";

const TOUCHES = ["pointerdown", "keydown"] as const;

/** Who waits for the screen to be drawn: one watch for all of them. */
let waiting: Set<() => void> | null = null;

const runWaiting = () => {
    const all = waiting;
    waiting = null;
    all?.forEach((run) => run());
};

/** Runs `run` once the screen is drawn, or when it has had nothing to draw for a while. */
const afterDrawn = (run: () => void): (() => void) => {
    if (waiting) waiting.add(run);
    else {
        waiting = new Set([run]);
        whenDrawn(runWaiting, NOTHING_TO_DRAW_MS, runWaiting);
    }
    return () => waiting?.delete(run);
};

/** What has had its time on this page. */
const reached = new Set<Read>();

/**
 * True while `read` still waits for its time: for a loader that several places start, so that
 * none of them asks the server early. In a browser, never.
 */
export const isHeld = (read: Read): boolean => !isNow(read) && !reached.has(read);

/** Runs `run` when its time has come: in a browser, now. Returns how to stop waiting. */
export const askWhen = (read: Read, run: () => void): (() => void) => {
    if (isNow(read)) {
        run();
        return () => {};
    }
    const when = whenFor(read, window.location.pathname);
    let stopWaiting = () => {};
    let done = false;
    const stop = () => {
        done = true;
        stopWaiting();
        TOUCHES.forEach((name) => window.removeEventListener(name, go, true));
    };
    const go = () => {
        if (done) return;
        stop();
        reached.add(read);
        run();
    };
    TOUCHES.forEach((name) => window.addEventListener(name, go, true));
    if (when === "drawn") stopWaiting = afterDrawn(go);
    return stop;
};

/** `askWhen` for an effect that runs on its own keys: true once the time has come, for good. */
export const useAskWhen = (read: Read): boolean => {
    const [ready, setReady] = useState(() => isNow(read));
    useEffect(() => {
        if (ready) return;
        return askWhen(read, () => setReady(true));
    }, [ready, read]);
    return ready;
};
