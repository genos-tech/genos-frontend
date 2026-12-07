/**
 * A task opened before is drawn from this device at once, and refreshed behind (MIP-3000).
 *
 * Two copies are needed: the task (`taskFull`) and a task view under 24 hours old for this
 * person and team (`task-view.store`). Without both, the open goes as for a task never seen.
 * So does a copy the table row says is out of date: it is editable once on screen, and a save
 * from it would put old values over the newer ones. Otherwise the row is laid over the copy.
 *
 * The view's parts are held here for the one task being drawn, where the pane's blocks read
 * them while they render: everything appears in the same commit.
 */
import { getCachedFullTask } from "../../../db/services/task-full.service";
import { refusedTasks } from "../../../db/services/task-view.service";
import { readTaskView, type TaskViewParts } from "../../../db/services/task-view.store";
import { currentTaskViewSession } from "../../../db/utils/taskViewSession";
import type { UserProps } from "../../../types/admin";
import type { TaskProps, TaskTableProps } from "../../../types/tasks";
import { effortLevels, priorities, statuses } from "../utils/taskMeta";
import { cachedDraw } from "./cachedDrawSlot";
import { storedFieldsOf } from "./taskSaveFields";

type Copies = Promise<[TaskProps | null, Partial<TaskViewParts> | null]>;

// A read started at the click, before the frame. Good for the load that follows it only.
const READ_AHEAD_MS = 2000;
let readAhead: { key: string; at: number; copies: Copies } | null = null;

// How long the drawn parts stand in for loads that have not answered. Long enough for a slow
// refresh, short enough that another pane opening the task later does not start from them.
export const DRAWN_PARTS_MS = 30_000;
let drawn: {
    taskId: number;
    view: Partial<TaskViewParts>;
    at: number;
    session: number;
} | null = null;
let latestDraw = 0;

const keyOf = (myself: UserProps, taskId: number) => `${myself.teamId}:${taskId}`;

const read = (myself: UserProps, taskId: number): Copies =>
    Promise.all([getCachedFullTask(taskId), readTaskView(myself, taskId)]);

/** Call from a row or card click: the reads then run while the highlight paints. */
export const readTaskAhead = (myself: UserProps, taskId: number): void => {
    readAhead = { key: keyOf(myself, taskId), at: Date.now(), copies: read(myself, taskId) };
};

/** The parts to draw for `taskId`, if it is the task now being drawn from this device. */
export const cachedTaskViewOf = (
    taskId: number | null | undefined
): Partial<TaskViewParts> | undefined =>
    drawn &&
    Number(taskId) === drawn.taskId &&
    Date.now() - drawn.at < DRAWN_PARTS_MS &&
    drawn.session === currentTaskViewSession() &&
    !refusedTasks.has(drawn.taskId)
        ? drawn.view
        : undefined;

const isNewer = (a: unknown, b: unknown) => String(a) > String(b ?? "");

/** `task` with the fields the table row shows, when the row is not older than the copy. */
export const layRowOverTask = (task: TaskProps, row?: TaskTableProps): TaskProps => {
    if (!row?.updatedAt || isNewer(task.updatedAt ?? "", row.updatedAt)) return task;
    const sameAssignee =
        (row.assigneeId ?? "").toLowerCase() === (task.assignee?.userId ?? "").toLowerCase();
    const laid: TaskProps = {
        ...task,
        title: row.title ?? task.title,
        status: statuses.find((s) => s.status === row.status) ?? task.status,
        customStatusId:
            row.customStatusId !== undefined ? row.customStatusId : task.customStatusId,
        priority: priorities.find((p) => p.priority === row.priority) ?? task.priority,
        effortLevel: effortLevels.find((e) => e.level === row.effortLevel) ?? task.effortLevel,
        assignee: sameAssignee
            ? task.assignee
            : row.assigneeId
              ? ({
                    userId: row.assigneeId,
                    userName: row.assigneeName ?? "",
                    userEmail: row.assigneeEmail ?? "",
                    avatarImgPath: row.assigneeImgPath ?? "",
                } as UserProps)
              : null,
        dueDate: row.dueDate ?? "",
        daysLeft: row.daysLeft ?? undefined,
        startDate: row.startDate !== undefined ? row.startDate : task.startDate,
    };
    // These came from the server, not from the person: a save must not send them back.
    return { ...laid, storedFields: storedFieldsOf(laid) };
};

const drawFromDevice = async (
    myself: UserProps,
    taskId: number,
    row?: TaskTableProps
): Promise<TaskProps | null> => {
    const ahead = readAhead;
    readAhead = null;
    const turn = ++latestDraw;
    const copies =
        ahead && ahead.key === keyOf(myself, taskId) && Date.now() - ahead.at < READ_AHEAD_MS
            ? ahead.copies
            : read(myself, taskId);
    const [task, view] = await copies;
    // A read that finishes after a later click's must not take that task's parts away.
    if (turn === latestDraw) drawn = null;
    if (!task || !view) return null;
    if (row?.updatedAt && isNewer(row.updatedAt, task.updatedAt)) return null;
    // Moved to another project since: its tags, milestone and fields are not these any more.
    if (row?.projectId != null && row.projectId !== task.project?.projectId) return null;
    if (turn === latestDraw) {
        drawn = { taskId, view, at: Date.now(), session: currentTaskViewSession() };
    }
    return layRowOverTask(
        {
            ...task,
            // A file still uploading when the copy was written is not on the server.
            attachments: (task.attachments ?? []).filter((a) => a.attachment_id >= 0),
            storedProjectId: task.storedProjectId ?? task.project?.projectId,
            storedFields: task.storedFields ?? storedFieldsOf(task),
        },
        row
    );
};

cachedDraw.current = drawFromDevice;
