/**
 * The task description words this browser could not be sure it saved (MIP-2455): the page was
 * reloaded or closed, or the save made while leaving the task failed. The words are in the editor
 * (the collab document) but not in the stored task, and nothing noticed on the next open.
 *
 * A record is written only at those moments and holds the text typed here and `bases`: the stored
 * bodies it can be on top of (the one it was typed on, and any save of ours still in flight, which
 * may or may not arrive). On the next open the text is saved ONLY IF the server still holds one of
 * them. Anything else means someone wrote since (a teammate, an API or AI-app write, another
 * device), and theirs is never overwritten. The repair sends the body alone.
 */
import { PartialBlock } from "@blocknote/core";
import { Socket } from "socket.io-client";

import { authApi } from "../../../services/api";
import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { isRetryableSaveError } from "./isRetryableSaveError";
import { loadSpecificTask } from "./loadSpecificTask";

// Swept on sign-out (`signOutLeftovers`).
export const UNSAVED_TASK_BODY_PREFIX = "genos.unsavedTaskBody.v1.";

// Old text brought back after this long would surprise more than it would help.
const KEEP_FOR_MS = 7 * 24 * 60 * 60 * 1000;

type UnsavedBody = { body: PartialBlock[]; bases: string[]; at: number };

const keyOf = (userId: string, taskId: number) => `${UNSAVED_TASK_BODY_PREFIX}${userId}.${taskId}`;

