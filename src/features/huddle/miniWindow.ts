/**
 * The small window of the call that stays on top of other tabs and apps (MIP-3961): the browser's
 * Document Picture-in-Picture, in Chrome and Edge. It is a second document of this page, so it
 * starts empty: it gets the page's styles here, and the call screens draw into it.
 */
import { useSyncExternalStore } from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { callState } from "./callStore";

type PictureInPicture = {
    requestWindow: (size: { width: number; height: number }) => Promise<Window>;
};

const SIZE = { width: 300, height: 220 };

const browserWindows = (): PictureInPicture | undefined =>
    (window as unknown as { documentPictureInPicture?: PictureInPicture })
        .documentPictureInPicture;

/** The desktop app opens no window for a page, so it is not offered there. */
export const canOpenMiniWindow = (): boolean => !window.genosDesktop && !!browserWindows();

let current: Window | null = null;
let opening = false;
let stopFollowing = () => {};
const listeners = new Set<() => void>();

const set = (next: Window | null) => {
    current = next;
    for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** The window that is open, or null. */
export const useMiniWindow = (): Window | null => useSyncExternalStore(subscribe, () => current);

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
    set(null);
};

export const closeMiniWindow = (): void => {
    const open = current;
    if (!open) return;
    forget(open);
    open.close();
};

/** Call it from a click: the browser opens nothing without one. */
export const openMiniWindow = async (title: string): Promise<void> => {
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
        next.document.title = title;
        copyStyles(next.document);
        stopFollowing = followAttributes(next.document);
        // Closed with the browser's own button: the call goes on.
        next.addEventListener("pagehide", () => forget(next), { once: true });
        set(next);
    } catch {
        toast.error(withHuddle(getMessages()).huddle.messages.miniFailed, { id: "huddle" });
    } finally {
        opening = false;
    }
};
