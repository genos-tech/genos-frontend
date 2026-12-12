// The Line map with closed tasks shown (MIP-3150): the finished tasks join the lines they were
// part of, as stops that are drawn faded. Only the layout reads this; what the map says in words
// still counts open work. Pure.

import type { TaskGraph } from "../../types";
import type { Schedule, ScheduledTask } from "../../utils/computeSchedule";
import { finishedTasks } from "../../utils/finishedTasks";

export const withFinished = (
    schedule: Schedule,
    graph: TaskGraph,
    todayIso: string
): { schedule: Schedule; finished: ReadonlySet<number> } => {
    const rows = finishedTasks(graph);
    const finished = new Set(rows.map((r) => Number(r.id)));
    // A finished task sits before what it was blocking: it waits on finished tasks only.
    const waitingOn = new Map<number, number[]>();
    for (const e of graph.dependencyEdges) {
        const blocker = Number(e.blockerTaskId);
        const blocked = Number(e.blockedTaskId);
        if (!finished.has(blocker)) continue;
        if (!finished.has(blocked) && !schedule.byId.has(blocked)) continue;
        const list = waitingOn.get(blocked);
        if (!list) waitingOn.set(blocked, [blocker]);
        else if (!list.includes(blocker)) list.push(blocker);
    }

    const done: ScheduledTask[] = rows.map((r) => {
        const id = Number(r.id);
        // Where it is drawn: its due date, else the day it was last changed, never past today.
        const set = (r.dueDate || r.updatedAt || todayIso).slice(0, 10);
        const day = set < todayIso ? set : todayIso;
        return {
            taskId: id,
            displayId: r.displayId ?? null,
            title: r.title ?? null,
            assigneeId: r.assigneeId ?? null,
            effortDays: 1,
            start: day,
            end: day,
            estimated: false,
            late: false,
            latestEnd: null,
            spareDays: null,
            group: "now",
            waitingOn: waitingOn.get(id) ?? [],
            outsideBlockers: 0,
            done: true,
        };
    });
    const open = schedule.tasks.map((t) => {
        const before = waitingOn.get(t.taskId);
        return before ? { ...t, waitingOn: [...t.waitingOn, ...before] } : t;
    });
    const tasks = [...done, ...open];
    return {
        schedule: { ...schedule, tasks, byId: new Map(tasks.map((t) => [t.taskId, t])) },
        finished,
    };
};
