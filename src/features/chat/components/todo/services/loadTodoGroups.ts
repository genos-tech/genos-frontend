import axios from "axios";

import { authApi } from "../../../../../services/api";
import { UserProps } from "../../../../../types/admin";
import { TodoGroupProps } from "../../../../../types/chat";

/** What a bounded answer says about itself (MIP-2918). */
export type TodoWindowInfo = {
    /** Every day from this one on is whole. */
    doneSince: string;
    /** `doneSince` for the next "Load more"; `null` when nothing older is left. */
    nextDoneSince: string | null;
    /** The completed to-dos (and their days) that were left out. */
    older: { items: number; groups: number };
};

/** Ask for every open to-do and only recent completed ones. `wholeDays` are older days wanted
 *  whole. `onWindow` is not called when the server answers with the whole list. */
export type TodoWindowRequest = ({ doneDays: number } | { doneSince: string }) & {
    wholeDays?: string[];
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
                "doneDays" in window
                    ? `done_days=${window.doneDays}`
                    : `done_since=${window.doneSince}`
            );
            if (window.wholeDays?.length) {
                params.push(`whole_days=${window.wholeDays.join(",")}`);
            }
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

/** The day a to-do is on now, for a link whose day no longer holds it. */
export const loadTodoItemDay = async (
    accessToken: string | null,
    itemId: number
): Promise<string | undefined> => {
    try {
        const res = await authApi(accessToken)?.get(`/todo/items/${itemId}/`);
        return (res?.data as { localDate?: string } | undefined)?.localDate;
    } catch (error: unknown) {
        // Deleted, or not this person's: the link has nowhere to go.
        console.error(
            "To-do lookup failed:",
            axios.isAxiosError(error) ? error.response?.status : error
        );
    }
};
