import axios from "axios";

import { ANALYTICS_EVENTS } from "../../../../services/analytics";
import { authApi } from "../../../../services/api";
import { trackProductEvent } from "../../../../services/productEvents";
import { UserProps } from "../../../../types/admin";

export const createEmptyTaskNote = async (
    myself: UserProps,
    parentNoteId: number | null,
    projectId: number,
    // Null: a note of the project itself, on no task.
    taskId: number | null,
    title: string,
    accessToken: string | null,
    // Initial body blocks (markdown import). Omitted = the usual
    // one-empty-paragraph placeholder. A brand-new note's Yjs doc is
    // empty, so the editor seeds from this REST body on first open.
    body?: unknown[]
) => {
    const initBody = body ?? [
        {
            type: "paragraph",
            props: {
                textColor: "default",
                textAlignment: "left",
                backgroundColor: "default",
            },
            content: [],
            children: [],
        },
    ];
    try {
        const api = authApi(accessToken);
        if (api) {
            const res = await api.post("/note/task/", {
                team_id: myself.teamId,
                user_id: myself.userId,
                parent_note_id: parentNoteId,
                project_id: projectId,
                task_id: taskId,
                title: title,
                body: initBody,
            });
            trackProductEvent(ANALYTICS_EVENTS.NOTE_CREATED);
            return res.data;
        } else {
            console.error("Unauthorized. Auth toke is not found.");
        }
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error("API error:", error.response?.status, error.response?.data);
        } else {
            console.error("Unexpected error:", error);
        }
    }
};
