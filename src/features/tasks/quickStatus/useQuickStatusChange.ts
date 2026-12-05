import { useCallback, useRef, useSyncExternalStore } from "react";

import { toast } from "../../../components/ui/feedback/toastStore";
import { useAuth } from "../../../context/authState";
import { invalidateCachedFullTask } from "../../../db/services/task-full.service";
import { runUndoable, useUndoHidden } from "../../../hooks/common/useUndoableAction";
import { fmt, useTranslation } from "../../../i18n";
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
type Entry = { shown: QuickStatus | null; from: QuickStatus; gone: boolean };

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

export const bodyOf = (next: QuickStatus): TaskPatchPayload =>
    next.customStatusId != null
        ? { custom_status: next.customStatusId }
        : {
              status: next.category,
              status_code: statuses.find((s) => s.status === next.category)?.code ?? null,
          };

/** Everything that holds the task is told to read it again. */
const announce = (taskId: number, projectId: number) => {
    void invalidateCachedFullTask(taskId);
    forgetInFlightTask(taskId);
    emitTaskTouched(taskId, "update");
    emitTaskMetadataSaved();
    emitTasksBulkChanged(projectId);
};

/** What was picked for this row, over what it loaded; null picked: show what was loaded. */
export const useQuickStatus = (taskId: number | null, loaded: QuickStatus) => {
    const entry = useSyncExternalStore(subscribe, () =>
        taskId == null ? undefined : entries.get(taskId)
    );
    const hidden = useUndoHidden();
    const applies =
        entry != null &&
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
};

export const useChangeStatus = () => {
    const { accessToken } = useAuth();
    const { t } = useTranslation();
    const token = useRef(accessToken);
    token.current = accessToken;

    return useCallback(
        ({ taskId, projectId, next, loaded, label, statusName }: StatusChange) => {
            const copy = t.tasks.quickStatus;
            const held = entries.get(taskId);
            const from = held && same(loaded, held.from) ? held.from : loaded;
            const before = held && same(loaded, held.from) ? held.shown : null;
            const pick = (latestPick.get(taskId) ?? 0) + 1;
            latestPick.set(taskId, pick);
            const show = (shown: QuickStatus | null, gone = false) => {
                if (latestPick.get(taskId) === pick) setEntry(taskId, { shown, from, gone });
            };
            const restore = () => {
                if (!entries.get(taskId)?.gone) show(before);
            };
            const write = async () => {
                const res = await patchTaskFields(taskId, bodyOf(next), token.current);
                if (!res.ok) {
                    if (res.status === 404) show(before, true);
                    throw new Error(res.error ?? "task update failed");
                }
                announce(taskId, projectId);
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
                errorMessage: failed,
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
};
