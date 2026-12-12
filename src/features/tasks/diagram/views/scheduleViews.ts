import { PanelLoadFailed } from "../../../../components/ui/feedback/ScreenLoadFailed";
import { lazyScreen } from "../../../../utils/preloadableLazy";
import type { ScheduleViewDef } from "./taskGraphViews";

/** The schedule views that are built. With none, the task graph shows no switch. The tab names
 *  come from the catalog (`t.tasks.diagram.views`); `label` is the English fallback. */
export const SCHEDULE_VIEWS: readonly ScheduleViewDef[] = [
    {
        id: "lineMap",
        label: "Line map",
        ownSummary: true,
        Component: lazyScreen(() => import("./lineMap/LineMapView"), PanelLoadFailed),
    },
    {
        id: "workload",
        label: "Workload",
        ownSummary: true,
        Component: lazyScreen(() => import("./WorkloadView"), PanelLoadFailed),
    },
    {
        id: "runway",
        label: "Runway",
        Component: lazyScreen(() => import("./RunwayView"), PanelLoadFailed),
    },
];

/** The same views one level up, for the milestone graph of a project (MIP-3136). */
export const PROJECT_SCHEDULE_VIEWS: readonly ScheduleViewDef[] = [
    {
        id: "lineMap",
        label: "Line map",
        ownSummary: true,
        Component: lazyScreen(() => import("./ProjectLineMapView"), PanelLoadFailed),
    },
    {
        id: "workload",
        label: "Workload",
        ownSummary: true,
        Component: lazyScreen(() => import("./WorkloadView"), PanelLoadFailed),
    },
    {
        id: "runway",
        label: "Runway",
        ownSummary: true,
        Component: lazyScreen(() => import("./ProjectRunwayView"), PanelLoadFailed),
    },
];
