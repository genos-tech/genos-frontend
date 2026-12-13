// What the Line map says in words (MIP-3116): which chain decides when the work ends, and how
// much the dates can be trusted. Pure: reads the schedule and the layout.
import type { TaskGraph } from "../types";
import {
    DEFAULT_SCHEDULE_OPTIONS,
    workSpan,
    type Schedule,
    type ScheduledTask,
} from "./computeSchedule";
import type { LineMap, LineMapLine } from "./layoutLineMap";

export type LineMapFacts = {
    /** The last task of the chain that ends last, and that chain. Null without dates. */
    deciding: { task: ScheduledTask; line: LineMapLine } | null;
    /** The chain that sets the end date, first task first and ending with `deciding.task`: the
     *  line the map draws thicker. Empty without dates. */
    chain: number[];
    /** Tasks due after a task they sit under (the graph's own root aside: the end date in words
     *  already covers that). */
    dueAfterParent: number;
    total: number;
    late: number;
    /** Tasks whose finish date is worked out (no due date). */
    estimated: number;
    /** Tasks without a usable effort level. */
    noEffort: number;
    /** Tasks that neither wait on a task nor hold one up. */
    noLinks: number;
    /** True when at least one task waits on another. */
    anyLink: boolean;
    /** Tasks that wait on something outside this graph. */
    waitingOutside: number;
    /** Tasks planned on the same days as another task of the same person. */
    sharedPerson: number;
    /** Tasks that wait on each other in a loop. */
    loop: ScheduledTask[];
};

/** The tasks of every loop: strongly connected groups of more than one (Tarjan). */
export const tasksInLoops = (schedule: Schedule): ScheduledTask[] => {
    const index = new Map<number, number>();
    const low = new Map<number, number>();
    const stack: number[] = [];
    const onStack = new Set<number>();
    const out: ScheduledTask[] = [];
    const visit = (id: number) => {
        index.set(id, index.size);
        low.set(id, index.get(id) as number);
        stack.push(id);
        onStack.add(id);
        for (const p of schedule.byId.get(id)?.waitingOn ?? []) {
            if (!index.has(p)) {
                visit(p);
                low.set(id, Math.min(low.get(id) as number, low.get(p) as number));
            } else if (onStack.has(p)) {
                low.set(id, Math.min(low.get(id) as number, index.get(p) as number));
            }
        }
        if (low.get(id) !== index.get(id)) return;
        const group = stack.splice(stack.lastIndexOf(id));
        for (const g of group) onStack.delete(g);
        if (group.length > 1)
            for (const g of group) {
                const task = schedule.byId.get(g);
                if (task) out.push(task);
            }
    };
    for (const t of schedule.tasks) if (!index.has(t.taskId)) visit(t.taskId);
    return out.sort((a, b) => a.taskId - b.taskId);
};

/**
 * How many tasks are planned for one person on the same days as another of theirs. The schedule
 * lets them run at once, so its finish can be early (MIP-3160). Tasks that queue on a link do
 * not share days.
 */
export const sharedPersonCount = (schedule: Schedule): number => {
    const byPerson = new Map<string, { id: number; from: number; to: number }[]>();
    for (const t of schedule.tasks) {
        const span = t.assigneeId ? workSpan(t, schedule.workingDays) : null;
        if (!span) continue;
        const item = { id: t.taskId, from: span[0], to: span[1] };
        const list = byPerson.get(t.assigneeId as string);
        if (list) list.push(item);
        else byPerson.set(t.assigneeId as string, [item]);
    }
    const shared = new Set<number>();
    for (const list of byPerson.values()) {
        list.sort((a, b) => a.from - b.from);
        // The task seen so far that ends last: an overlap with any earlier one is one with it.
        let last = list[0];
        for (const item of list.slice(1)) {
            if (item.from <= last.to) shared.add(last.id).add(item.id);
            if (item.to > last.to) last = item;
        }
    }
    return shared.size;
};

/** From `taskId` back through what it waits on, the tightest blocker each step (least spare,
 *  then the latest finish): the chain that sets its date. First task first. */
