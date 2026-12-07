import type { UserProps } from "../../../types/admin";
import type { TaskProps, TaskTableProps } from "../../../types/tasks";

// Where `loadTask` finds the draw-from-this-device step. `cachedTaskDraw` fills it when the
// task pane's code loads, so none of it is part of the app's first load.
export const cachedDraw: {
    current:
        | ((myself: UserProps, taskId: number, row?: TaskTableProps) => Promise<TaskProps | null>)
        | null;
} = { current: null };
