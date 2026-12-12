// How the Line map shows a task's status without words (MIP-3159): a colour and pattern for its
// line, and a shape for its dot. The shape says the same as the colour, for a reader who cannot
// tell the colours apart. Red means one thing only: late.
import { g } from "../../../../../theme/tokens";
import type { TaskInfo } from "./lineMapModel";

export type TaskLook = "todo" | "doing" | "waiting" | "done";

/** In progress wins over a blocker: somebody is on it. */
export const lookOf = (task: Pick<TaskInfo, "done" | "status" | "scheduled">): TaskLook => {
    if (task.done) return "done";
    const status = task.status.toLowerCase();
    if (status === "wip") return "doing";
    if (status === "pending" || status === "blocked" || task.scheduled.group === "waiting")
        return "waiting";
    return "todo";
};

/** The same colour for the line and the dot. */
export const LOOK_COLOR: Record<TaskLook, string> = {
    todo: g.text.tertiary,
    doing: g.info.solid,
    waiting: g.warning.solid,
    done: g.success.solid,
};
export const LATE_COLOR = g.danger.solid;

/** Done work steps back. */
export const lineOpacity = (look: TaskLook): number => (look === "done" ? 0.45 : 1);

/** Waiting is a row of round dots, everything else a solid line. */
export const lineDash = (look: TaskLook, width: number): string | undefined =>
    look === "waiting" ? `0.1 ${width * 1.7}` : undefined;

/** Widths of a line: the one that sets the end date is thicker. */
export const workWidth = (main: boolean): number => (main ? 9 : 5);
export const gapWidth = (main: boolean): number => (main ? 4 : 1.5);
