/**
 * The small window of the call that stays on top of other tabs and apps (MIP-3961): the browser's
 * Document Picture-in-Picture, in Chrome and Edge. It is a second document of this page, so it
 * starts empty: it gets the page's styles here, and the call screens draw into it.
 *
 * Which window the call shows is `call.window` alone: the browser's window is open while that says
 * "mini", and closes as soon as it says anything else or the call is gone.
 */
import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { callState, patchCall, subscribeCall } from "./callStore";

type PictureInPicture = {
    requestWindow: (size: { width: number; height: number }) => Promise<Window>;
};

const SIZE = { width: 320, height: 280 };

const browserWindows = (): PictureInPicture | undefined =>
    (window as unknown as { documentPictureInPicture?: PictureInPicture })
        .documentPictureInPicture;

/** The desktop app opens no window for a page, so it is not offered there. */
export const canOpenMiniWindow = (): boolean => !window.genosDesktop && !!browserWindows();

let current: Window | null = null;
let opening = false;
let stopFollowing = () => {};

/** The browser's window while it is open, to draw into. */
export const miniWindow = (): Window | null => current;

const copyStyles = (target: Document) => {
    for (const sheet of Array.from(document.styleSheets)) {
        if (sheet.href) {
            const link = target.createElement("link");
            link.rel = "stylesheet";
            link.href = sheet.href;
            link.media = sheet.media.mediaText;
            target.head.append(link);
            continue;
        }
        const style = target.createElement("style");
        style.media = sheet.media.mediaText;
        style.textContent = Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n");
        target.head.append(style);
    }
};

/** The theme, the language and the reading direction are attributes of `<html>` and `<body>`. */
const followAttributes = (target: Document): (() => void) => {
    const pairs = [
        [document.documentElement, target.documentElement],
        [document.body, target.body],
    ] as const;
    const copy = () => {
        for (const [from, to] of pairs) {
            for (const { name } of Array.from(to.attributes)) {
                if (!from.hasAttribute(name)) to.removeAttribute(name);
            }
            for (const { name, value } of Array.from(from.attributes))
                to.setAttribute(name, value);
        }
    };
    copy();
    const observer = new MutationObserver(copy);
    for (const [from] of pairs) observer.observe(from, { attributes: true });
    return () => observer.disconnect();
};

const forget = (which: Window) => {
    if (current !== which) return;
    stopFollowing();
    current = null;
};

export const closeMiniWindow = (): void => {
    const open = current;
    if (!open) return;
    forget(open);
    open.close();
};

/** Call it from a click: the browser opens nothing without one. */
export const openMiniWindow = async (): Promise<void> => {
    const windows = browserWindows();
    if (!windows || current || opening) return;
    const channelId = callState().call?.channelId;
    opening = true;
    try {
        const next = await windows.requestWindow(SIZE);
        const call = callState().call;
        // I left, or went to another call, while the browser opened it.
        if (!call || call.channelId !== channelId || call.phase === "moved") {
            next.close();
            return;
        }
        copyStyles(next.document);
        stopFollowing = followAttributes(next.document);
        // Closed with the browser's own button: the call goes on, on the line.
        next.addEventListener(
            "pagehide",
            () => {
                if (current !== next) return;
                forget(next);
                if (callState().call?.window === "mini") patchCall({ window: "bar" });
            },
            { once: true }
        );
        current = next;
        // Only now: when the browser refuses, what was showing stays.
        patchCall({ window: "mini" });
    } catch {
        toast.error(withHuddle(getMessages()).huddle.messages.miniFailed, { id: "huddle" });
    } finally {
        opening = false;
    }
};

// The call window, the line, or the end of the call takes the mini window's place.
subscribeCall(() => {
    if (current && callState().call?.window !== "mini") closeMiniWindow();
});
