import { useSyncExternalStore } from "react";

import type { ReportItem } from "./safetyApi";

/** The kind of thing, as the person sees it: it picks the words. */
export type ReportSubject = "message" | "comment" | "note" | "person" | "answer";

export type ReportTarget = {
    subject: ReportSubject;
    item: ReportItem;
    /** Who wrote it, when we know: offered to block with the same tap. */
    person?: { userId: string; userName: string };
    /** What the reader sees on screen, shown back so they know they picked the right one. */
    quote?: { tsSent?: string; body: string | readonly unknown[] };
    /** The layer of the dialog the menu sits in. */
    hostZIndex?: number;
};

/**
 * The one report on screen. A store with one host in App, not state in each menu: a message's
 * toolbar is gone as soon as the pointer leaves the message, and the dialog must outlive it.
 */
let current: ReportTarget | null = null;
const listeners = new Set<() => void>();

const set = (next: ReportTarget | null) => {
    current = next;
    listeners.forEach((fn) => fn());
};

export const openReport = (target: ReportTarget) => set(target);
export const closeReport = () => set(null);

const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
};

export const useReportTarget = (): ReportTarget | null =>
    useSyncExternalStore(subscribe, () => current);