export const drivingChain = (schedule: Schedule, taskId: number): number[] => {
    const seen = new Set<number>();
    const out: number[] = [];
    let cur: ScheduledTask | undefined = schedule.byId.get(taskId);
    while (cur && !seen.has(cur.taskId)) {
        seen.add(cur.taskId);
        out.push(cur.taskId);
        let next: ScheduledTask | undefined;
        for (const id of cur.waitingOn) {
            const p = schedule.byId.get(id);
            if (!p || seen.has(id)) continue;
            const d = (p.spareDays ?? Infinity) - (next?.spareDays ?? Infinity);
            if (!next || d < 0 || (!(d > 0) && (p.end ?? "") > (next.end ?? ""))) next = p;
        }
        cur = next;
    }
    return out.reverse();
};

/** The one of the two that finishes later; on the same day, the one with less spare. The stop
 *  with the finish flag is the latest of all. */
export const laterFinish = (
    last: ScheduledTask | null,
    t: ScheduledTask
): ScheduledTask | null => {
    if (t.end == null) return last;
    const later =
        !last ||
        t.end > (last.end as string) ||
        (t.end === last.end && (t.spareDays ?? Infinity) < (last.spareDays ?? Infinity));
    return later ? t : last;
};

/** Open tasks due later than a parent task (not the root) says the whole of it is due. */
export const dueAfterParentCount = (schedule: Schedule, graph: TaskGraph | null): number => {
    const rows = new Map((graph?.tasks ?? []).map((r) => [Number(r.id), r]));
    let count = 0;
    for (const t of schedule.tasks) {
        const due = rows.get(t.taskId)?.dueDate?.slice(0, 10);
        if (!due) continue;
        const seen = new Set<number>([t.taskId]);
        let id = Number(rows.get(t.taskId)?.parentTaskId);
        while (rows.has(id) && id !== Number(graph?.rootTaskId) && !seen.has(id)) {
            seen.add(id);
            const parentDue = rows.get(id)?.dueDate?.slice(0, 10);
            if (parentDue && due > parentDue) {
                count += 1;
                break;
            }
            id = Number(rows.get(id)?.parentTaskId);
        }
    }
    return count;
};

export const lineMapFacts = (
    schedule: Schedule,
    map: LineMap,
    graph: TaskGraph | null
): LineMapFacts => {
    const effort = new Map<number, string>();
    for (const r of graph?.tasks ?? [])
        if (r.id != null) effort.set(Number(r.id), r.effortLevel ?? "");
    const held = new Set<number>();
    for (const t of schedule.tasks) for (const p of t.waitingOn) held.add(p);

    let late = 0;
    let estimated = 0;
    let noEffort = 0;
    let noLinks = 0;
    let waitingOutside = 0;
    let last: ScheduledTask | null = null;
    for (const t of schedule.tasks) {
        if (t.late) late += 1;
        if (t.estimated) estimated += 1;
        if (!((effort.get(t.taskId) ?? "") in DEFAULT_SCHEDULE_OPTIONS.effortDays)) noEffort += 1;
        if (
            t.waitingOn.length === 0 &&
            !held.has(t.taskId) &&
            t.outsideBlockers === 0 &&
            !t.outsideHeldUpIds?.length
        )
            noLinks += 1;
        if (t.outsideBlockers > 0) waitingOutside += 1;
        last = laterFinish(last, t);
    }
    const stop = last ? map.stopByTaskId.get(last.taskId) : undefined;
    return {
        deciding: last && stop ? { task: last, line: map.lines[stop.line] } : null,
        chain: last && stop ? drivingChain(schedule, last.taskId) : [],
        dueAfterParent: dueAfterParentCount(schedule, graph),
        total: schedule.tasks.length,
        late,
        estimated,
        noEffort,
        noLinks,
        anyLink: held.size > 0,
        waitingOutside,
        sharedPerson: sharedPersonCount(schedule),
        loop: tasksInLoops(schedule),
    };
};
