import type { ComponentType } from "react";

import type { TaskGraphData } from "../hooks/useTaskGraphData";
import type { Schedule } from "../utils/computeSchedule";

// The views the task graph can show (MIP-3113, plan MIP-2961). Graph is today's canvas and is
// always there; the schedule views (Runway, Line map, Workload) register themselves in
// `SCHEDULE_VIEWS` as they ship, each loaded on demand. The switch row shows only when two or
// more views are registered, so the frame can merge before the first schedule view.

export type TaskGraphViewId = "graph" | "runway" | "lineMap" | "workload";

export const TASK_GRAPH_VIEW_IDS: readonly TaskGraphViewId[] = [
    "graph",
    "runway",
    "lineMap",
    "workload",
];

/** What a schedule view is given: the same loaded data as the graph, and the schedule worked
 *  out from it. Nothing here loads anything, so switching views makes no request. */
export type TaskGraphViewProps = {
    data: TaskGraphData;
    schedule: Schedule;
    hideClosed: boolean;
    /** The signed-in person, so a view can put their row first. */
    myUserId?: string;
    /** A project's views only: each milestone's sprint end, by backing task id. */
    sprintEndByTaskId?: ReadonlyMap<number, string>;
    /** A project's views only: go one level down, to a milestone's own task graph. */
    onOpenMilestone?: (taskId: number) => void;
};

export type ScheduleViewDef = {
    id: Exclude<TaskGraphViewId, "graph">;
    /** The tab's name, from the catalog (`t.tasks.diagram.views`). */
    label: string;
    /** The view says its own verdict: the shared schedule headline is not drawn over it, and
     *  "hide closed" is not offered, because it changes nothing there. */
    ownSummary?: boolean;
    /** Wrap the view's module in `lazyScreen`, so its code is fetched when it is first shown. */
    Component: ComponentType<TaskGraphViewProps>;
};

/** An unknown or missing value (an old build, a view that was removed) opens Graph. */
export const parseTaskGraphView = (raw: unknown): TaskGraphViewId =>
    typeof raw === "string" && (TASK_GRAPH_VIEW_IDS as readonly string[]).includes(raw)
        ? (raw as TaskGraphViewId)
        : "graph";

/** The view to open: the person's default when it is registered, else Graph. */
export const initialTaskGraphView = (
    preferred: TaskGraphViewId,
    registered: readonly TaskGraphViewId[]
): TaskGraphViewId => (registered.includes(preferred) ? preferred : "graph");
