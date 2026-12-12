// The finished work a schedule view shows while closed tasks are shown (MIP-3150). The views
// draw open work from the schedule; this is the rest. Pure.

import type { TaskTableProps } from "../../../../types/tasks";
import { isFinishedStatus } from "../../meta/taskStatuses";
import { effectiveStatusOf, selectAncestorVerdicts } from "../../utils/closedByAncestor";
import type { TaskGraph } from "../types";
import { computeHiddenTaskIds } from "./computeHiddenTaskIds";

/** Closed and rejected tasks of the graph, the root and milestone rows left out. "Finished" as
 *  the schedule reads it: an open task under a closed parent is done too, and carries the
 *  status it reads as. */
export const finishedTasks = (graph: TaskGraph): TaskTableProps[] => {
    const hidden = computeHiddenTaskIds(graph.tasks, graph.rootTaskId, false);
    const verdicts = selectAncestorVerdicts(graph.tasks);
    return graph.tasks.flatMap<TaskTableProps>((t) => {
        if (t.id == null || t.isMilestone === true) return [];
        const id = Number(t.id);
        const status = effectiveStatusOf(t, verdicts);
        if (id === graph.rootTaskId || hidden.has(id) || !isFinishedStatus(status)) return [];
        // Its own words (a custom status) only when the status is its own.
        return [status === t.status ? t : { ...t, status: status ?? null, customStatusId: null }];
    });
};