/** The same text for the same body, whatever order the database gives the keys back in. */
export const bodyFingerprint = (body: unknown): string =>
    JSON.stringify(body ?? [], (_key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(
                  Object.keys(value)
                      .sort()
                      .map((k) => [k, (value as Record<string, unknown>)[k]])
              )
            : value
    );

// ------------------------------------------------------------ the record --

// Bumped by the sign-out sweep, in storage so that other tabs see it too. A preview that unmounts
// (or a tab that closes) after a sign-out must not write the text back.
const SIGN_OUT_MARK = "genos.unsavedTaskBody.signOuts";
const signOutMark = (): string => {
    try {
        return localStorage.getItem(SIGN_OUT_MARK) ?? "";
    } catch {
        return "";
    }
};
let sessionMark: string | null = signOutMark();
const signedOut = () => signOutMark() !== sessionMark;
/** True after a sign-out: nothing may be written back. Also read by `unsavedNoteBody`. */
export const isKeepingStopped = (): boolean => signedOut();
export const stopKeepingUnsavedBodies = () => {
    try {
        localStorage.setItem(SIGN_OUT_MARK, String(Date.now() + Math.random()));
    } catch {
        // Without storage there is nothing to keep either.
    }
};
/** As above for this tab alone. Signed out from another tab, it must not touch the shared mark:
 *  somebody may have signed in again there already (MIP-3664). */
export const stopKeepingUnsavedBodiesHere = () => {
    sessionMark = null;
};
export const resumeKeepingUnsavedBodies = () => {
    sessionMark = signOutMark();
};

const read = (userId: string, taskId: number): UnsavedBody | null => {
    try {
        const raw = localStorage.getItem(keyOf(userId, taskId));
        if (!raw) return null;
        const record = JSON.parse(raw) as UnsavedBody;
        if (Date.now() - record.at <= KEEP_FOR_MS) return record;
        localStorage.removeItem(keyOf(userId, taskId));
        return null;
    } catch {
        return null;
    }
};

const write = (userId: string, taskId: number, record: UnsavedBody | null) => {
    try {
        if (record) localStorage.setItem(keyOf(userId, taskId), JSON.stringify(record));
        else localStorage.removeItem(keyOf(userId, taskId));
    } catch {
        // Storage full or unavailable: the repair is a safety net, never a requirement.
    }
};

// ------------------------------------------------------ saves on the way --

const saves = new Map<
    number,
    { inFlight: string[]; lastStartedAt: number; waiting: (() => void)[] }
>();
const savesOf = (taskId: number) => {
    let entry = saves.get(taskId);
    if (!entry) saves.set(taskId, (entry = { inFlight: [], lastStartedAt: 0, waiting: [] }));
    return entry;
};

/** A save of this task's body is going out. Call the result when its request is over. */
export const trackTaskBodySave = (taskId: number, body: PartialBlock[]): (() => void) => {
    const entry = savesOf(taskId);
    const sent = bodyFingerprint(body);
    entry.inFlight.push(sent);
    entry.lastStartedAt = Date.now();
    return () => {
        const at = entry.inFlight.indexOf(sent);
        if (at !== -1) entry.inFlight.splice(at, 1);
        // In the order they asked: the first one sends, and the next then waits for it.
        if (!entry.inFlight.length) entry.waiting.splice(0).forEach((go) => go());
    };
};

// A request that never answers must not stop every later save (as for notes).
const EARLIER_SAVE_WAIT_MS = 30_000;

/** True while a save of this task's body is on its way. A second one now could overtake it,
 *  and the older text landing last is what the task would keep. Not for a repair: a save made
 *  meanwhile waits for it (`unsavedBodyRepairOf`). */
export const isTaskBodySaveInFlight = (taskId: number): boolean => {
    if (repairing.has(taskId)) return false;
    const entry = saves.get(taskId);
    return !!entry?.inFlight.length && Date.now() - entry.lastStartedAt < EARLIER_SAVE_WAIT_MS;
};

/** For the save made while leaving a task: resolves when the saves on their way are over (or
 *  have taken too long), so that it does not overtake them. `undefined` when there are none.
 *  Ask again after it: another one that waited may have set out first. */
export const earlierTaskBodySave = (taskId: number): Promise<void> | undefined => {
    if (!isTaskBodySaveInFlight(taskId)) return undefined;
    const entry = savesOf(taskId);
    return new Promise((resolve) => {
        const go = () => {
            clearTimeout(timer);
            resolve();
        };
        const left = entry.lastStartedAt + EARLIER_SAVE_WAIT_MS - Date.now();
        const timer = setTimeout(go, left);
        entry.waiting.push(go);
    });
};

const queued = new Map<number, Promise<void>>();
/** The last save of this task that is waiting its turn: a save made after it waits for it. */
export const queuedTaskBodySaveOf = (taskId: number): Promise<void> | undefined =>
    queued.get(taskId);

/** A save of this task is about to wait. Call the result when its request is over. */
export const queueTaskBodySave = (taskId: number): (() => void) => {
    let over = () => {};
    const turn = new Promise<void>((resolve) => {
        // Its own wait and a request that never answers, at the longest.
        const timer = setTimeout(() => over(), 2 * EARLIER_SAVE_WAIT_MS);
        over = () => {
            clearTimeout(timer);
            if (queued.get(taskId) === turn) queued.delete(taskId);
            resolve();
        };
    });
    queued.set(taskId, turn);
    return () => over();
};

const repairing = new Map<number, Promise<unknown>>();
/** A repair of this task on its way: a save made now must follow it, or the older text could
 *  land last. */
export const unsavedBodyRepairOf = (taskId: number): Promise<unknown> | undefined =>
    repairing.get(taskId);

/** What a page reload loses: which saves and repairs are on their way. For tests. */
export const forgetTaskBodySaves = () => {
    saves.clear();
    queued.clear();
    repairing.clear();
};

export const keepUnsavedBody = (
    userId: string,
    taskId: number,
    body: PartialBlock[],
    base: string
) => {
    if (signedOut()) return;
    write(userId, taskId, { body, bases: [base, ...savesOf(taskId).inFlight], at: Date.now() });
};

/** The editor and the stored task are known to agree: nothing is left to repair. */
export const forgetUnsavedBody = (userId: string, taskId: number) => write(userId, taskId, null);

/**
 * A save of this task's body is over: `stored`, or refused for good. `startedAt` is when that save
 * took the text; `typed`, that the person had typed in the editor it came from.
 */
export const settleUnsavedBody = (
    userId: string,
    taskId: number,
    sent: PartialBlock[],
    { stored, startedAt, typed }: { stored: boolean; startedAt: number; typed?: boolean }
) => {
    const record = read(userId, taskId);
    // A refusal stored nothing (and may be about another field): the words stay kept.
    if (!record || !stored) return;
    const fingerprint = bodyFingerprint(sent);
    if (fingerprint === bodyFingerprint(record.body)) {
        write(userId, taskId, null);
        return;
    }
    // Words kept after that save set out are newer than it: still unsaved, now on top of it.
    if (record.at > startedAt) write(userId, taskId, { ...record, bases: [fingerprint] });
    // A later save that only restates what was stored (a status change made before the editor
    // had the words) says nothing about them. One the person typed in, or with other text, is
    // newer than they are: also when it goes back to the old text.
    else if (typed || !record.bases.includes(fingerprint)) write(userId, taskId, null);
};

// ------------------------------------------------------------ the repair --

export type RepairedBody = { stored: PartialBlock[]; bases: string[] };

const emitMentions = (
    socket: Socket | null,
    task: TaskProps,
    data: {
        task?: { ts_updated_at?: string };
        newly_mentioned_user_ids?: string[];
        all_mentioned_user_ids?: string[];
        removed_user_ids?: string[];
    }
) => {
    const newly = data.newly_mentioned_user_ids ?? [];
    const removed = data.removed_user_ids ?? [];
    if (!socket || (newly.length === 0 && removed.length === 0)) return;
    socket.emit("task_body_mention", {
        task_id: task.id,
        task_title: task.title,
        project_id: task.project?.projectId,
        project_name: task.project?.projectName,
        display_id: task.displayId,
        ts_mentioned_at: data.task?.ts_updated_at,
        newly_mentioned_user_ids: newly,
        all_mentioned_user_ids: data.all_mentioned_user_ids ?? newly,
        removed_user_ids: removed,
    });
};

/**
 * Saves what a record holds, if that is still safe. Resolves with what it stored, else `null`.
 * `isSuperseded`: the person has typed in the open preview meanwhile, so its own autosave is the
 * newer one.
 */
export const repairUnsavedTaskBody = async ({
    myself,
    taskId,
    projectId,
    accessToken,
    socket,
    isSuperseded,
}: {
    myself: UserProps;
    taskId: number;
    projectId: number;
    accessToken: string | null;
    socket: Socket | null;
    isSuperseded: () => boolean;
}): Promise<RepairedBody | null> => {
    const record = read(myself.userId, taskId);
    const api = authApi(accessToken);
    if (!record || !api || repairing.has(taskId)) return null;
    const startedAt = Date.now();

    // The server's own copy, never the cached one. Unreachable: keep the record for next time.
    const [task] = await loadSpecificTask(myself, projectId, taskId, accessToken, {
        forceRefresh: true,
    });
    if (!task) return null;
    // Anything newer since we started (words kept again, a save, typing) wins. A save still on
    // its way may yet change what the server holds: look again at the next open.
    const { inFlight, lastStartedAt } = savesOf(taskId);
    if (read(myself.userId, taskId)?.at !== record.at) return null;
    if (inFlight.length > 0 || lastStartedAt > startedAt || isSuperseded()) return null;

    const forget = () => {
        if (read(myself.userId, taskId)?.at === record.at) write(myself.userId, taskId, null);
    };
    const server = bodyFingerprint(task.body);
    if (server === bodyFingerprint(record.body) || !record.bases.includes(server)) {
        forget();
        return null;
    }

    // Another preview of this task may have got here while we were asking.
    if (repairing.has(taskId)) return null;
    // Counted as a save: words kept while it is on the way may end up on top of it.
    const endBodySave = trackTaskBodySave(taskId, record.body);
    const put = api.put("/task/", {
        task_id: taskId,
        team: myself.teamId,
        project: projectId,
        base_project: projectId,
        content: record.body,
    });
    repairing.set(
        taskId,
        put.catch(() => undefined)
    );
    try {
        const response = await put;
        forget();
        emitMentions(socket, task, response?.data ?? {});
        // The cached copy of the task still has the old body. Not after a sign-out wiped it.
        if (!signedOut())
            void loadSpecificTask(myself, projectId, taskId, accessToken, { forceRefresh: true });
        return { stored: record.body, bases: record.bases };
    } catch (error) {
        console.error("Could not save the task description kept in this browser:", error);
        if (!isRetryableSaveError(error)) forget();
        return null;
    } finally {
        endBodySave();
        repairing.delete(taskId);
    }
};
