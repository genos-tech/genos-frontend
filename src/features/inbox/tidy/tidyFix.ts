// The buttons of a tidy report's lines (MIP-4100): one press, one fix, with Undo.
//
// Nothing is optimistic here: the server reads the task again and refuses one that changed since
// the report, so a line says "done" only once it is. The result lives here by member, task and what
// the report saw, not in a row (Virtuoso unmounts a row that scrolls away), and in this browser's
// storage, so that the result and its Undo are still there after a reload. Undo is the server's own
// signed note of what the press changed; it is good for a week.

import { authApi } from "../../../services/api";
import { writeMark, type MarkKey } from "../../genos/memory/memoryApi";
import { announceTaskChange } from "../../tasks/quickStatus/useQuickStatusChange";

export type TidyDone =
    | { kind: "status"; to: string }
    /** `place` "": taken out of what it was under. */
    | { kind: "parent"; place: string }
    | { kind: "date"; task: string; date: string; still: boolean }
    /** "Keep": the report's own answer. `remembered` false: the member's answers are not kept. */
    | { kind: "keep"; remembered: boolean; previous: MarkKey | null }
    | { kind: "same"; mode: "mark" | "link_only"; dropId: number; dropName: string };

export type TidyPhase =
    | "saving"
    | "done"
    | "undoing"
    /** Taken back: the buttons are there again, with what the task looks like now. */
    | "undone"
    | "changed"
    | "archived"
    | "members"
    | "view-only"
    | "gone"
    | "failed"
    | "undo-failed"
    | "undo-changed";

export type TidyEntry = {
    phase: TidyPhase;
    done?: TidyDone;
    undo?: string;
    /** What each task looks like after an Undo, by id: the report's own `seen` is stale then. */
    seen?: Record<string, string>;
    /** The date answers ("task.field") this person was refused: the other one stays. */
    refused?: string[];
    at: number;
};

/** The tasks a press touched, so that every surface that holds one reads it again. */
export type Touched = { taskIds: number[]; projectId: number };

const STORE = "genos.tidyFix.v1";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const KEEP = 60;

const kept = (entry: TidyEntry) =>
    entry.phase === "done" || entry.phase === "undone" || entry.phase === "undo-failed";

const read = (): Map<string, TidyEntry> => {
    try {
        const rows = JSON.parse(window.localStorage.getItem(STORE) ?? "[]") as [
            string,
            TidyEntry,
        ][];
        return new Map(rows.filter(([, e]) => kept(e) && Date.now() - e.at < KEEP_MS));
    } catch {
        return new Map(); // no storage, or not ours: nothing was kept
    }
};

let entries: Map<string, TidyEntry> | null = null;
const all = () => (entries ??= read());
const listeners = new Set<() => void>();

export const fixKey = (userId: string, taskId: number, seen: string): string =>
    `${userId}|${taskId}|${seen}`;

export const subscribeFix = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const getFix = (key: string): TidyEntry | undefined => all().get(key);

const set = (key: string, entry: Omit<TidyEntry, "at"> | null) => {
    if (entry === null) all().delete(key);
    else all().set(key, { ...entry, at: Date.now() });
    try {
        const rows = [...all()].filter(([, e]) => kept(e)).slice(-KEEP);
        window.localStorage.setItem(STORE, JSON.stringify(rows));
    } catch {
        // Full or refused: the line still says what happened until the page is left.
    }
    for (const listener of [...listeners]) listener();
};

/** Forget everything (a test). `storage` false: as after a reload. */
export const resetTidyFix = (storage = true) => {
    if (storage) window.localStorage.removeItem(STORE);
    entries = null;
};

const phaseOf = (error: unknown): TidyPhase => {
    const res = (error as { response?: { status?: number; data?: { code?: string } } } | null)
        ?.response;
    if (res?.status === 404) return "gone";
    if (res?.data?.code === "changed") return "changed";
    if (res?.data?.code === "archived") return "archived";
    if (res?.data?.code === "members_only") return "members";
    if (res?.data?.code === "view_only") return "view-only";
    return "failed";
};

