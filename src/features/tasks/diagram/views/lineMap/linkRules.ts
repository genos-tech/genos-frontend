// Whether a "waits on" link may be added between two tasks of the Line map, and which saved
// links draw an arrow (MIP-3148). Pure.
import type { TaskGraph } from "../../types";
import type { Schedule } from "../../utils/computeSchedule";

export type LinkCheck = "ok" | "self" | "already" | "loop";

/** May `waiting` start to wait on `first`? A loop is refused here: the server only refuses
 *  the direct reverse link. */
export const linkCheck = (
    schedule: Schedule,
    graph: TaskGraph,
    first: number,
    waiting: number
): LinkCheck => {
    if (first === waiting) return "self";
    const edges = graph.dependencyEdges;
    if (
        schedule.byId.get(waiting)?.waitingOn.includes(first) ||
        edges.some((e) => e.blockerTaskId === first && e.blockedTaskId === waiting)
    )
        return "already";
    // Everything that waits on `waiting`, step by step: `first` among it would close a loop.
    // The schedule carries the links of parent tasks down, the raw links those through closed
    // tasks and tasks outside the graph.
    const next = new Map<number, number[]>();
    const add = (from: number, to: number) => {
        const list = next.get(from);
        if (list) list.push(to);
        else next.set(from, [to]);
    };
    for (const s of schedule.tasks) for (const p of s.waitingOn) add(p, s.taskId);
    for (const e of edges) add(e.blockerTaskId, e.blockedTaskId);
    const seen = new Set<number>([waiting]);
    const stack = [waiting];
    while (stack.length) {
        for (const id of next.get(stack.pop() as number) ?? []) {
            if (id === first) return "loop";
            if (!seen.has(id)) {
                seen.add(id);
                stack.push(id);
            }
        }
    }
    return "ok";
};

/** The saved link that says exactly "`waiting` waits on `first`". None when the arrow comes
 *  from a link on a parent task, which is removed there. */
export const directLinkId = (graph: TaskGraph, first: number, waiting: number): number | null =>
    graph.dependencyEdges.find((e) => e.blockerTaskId === first && e.blockedTaskId === waiting)
        ?.dependencyId ?? null;

/** "+" on its own: with Ctrl or Cmd it is the browser's zoom. */
export const plainPlus = (e: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
}) => e.key === "+" && !e.ctrlKey && !e.metaKey && !e.altKey;
