import { useCallback, useMemo, useRef } from "react";

import { useAuth } from "../../context/authState";
import { runUndoable, useUndoHidden } from "../../hooks/common/useUndoableAction";
import type { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../i18n";
import { withTasks } from "../../i18n/sections/tasks";
import { ProjectProps, TaskTableProps } from "../../types/tasks";
import { parseCalendarDate } from "../../utils/calendarDate";
import { patchTaskFields } from "../tasks/diagram/services/patchTaskFields";
import { STATUS_CLOSED } from "../tasks/meta/taskStatuses";
import { bodyOf, QuickStatus } from "../tasks/quickStatus/useQuickStatusChange";
import { afterTaskDeleted } from "../tasks/services/deleteTaskCommit";
import { withMirroredValues } from "../tasks/services/taskSaveFields";
import { statuses } from "../tasks/utils/taskMeta";
import type { BriefingTask, BriefingToday } from "./briefingToday";
import { applyTodayAction, nextWorkingDay, TodayAction } from "./todayActions";
import type { BriefingTodayView } from "./useBriefingToday";

/**
 * "Mark done" and "Move to tomorrow" on a Today row (MIP-1992).
 *
 * Same contract as deleting a task (MIP-1303, `useDeleteTask`): the row leaves Today at once, a
 * toast offers Undo, and only when the toast is gone does ONE write go out. Undo sends nothing,
 * because nothing was written: a status change also adds history, un-blocks the tasks that
 * waited on it and rewrites the PM card, and no reverse write takes those back.
 *
 * The write is a partial PUT (`{task_id, status, status_code}` or `{task_id, due_date}`), never
 * the whole task: whatever was edited during the window stays as it was saved. When the write is
 * done, the caches, the PM card and the open table / board / preview are told, the way every
 * other status change tells them (`afterTaskDeleted` is the shared "a status was written" step).
 * A refused or failed write puts the row back and says so (`runUndoable`).
 *
 * The briefing answer itself is never edited: Today shows `withQuickActions(data, pending)`, so
 * a refresh in the window cannot bring the row back and the counts, the tiles and the progress
 * bar are always derived from the same truth.
 */

const KEY = "today:";
const keyOf = (taskId: number) => `${KEY}${taskId}`;

/** What each pending (or committed) key stands for; module level, like the undo state it pairs with. */
const actions = new Map<
    string,
    {
        action: TodayAction;
        due: string | null;
        /** Written. It then applies only to the briefing it was written against: a newer answer is the server's word. */
        committed?: boolean;
        base?: BriefingToday | null;
    }
>();

export const DONE_STATUS = STATUS_CLOSED;

const doneCode = statuses.find((s) => s.status === DONE_STATUS)?.code ?? 0;

/** "Done", or the closing status picked from the list (MIP-2757): one of the project's own,
 *  or Rejected. */
export type ClosingPick = { next: QuickStatus; statusName: string };

const doneBody = (pick?: ClosingPick) =>
    pick ? bodyOf(pick.next) : { status: DONE_STATUS, status_code: doneCode };

const putDone = async (taskId: number, token: string | null, pick?: ClosingPick) => {
    const res = await patchTaskFields(taskId, doneBody(pick), token);
    if (!res.ok) throw new Error(res.error ?? "task update failed");
};

const putDue = async (taskId: number, due: string, token: string | null) => {
    const res = await patchTaskFields(taskId, { due_date: due }, token);
    if (!res.ok) throw new Error(res.error ?? "task update failed");
};

/** The same PUT for a page that is going away: a `fetch` with `keepalive` outlives the page. */
const putOnExit = (token: string | null, body: Record<string, unknown>): void => {
    if (!token || typeof fetch !== "function") return;
    try {
        void fetch(`${import.meta.env.VITE_API_BASE_URL}/task/`, {
            method: "PUT",
            keepalive: true,
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
        }).catch(() => undefined);
    } catch {
        // Never let this break a page transition.
    }
};

/** The briefing with every pending / committed quick action applied. Same object when none apply. */
export const withQuickActions = (
    data: BriefingToday | null,
    hidden: ReadonlySet<string>
): BriefingToday | null => {
    if (!data) return data;
    let out = data;
    for (const [key, a] of actions) {
        // `window` is one object per answer, also after its "Look at these first" arrives.
        const applies =
            hidden.has(key) || (a.committed === true && a.base?.window === data.window);
        // Rows still from an earlier answer: what was written against that one holds for them.
        const onKept = a.committed === true && a.base?.window === data.suggestedSource;
        if (!applies && !(data.suggestedSource && onKept)) continue;
        const next = applyTodayAction(out, Number(key.slice(KEY.length)), a.action, a.due);
        out = applies ? next : { ...out, suggestedNext: next.suggestedNext };
    }
    return out;
};

/** The view Today draws: the loaded one with the quick actions applied, and which ids are pending. */
export const useQuickActionView = (
    view: BriefingTodayView
): { view: BriefingTodayView; pending: ReadonlySet<string> } => {
    const hidden = useUndoHidden();
    const data = useMemo(() => withQuickActions(view.data, hidden), [view.data, hidden]);
    const shown = useMemo(() => (data === view.data ? view : { ...view, data }), [view, data]);
    return { view: shown, pending: hidden };
};

const dayWords = (iso: string | null, locale: string): string => {
    const d = parseCalendarDate(iso);
    if (!d) return iso ?? "";
    return d.toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" });
};

type Deps = {
    useTM: TaskManagementState;
    /** The member's today, for "tomorrow". */
    localDate: string | undefined;
    /** The team's projects: "tomorrow" is the next working day of the task's own. */
    projects?: readonly Pick<ProjectProps, "projectId" | "workingDays">[];
    /** The loaded briefing (not the one with actions applied): what a committed action is tied to. */
    data: BriefingToday | null;
};

export const useTodayQuickActions = ({ useTM, localDate, data, projects }: Deps) => {
    const { accessToken } = useAuth();
    const { t, locale } = useTranslation(withTasks);
    const latest = useRef({ useTM, accessToken, t, locale, localDate, data, projects });
    latest.current = { useTM, accessToken, t, locale, localDate, data, projects };

    return useCallback((task: BriefingTask, action: TodayAction, pick?: ClosingPick) => {
        const { t, locale, localDate } = latest.current;
        if (task.isMilestone || task.projectId == null) return;
        const copy = t.tasks.dashboard.today.actions;
        const project = latest.current.projects?.find((p) => p.projectId === task.projectId);
        const due = action === "tomorrow" ? nextWorkingDay(localDate, project?.workingDays) : null;
        if (action === "tomorrow" && !due) return;
        // Never pull a deadline earlier: "tomorrow" is for what is due today or already late.
        if (action === "tomorrow" && (task.daysUntilDue == null || task.daysUntilDue > 0)) return;
        const id = task.taskId;
        const key = keyOf(id);
        const label = `${task.displayId} ${task.title}`;
        // One action per task (a double click, or "done" then "tomorrow" on its second row):
        // `runUndoable` would ignore the second one, and this map must not remember it.
        const prior = actions.get(key);
        if (prior && !prior.committed) return;
        actions.set(key, { action, due });
        runUndoable({
            key,
            message:
                action === "done"
                    ? pick
                        ? fmt(t.tasks.quickStatus.changedToast, {
                              task: label,
                              status: pick.statusName,
                          })
                        : fmt(copy.doneToast, { task: label })
                    : fmt(copy.tomorrowToast, { task: label, date: dayWords(due, locale) }),
            errorMessage: fmt(copy.failed, { task: label }),
            keepOnNavigate: true,
            // The row is hidden by the briefing derivation (`committed` + `base`), not by the
            // undo store, so a later answer, a reopened task or a second action is not blocked.
            releaseOnCommit: true,
            onCommitted: () => {
                const entry = actions.get(key);
                if (entry) {
                    entry.committed = true;
                    entry.base = latest.current.data;
                }
            },
            commit: async () => {
                // Read now, not at the click: the token can be refreshed in the window.
                const { useTM, accessToken } = latest.current;
                if (action === "done") await putDone(id, accessToken, pick);
                else await putDue(id, due as string, accessToken);
                // The row the table reads, the cache it reloads from, every open view.
                const isIt = (row: TaskTableProps) => String(row.id) === String(id);
                const source = useTM.allTasks.find(isIt);
                const closed = pick?.next.category ?? DONE_STATUS;
                const patch =
                    action === "done"
                        ? { status: closed, customStatusId: pick?.next.customStatusId }
                        : { dueDate: due ?? "" };
                useTM.setAllTasks((prev) =>
                    prev.map((row) => (isIt(row) ? { ...row, ...patch } : row))
                );
                const preview = useTM.currentPreviewTask;
                if (preview && preview.id === id) {
                    useTM.setCurrentPreviewTask(
                        withMirroredValues(preview, {
                            ...preview,
                            ...(action === "done"
                                ? {
                                      status:
                                          statuses.find((s) => s.status === closed) ??
                                          preview.status,
                                  }
                                : { dueDate: due ?? "" }),
                        })
                    );
                }
                afterTaskDeleted(id, source ? { ...source, ...patch } : null);
            },
            onExit: () => {
                const { accessToken } = latest.current;
                putOnExit(
                    accessToken,
                    action === "done"
                        ? { task_id: id, ...doneBody(pick) }
                        : { task_id: id, due_date: due }
                );
            },
            // A failed write or an Undo: the row comes back, so forget what it stood for.
            onRestore: () => actions.delete(key),
        });
    }, []);
};

export const isQuickActionPending = (hidden: ReadonlySet<string>, taskId: number): boolean =>
    hidden.has(keyOf(taskId));

/** Test helper: forget every quick action without committing it. */
export const __resetQuickActions = () => actions.clear();
