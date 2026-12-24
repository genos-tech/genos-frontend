import axios from "axios";

import { authApi } from "../../../services/api";
import { PROJECT_READ } from "../../../services/projectRead";
import { UserProps } from "../../../types/admin";
import { rememberProjectTags } from "./projectTagsMemory";

export const loadProjectTags = async (
    myself: UserProps,
    projectId: number,
    accessToken: string | null
) => {
    try {
        const api = authApi(accessToken);
        if (api && projectId) {
            const query: string = `team_id=${myself.teamId}&project_id=${projectId}`;
            const res = await api.get(`/project/tag/?${query}`, PROJECT_READ);
            if (Array.isArray(res.data)) rememberProjectTags(myself.teamId, projectId, res.data);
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
