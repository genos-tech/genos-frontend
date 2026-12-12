// What the Line map says in words (MIP-3116): which chain decides when the work ends, and how
// much the dates can be trusted. Pure: reads the schedule and the layout.
import type { TaskGraph } from "../types";
import { DEFAULT_SCHEDULE_OPTIONS, type Schedule, type ScheduledTask } from "./computeSchedule";
import type { LineMap, LineMapLine } from "./layoutLineMap";

export type LineMapFacts = {
    /** The last task of the chain that ends last, and that chain. Null without dates. */
    deciding: { task: ScheduledTask; line: LineMapLine } | null;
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
        if (t.end == null) continue;
        // The latest finish; of two on that day, the one with less spare.
        if (
            !last ||
            t.end > (last.end as string) ||
            (t.end === last.end && (t.spareDays ?? Infinity) < (last.spareDays ?? Infinity))
        )
            last = t;
    }
    const stop = last ? map.stopByTaskId.get(last.taskId) : undefined;
    return {
        deciding: last && stop ? { task: last, line: map.lines[stop.line] } : null,
        total: schedule.tasks.length,
        late,
        estimated,
        noEffort,
        noLinks,
        anyLink: held.size > 0,
        waitingOutside,
        loop: tasksInLoops(schedule),
    };
};
