import axios from "axios";

import { authApi } from "../../../../services/api";
import { MilestoneResponse } from "../types";
import { MilestoneRefusalHooks, reportMilestoneRefusal } from "./milestoneRefusal";

export type CreateMilestoneInput = {
    projectId: number;
    title: string;
    // Chat-thread origin when the milestone is created from a DM/GM/MDM
    // thread — stored on the backing task row server-side (same columns
    // as task creation). Omit / null for every other entry point.
    chatType?: number | null;
    chatId?: string | null;
    threadId?: string | null;
    sprintId?: number | null;
    // Grouping folder (MIP-847). Omit / null for unfiled. Must belong to
    // `projectId`.
    folderId?: number | null;
    description?: unknown;
    status?: string;
    statusCode?: number | null;
    priority?: string | null;
    priorityCode?: number | null;
    effortLevel?: string | null;
    effortLevelCode?: number | null;
    dueDate?: string | null;
    tags?: unknown;
    // Initial external links to seed the milestone with. Same shape as
    // `UpdateMilestoneInput.links`; usually empty on creation.
    links?: unknown;
    reporterId?: number | string | null;
    assigneeIds?: Array<number | string>;
    // Custom-field values picked in the create form — seeded onto the
    // milestone's backing task row server-side.
    customFieldValues?: Record<string, string | string[]>;
    // Collaborator user ids picked in the create form — seeded onto the
    // milestone's backing task M2M server-side.
    collaborators?: Array<number | string>;
    // The empty task the create form saved when it opened. It counted
    // toward the monthly limit, and the milestone takes that count over.
    draftTaskId?: number | null;
};

export const createMilestone = async (
    input: CreateMilestoneInput,
    accessToken: string | null,
    refusal?: MilestoneRefusalHooks
): Promise<MilestoneResponse | undefined> => {
    try {
        const api = authApi(accessToken);
        if (api) {
            const res = await api.post("/milestone/", {
                project_id: input.projectId,
                title: input.title,
                chat_type: input.chatType ?? null,
                chat_id: input.chatId ?? null,
                thread_id: input.threadId ?? null,
                sprint_id: input.sprintId ?? null,
                folder_id: input.folderId ?? null,
                description: input.description ?? null,
                status: input.status ?? "Open",
                status_code: input.statusCode ?? null,
                priority: input.priority ?? null,
                priority_code: input.priorityCode ?? null,
                effort_level: input.effortLevel ?? null,
                effort_level_code: input.effortLevelCode ?? null,
                due_date: input.dueDate ?? null,
                links: input.links ?? null,
                tags: input.tags ?? null,
                reporter_id: input.reporterId ?? null,
                assignee_ids: input.assigneeIds ?? [],
                ...(input.customFieldValues != null
                    ? { custom_field_values: input.customFieldValues }
                    : {}),
                ...(input.collaborators != null ? { collaborators: input.collaborators } : {}),
                ...(input.draftTaskId != null ? { draft_task_id: input.draftTaskId } : {}),
            });
            return res.data;
        }
        console.error("Unauthorized. Auth token is not found.");
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error("API error:", error.response?.status, error.response?.data);
            reportMilestoneRefusal(error, refusal);
        } else {
            console.error("Unexpected error:", error);
        }
    }
};
