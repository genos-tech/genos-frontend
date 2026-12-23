import axios from "axios";

import { ANALYTICS_EVENTS } from "../../../../services/analytics";
import { authApi } from "../../../../services/api";
import { trackProductEvent } from "../../../../services/productEvents";
import { UserProps } from "../../../../types/admin";

/**
 * Create a real (not init/empty) sub-task from the diagram, parented
 * to `parentTaskId`. The user can rename inline on the new node.
 * Returns the new task's id so the canvas can drop the node in
 * immediately without waiting for a project refetch.
 *
 * Mirrors the create payload `TaskMasterView.post` expects. Sprint and
 * milestone are inferred server-side from the parent task chain (see
 * the bridge in `_bridge_milestone_to_parent`).
 */
export const createDiagramSubtask = async (
    myself: UserProps,
    projectId: number,
    parentTaskId: number,
    accessToken: string | null,
    // Default title for the new row. The canvas passes "New task" when
    // the parent is a milestone (the child reads as a task in that
    // milestone, not a sub-task), and "New sub-task" otherwise.
    title: string = "New sub-task"
): Promise<
    { ok: true; taskId: number; displayId: string | null } | { ok: false; error: string }
> => {
    try {
        const api = authApi(accessToken);
        if (!api) return { ok: false, error: "Unauthorized." };
        const res = await api.post("/task/", {
            team: myself.teamId,
            project: projectId,
            assignee: myself.userId,
            reporter: myself.userId,
            title,
            priority: null,
            effort_level: null,
            status: "Open",
            // An empty body, not the default template scaffold (MIP-799): this
            // node is made with one click and usually only renamed, so the
            // scaffold's prompts would be stored as if the author had written
            // them. The full create form still offers the templates.
            content: [],
            due_date: null,
            start_date: null,
            links: null,
            tags: [],
            chat_type: null,
            chat_id: null,
            thread_id: null,
            parent_task_id: parentTaskId,
            // root_task_id auto-derived by the post-save signal.
            root_task_id: null,
            is_init_task: false,
        });
        const id = res.data?.task?.task_id;
        if (typeof id !== "number") {
            return { ok: false, error: "Backend did not return a task id." };
        }
        trackProductEvent(ANALYTICS_EVENTS.TASK_CREATED);
        // The POST handler mirrors PUT / getProjectTasks and surfaces the
        // human-readable "<code>-<n>" id. Return it so the canvas can drop
        // the new node in with its real display id instead of flashing
        // "#<id>" while an optimistic node waits for a reload.
        const rawDisplayId = res.data?.task?.displayId;
        const displayId =
            typeof rawDisplayId === "string" && rawDisplayId !== "" ? rawDisplayId : null;
        return { ok: true, taskId: id, displayId };
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            return {
                ok: false,
                error:
                    (error.response?.data as { error?: string } | undefined)?.error ??
                    "Failed to create sub-task.",
            };
        }
        return { ok: false, error: "Unexpected error." };
    }
};