const tell = ({ taskIds, projectId }: Touched) => {
    for (const taskId of taskIds) announceTaskChange(taskId, projectId);
};

const busy = (key: string) => {
    const phase = getFix(key)?.phase;
    return phase === "saving" || phase === "undoing" || phase === "done";
};

/** Press a line's button. `done` turns the server's answer into what the line then says. */
export const pressFix = async (
    accessToken: string | null,
    key: string,
    url: string,
    body: Record<string, unknown>,
    done: (data: { mode?: "mark" | "link_only"; still?: boolean }) => TidyDone,
    touched: Touched
) => {
    if (busy(key)) return; // a double tap sends once
    const api = authApi(accessToken);
    const { seen, refused = [] } = getFix(key) ?? {};
    if (!api) return set(key, { phase: "failed", seen, refused });
    set(key, { phase: "saving", seen, refused });
    try {
        const res = await api.post(url, body);
        set(key, { phase: "done", done: done(res.data), undo: res.data.undo });
        tell(touched);
    } catch (error) {
        const phase = phaseOf(error);
        const notMine = phase === "members" || phase === "view-only";
        const date = notMine && body.field ? [`${body.task_id}.${body.field}`] : [];
        set(key, { phase, seen, refused: [...refused, ...date] });
    }
};

export const undoFix = async (accessToken: string | null, key: string, touched: Touched) => {
    const now = getFix(key);
    if (!now?.undo || (now.phase !== "done" && now.phase !== "undo-failed")) return;
    const api = authApi(accessToken);
    if (!api) return;
    set(key, { ...now, phase: "undoing" });
    try {
        const res = await api.post("/task/tidy-undo/", { undo: now.undo });
        set(key, { phase: "undone", seen: res.data.seen });
        tell(touched);
    } catch (error) {
        const why = phaseOf(error);
        if (why === "changed") set(key, { ...now, phase: "undo-changed", undo: undefined });
        else if (why === "gone") set(key, { phase: "gone" });
        else set(key, { ...now, phase: "undo-failed" });
    }
};

/** "Keep": the line is answered and nothing about the task changes. It is the reports' "Not
 *  important" mark, so the next report does not ask again until the task changes; its source
 *  "tidy" keeps the task in the top items and suggestions. With the member's recording off
 *  nothing can be kept: the line says so, and is still done with. */
export const pressKeep = async (
    accessToken: string | null,
    key: string,
    teamId: string,
    taskId: number
) => {
    if (busy(key)) return;
    const seen = getFix(key)?.seen;
    set(key, { phase: "saving", seen });
    const res = await writeMark(accessToken, teamId, taskId, "not_important", "tidy");
    if (res.ok) {
        const done: TidyDone = { kind: "keep", remembered: true, previous: res.data.previous };
        set(key, { phase: "done", done, seen });
    } else if (res.reason === "recording_off") {
        set(key, {
            phase: "done",
            done: { kind: "keep", remembered: false, previous: null },
            seen,
        });
    } else set(key, { phase: res.reason === "not_found" ? "gone" : "failed", seen });
};

/** Back to the mark "Keep" replaced, or to none. */
export const undoKeep = async (
    accessToken: string | null,
    key: string,
    teamId: string,
    taskId: number
) => {
    const now = getFix(key);
    if (now?.done?.kind !== "keep" || (now.phase !== "done" && now.phase !== "undo-failed"))
        return;
    const { remembered, previous } = now.done;
    if (!remembered) return set(key, null);
    set(key, { ...now, phase: "undoing" });
    const res = await writeMark(accessToken, teamId, taskId, previous, "tidy");
    // The seen of an earlier Undo stays: the task did not change, only the answer.
    if (res.ok) set(key, now.seen ? { phase: "undone", seen: now.seen } : null);
    else set(key, { ...now, phase: "undo-failed" });
};
