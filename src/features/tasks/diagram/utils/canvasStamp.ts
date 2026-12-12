import type { TaskGraph } from "../types";

/**
 * What the canvas's cards and lines were last built from (MIP-3164). The canvas stays mounted
 * while another view is on screen and is not redrawn there; this says, on the way back, whether
 * it has anything to redraw. Values are compared by identity: the data hook makes a new graph
 * object for every change.
 */
export type CanvasStamp = {
    graph: TaskGraph | null;
    /** The data's layout requests so far (a load, a refresh, a delete starting or ending). */
    request: number;
    hideClosed: boolean;
    /** The "you are here" card. */
    previewTaskId: number | null | undefined;
    highlightAssigneeId: number | string | null | undefined;
    /** The project's sprints, shown on milestone cards. */
    sprints: unknown;
    projectName: string | null | undefined;
    /** The dictionary (the untitled-card word). */
    words: unknown;
};

/**
 * "keep": show the canvas as it is. "redraw": build the cards again and leave the camera.
 * "fit": build them again and frame the graph, as for the hide-closed toggle and a first load.
 */
export const canvasReturnPlan = (
    drawn: CanvasStamp | null,
    now: CanvasStamp,
    fitRequested: boolean
): "keep" | "redraw" | "fit" => {
    if (!now.graph) return "keep";
    if (!drawn) return "fit";
    if (drawn.hideClosed !== now.hideClosed) return "fit";
    if (fitRequested && drawn.request !== now.request) return "fit";
    const changed = (Object.keys(now) as (keyof CanvasStamp)[]).some(
        (key) => !Object.is(drawn[key], now[key])
    );
    return changed ? "redraw" : "keep";
};
