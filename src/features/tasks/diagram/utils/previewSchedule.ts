// The schedule as it would be with one due date changed (MIP-3147): what the Line map draws
// while a dot is being moved. Pure: nothing is saved and the graph given is not changed.
import type { TaskGraph } from "../types";
import { computeSchedule, type Schedule } from "./computeSchedule";

export const previewSchedule = (
    graph: TaskGraph,
    current: Schedule,
    taskId: number,
    dueIso: string
): Schedule =>
    computeSchedule(
        {
            ...graph,
            tasks: graph.tasks.map((t) =>
                Number(t.id) === taskId ? { ...t, dueDate: dueIso } : t
            ),
        },
        current.today ?? dueIso,
        // The sprint end is only known from the schedule when it is the date in use.
        {
            sprintEnd: current.targetSource === "sprintEnd" ? current.target : null,
            workingDays: current.workingDays,
        }
    );
