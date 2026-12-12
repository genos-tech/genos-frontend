import axios from "axios";

import { authApi } from "../../../../services/api";
import { TaskProps } from "../../../../types/tasks";

/**
 * Minimal PATCH-like helper for the diagram. The backend's
 * `TaskMasterView.put` already strips `None` from the incoming
 * payload, so we just include the fields we want to change and pass
 * `task_id`. Avoids forcing the diagram to assemble a full
 * `TaskProps` (it only has `TaskTableProps`-shaped data on hand).
 *
 * Used for: rename, set start/due date, re-parent (via parent_task_id), and every other
 * write of a field or two.
 */
export type TaskPatchPayload = {
    title?: string;
    start_date?: string | null;
    due_date?: string | null;
    status?: string;
    status_code?: number | null;
    /** One of the project's own statuses (MIP-2493). */
    custom_status?: number;
    parent_task_id?: number | null;
    assignee?: string;
    // milestone is explicitly nullable on the backend; surface it so
    // re-parenting across a milestone boundary works.
    milestone?: number | null;
    /** Replaces the stored list. */
    links?: TaskProps["links"];
};

export const patchTaskFields = async (
    taskId: number,
    patch: TaskPatchPayload,
    accessToken: string | null,
    // `quiet`: the caller says why itself, so the request layer shows no toast of its own.
    opts?: { quiet?: boolean }
): Promise<{ ok: boolean; error?: string; status?: number; code?: string }> => {
    try {
        const api = authApi(accessToken);
        if (!api) return { ok: false, error: "Unauthorized." };
        const body = { task_id: taskId, ...patch };
        if (opts?.quiet) await api.put("/task/", body, { suppressErrorToast: true });
        else await api.put("/task/", body);
        return { ok: true };
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            const data = error.response?.data as { error?: string; code?: string } | undefined;
            const msg = data?.error ?? "Failed to update task.";
            return { ok: false, error: msg, status: error.response?.status, code: data?.code };
        }
        return { ok: false, error: "Unexpected error." };
    }
};

/** The same write for a page that is going away: a `fetch` with `keepalive` outlives it,
 *  an axios call does not. Fire and forget. */
export const putTaskFieldsOnExit = (
    taskId: number,
    patch: TaskPatchPayload,
    accessToken: string | null
): void => {
    if (!accessToken || typeof fetch !== "function") return;
    try {
        void fetch(`${import.meta.env.VITE_API_BASE_URL}/task/`, {
            method: "PUT",
            keepalive: true,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ task_id: taskId, ...patch }),
        }).catch(() => undefined);
    } catch {
        // Never let this break a page transition.
    }
};
