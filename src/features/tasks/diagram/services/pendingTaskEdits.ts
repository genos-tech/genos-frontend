// Edits from the task graph that wait behind an Undo toast (MIP-3117): nothing is written, and
// nobody is notified, until the toast is gone. The wait lives here, not in a component, so it
// survives a view switch and the dialog closing, and every load is drawn with it on top: a
// refresh during the wait cannot show the old value again.

import { useSyncExternalStore } from "react";

import type { TaskTableProps } from "../../../../types/tasks";
import { applyTaskEdit } from "../components/taskFlowCanvasHelpers";
import type { EditableFields, TaskGraph } from "../types";

export type PendingTaskEdit = {
    patch: EditableFields;
    /** The same fields as they were when the edit was picked. */
    from: EditableFields;
    /** A later load showed the task changed some other way: nothing is written over it. */
    stale?: boolean;
};

export type PendingTaskEdits = ReadonlyMap<number, PendingTaskEdit>;

/** Not `task:`: that prefix reads as a pending delete (`pendingTaskDelete`). */
export const taskEditKey = (taskId: number): string => `task-edit:${taskId}`;

let edits: PendingTaskEdits = new Map();
const listeners = new Set<() => void>();
const waiters = new Map<number, (() => void)[]>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
const publish = (next: PendingTaskEdits) => {
    edits = next;
    listeners.forEach((listener) => listener());
};

export const getPendingTaskEdits = (): PendingTaskEdits => edits;
export const usePendingTaskEdits = (): PendingTaskEdits =>
    useSyncExternalStore(subscribe, getPendingTaskEdits, getPendingTaskEdits);

export const addPendingTaskEdit = (taskId: number, edit: PendingTaskEdit): void =>
    publish(new Map(edits).set(taskId, edit));

const writtenListeners = new Set<(taskId: number, patch: EditableFields) => void>();
/** Told when a waiting edit has been sent, so every open graph can take it into its rows: the
 *  diagram that picked it may be closed, and another one open in its place. */
export const onTaskEditWritten = (
    listener: (taskId: number, patch: EditableFields) => void
): (() => void) => {
    writtenListeners.add(listener);
    return () => {
        writtenListeners.delete(listener);
    };
};

/** Sent to the server: the graphs take it first, so the old value never shows in between. */
export const settleWrittenTaskEdit = (taskId: number): void => {
    const edit = edits.get(taskId);
    if (!edit) return;
    writtenListeners.forEach((listener) => listener(taskId, edit.patch));
    removePendingTaskEdit(taskId);
};

/** Every load is looked at, whichever diagram made it. */
export const noteLoadedRows = (rows: readonly TaskTableProps[]): void => {
    if (edits.size === 0) return;
    for (const row of rows) {
        const edit = edits.get(Number(row.id));
        if (edit) edit.stale = changedElsewhere(row, edit);
    }
};

/** Undone or refused. */
export const removePendingTaskEdit = (taskId: number): void => {
    if (!edits.has(taskId)) return;
    const next = new Map(edits);
    next.delete(taskId);
    publish(next);
    waiters.get(taskId)?.forEach((done) => done());
    waiters.delete(taskId);
};

/** Resolves once the task has no edit waiting. */
export const whenTaskEditSettled = (taskId: number): Promise<void> =>
    new Promise((resolve) => {
        if (!edits.has(taskId)) return resolve();
        waiters.set(taskId, [...(waiters.get(taskId) ?? []), resolve]);
    });

const sameDay = (a: string | null | undefined, b: string | null | undefined) =>
    (a ?? "").slice(0, 10) === (b ?? "").slice(0, 10);

const holds = (row: TaskTableProps, fields: EditableFields): boolean =>
    (fields.dueDate === undefined || sameDay(row.dueDate, fields.dueDate)) &&
    (fields.assignee === undefined || (row.assigneeId ?? "") === fields.assignee.userId);

/** The row was changed some other way since the edit was picked: it is neither what it was
 *  nor what the edit makes it. */
export const changedElsewhere = (row: TaskTableProps, edit: PendingTaskEdit): boolean =>
    !holds(row, edit.from) && !holds(row, edit.patch);

/** The graph as it reads with the waiting edits made. A row changed elsewhere keeps the newer
 *  value. The same object when nothing applies. */
export const overlayGraphEdits = (graph: TaskGraph, pending: PendingTaskEdits): TaskGraph => {
    if (pending.size === 0) return graph;
    let changed = false;
    const tasks = graph.tasks.map((row) => {
        const edit = pending.get(Number(row.id));
        if (!edit || changedElsewhere(row, edit) || holds(row, edit.patch)) return row;
        changed = true;
        return applyTaskEdit(row, edit.patch);
    });
    return changed ? { ...graph, tasks } : graph;
};

/** Test helper. */
export const __resetPendingTaskEdits = (): void => {
    waiters.clear();
    publish(new Map());
};
