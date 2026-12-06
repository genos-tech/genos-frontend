// Why the last by-id load of a task failed (MIP-2957).
//
// `loadSpecificTask` answers `[]` for every failure, which its many callers rely on. The task
// pane has to tell "the server refused this person" (403/404: no access, hidden, gone) from "the
// request failed" (network, 5xx), so the service leaves the reason here, per task id, and the
// pane reads it after an empty answer. A later success clears it.

export type TaskLoadFailureKind = "refused" | "failed";

const failures = new Map<number, TaskLoadFailureKind>();

export const recordTaskLoadFailure = (taskId: number, kind: TaskLoadFailureKind): void => {
    failures.set(taskId, kind);
};

export const clearTaskLoadFailure = (taskId: number): void => {
    failures.delete(taskId);
};

/** The reason the last load of this task failed; "failed" when none was recorded. */
export const getTaskLoadFailure = (taskId: number): TaskLoadFailureKind =>
    failures.get(taskId) ?? "failed";
