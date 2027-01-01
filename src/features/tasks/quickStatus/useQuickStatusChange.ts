import { useCallback, useRef, useSyncExternalStore } from "react";

import { toast } from "../../../components/ui/feedback/toastStore";
import { useAuth } from "../../../context/authState";
import { invalidateCachedFullTask } from "../../../db/services/task-full.service";
import { runUndoable, useUndoHidden } from "../../../hooks/common/useUndoableAction";
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { patchTaskFields, TaskPatchPayload } from "../diagram/services/patchTaskFields";
import { STATUS_CLOSED } from "../meta/taskStatuses";
import {
    emitTaskMetadataSaved,
    emitTasksBulkChanged,
    emitTaskTouched,
} from "../services/taskEvents";
import { forgetInFlightTask } from "../services/taskLoadInFlight";
import { statuses } from "../utils/taskMeta";

/**
 * Change a task's status from a row that is not the task table: a report in the Inbox, the
 * Today view (MIP-2757). One write path for both: the row shows the new status at once, a
 * refused write puts it back and says so, and a closing status (Closed, Rejected) waits behind
 * an Undo toast like "Mark done" does.
 */

export type QuickStatus = { category: string; customStatusId: number | null };

/** `from`: what the row had loaded when the first pick was made. The pick is shown only over
 *  that: once a list loads something else, the server's word is newer. */
type Entry = {
    shown: QuickStatus | null;
    from: QuickStatus;
    gone: boolean;
    /** The write behind `shown` landed. */
    saved: boolean;
    /** The loaded answer it was picked against, for a list that is read again (Today). */
    source?: object;
};

let entries = new Map<number, Entry>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};
const setEntry = (taskId: number, entry: Entry) => {
    entries = new Map(entries).set(taskId, entry);
    listeners.forEach((l) => l());
};

const same = (a: QuickStatus, b: QuickStatus) =>
    a.category === b.category && a.customStatusId === b.customStatusId;

export const isClosingStatus = (category: string): boolean =>
    category === STATUS_CLOSED || category === "Rejected";

const keyOf = (taskId: number) => `quickstatus:${taskId}`;

/** The newest pick per task: an older write that fails late must not undo a newer one. */
const latestPick = new Map<number, number>();
/** Writes of one task go one after another, so they reach the server in the order picked. */
const queue = new Map<number, Promise<unknown>>();
/** The last status the server accepted from here: what a refused pick falls back to. */
const accepted = new Map<number, QuickStatus>();

export const bodyOf = (next: QuickStatus): TaskPatchPayload =>
    next.customStatusId != null
        ? { custom_status: next.customStatusId }
        : {
              status: next.category,
              status_code: statuses.find((s) => s.status === next.category)?.code ?? null,
          };

/** Everything that holds the task is told to read it again. */
export const announceTaskChange = (taskId: number, projectId: number) => {
    void invalidateCachedFullTask(taskId);
    forgetInFlightTask(taskId);
    emitTaskTouched(taskId, "update");
    emitTaskMetadataSaved();
    emitTasksBulkChanged(projectId);
};

/** What was picked for this row, over what it loaded; null picked: show what was loaded. */
export const useQuickStatus = (taskId: number | null, loaded: QuickStatus, source?: object) => {
    const entry = useSyncExternalStore(subscribe, () =>
        taskId == null ? undefined : entries.get(taskId)
    );
    const hidden = useUndoHidden();
    const applies =
        entry != null &&
        // A newer answer than the one picked against is the server's word, once saved.
        !(entry.saved && source && entry.source && source !== entry.source) &&
        (same(loaded, entry.from) || (entry.shown != null && same(loaded, entry.shown)));
    return {
        shown: (applies && entry.shown) || loaded,
        gone: entry?.gone ?? false,
        /** A closing status is waiting out its Undo window: no second pick meanwhile. */
        waiting: taskId != null && hidden.has(keyOf(taskId)),
    };
};

export type StatusChange = {
    taskId: number;
    projectId: number;
    next: QuickStatus;
    loaded: QuickStatus;
    /** How the task and the new status are named in the toasts. */
    label: string;
    statusName: string;
    source?: object;
};

export const useChangeStatus = () => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withTasks);
    const token = useRef(accessToken);
    token.current = accessToken;

    return useCallback(
        ({ taskId, projectId, next, loaded, label, statusName, source }: StatusChange) => {
            const copy = t.tasks.quickStatus;
            const held = entries.get(taskId);
            const from = held && same(loaded, held.from) ? held.from : loaded;
            // A newer loaded answer makes what was accepted before it history.
            if (held && (!same(loaded, held.from) || source !== held.source))
                accepted.delete(taskId);
            const pick = (latestPick.get(taskId) ?? 0) + 1;
            latestPick.set(taskId, pick);
            const show = (shown: QuickStatus | null, gone = false, saved = false) => {
                if (latestPick.get(taskId) === pick)
                    setEntry(taskId, { shown, from, gone, saved, source });
            };
            const restore = () => {
                const last = accepted.get(taskId) ?? null;
                if (!entries.get(taskId)?.gone) show(last, false, last != null);
            };
            const send = async () => {
                const res = await patchTaskFields(taskId, bodyOf(next), token.current);
                if (!res.ok) {
                    if (res.status === 404) show(null, true);
                    throw new Error(res.error ?? "task update failed");
                }
                accepted.set(taskId, next);
                show(next, false, true);
                announceTaskChange(taskId, projectId);
            };
            const write = () => {
                const run = (queue.get(taskId) ?? Promise.resolve()).then(send, send);
                queue.set(
                    taskId,
                    run.catch(() => undefined)
                );
                return run;
            };
            const failed = fmt(copy.failed, { task: label });
            show(next);
            if (!isClosingStatus(next.category)) {
                void write().catch(() => {
                    restore();
                    toast.error(entries.get(taskId)?.gone ? copy.gone : failed);
                });
                return;
            }
            runUndoable({
                key: keyOf(taskId),
                message: fmt(copy.changedToast, { task: label, status: statusName }),
                // Read when it fails: a deleted task says so rather than "couldn't change".
                get errorMessage() {
                    return entries.get(taskId)?.gone ? copy.gone : failed;
                },
                keepOnNavigate: true,
                releaseOnCommit: true,
                commit: write,
                onExit: () => {
                    // A `fetch` with `keepalive` outlives the page; an axios call does not.
                    void fetch(`${import.meta.env.VITE_API_BASE_URL}/task/`, {
                        method: "PUT",
                        keepalive: true,
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${token.current}`,
                        },
                        body: JSON.stringify({ task_id: taskId, ...bodyOf(next) }),
                    }).catch(() => undefined);
                },
                onRestore: restore,
            });
        },
        [t]
    );
};

/** Test helper. */
export const __resetQuickStatus = () => {
    entries = new Map();
    latestPick.clear();
    queue.clear();
    accepted.clear();
};
