import { tasks } from "../locales/en/tasks";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withTasks = createSection("tasks", tasks);

/** For a parameter that takes the catalog with this section in it. */
export type TasksMessages = Messages & { tasks: typeof tasks };
