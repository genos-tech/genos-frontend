import axios from "axios";

import { authApi } from "../../../../../services/api";
import { UserProps } from "../../../../../types/admin";
import { TodoGroupProps } from "../../../../../types/chat";

/** What a bounded answer says about itself (MIP-2842). */
export type TodoWindowInfo = {
    /** Every group from this day on is in the answer. */
    fullSince: string;
    /** The oldest day the server looks back to. */
    from: string;
    /** The groups (and their items) older than `fullSince` that were left out: all finished. */
    older: { groups: number; items: number };
};

/** Ask for recent and still-open groups only. `onWindow` is not called when the server answers
 *  with the whole list. */
export type TodoWindowRequest = ({ recentDays: number } | { fullSince: string }) & {
    onWindow: (info: TodoWindowInfo) => void;
};

export const loadTodoGroups = async (
    myself: UserProps,
    accessToken: string | null,
    from?: string,
    to?: string,
    window?: TodoWindowRequest
): Promise<TodoGroupProps[] | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return;
        }
        const params: string[] = [`team_id=${myself.teamId}`];
        if (from) params.push(`from=${from}`);
        if (to) params.push(`to=${to}`);
        if (window) {
            params.push(
                "recentDays" in window
                    ? `recent_days=${window.recentDays}`
                    : `full_since=${window.fullSince}`
            );
        }
        const res = await api.get(`/todo/groups/?${params.join("&")}`);
        if (window && !Array.isArray(res.data)) {
            const { groups, ...info } = res.data as TodoWindowInfo & { groups: TodoGroupProps[] };
            window.onWindow(info);
            return groups;
        }
        return res.data as TodoGroupProps[];
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error("API error:", error.response?.status, error.response?.data);
        } else {
            console.error("Unexpected error:", error);
        }
    }
};
