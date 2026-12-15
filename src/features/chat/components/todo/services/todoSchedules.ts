import axios from "axios";

import { authApi } from "../../../../../services/api";
import { UserProps } from "../../../../../types/admin";
import { TodoItemProps, TodoScheduleProps } from "../../../../../types/chat";

// Mirrors todoItems.ts: thin axios wrappers over /todo/schedules/,
// mapping the client's camelCase to the server's snake_case request body.
// Reads come back already camelCased by ToDoScheduleSerializer.

export const loadTodoSchedules = async (
    accessToken: string | null,
    myself: UserProps
): Promise<TodoScheduleProps[] | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const res = await api.get("/todo/schedules/", {
            params: { team_id: myself.teamId },
        });
        return res.data as TodoScheduleProps[];
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "loadTodoSchedules API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("loadTodoSchedules unexpected error:", error);
        }
    }
};

export interface CreateTodoScheduleInput {
    title: string;
    rrule: string;
    startDate: string;
    categoryId?: number | null;
    isActive?: boolean;
}

export const createTodoSchedule = async (
    accessToken: string | null,
    myself: UserProps,
    input: CreateTodoScheduleInput
): Promise<TodoScheduleProps | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const res = await api.post("/todo/schedules/", {
            team_id: myself.teamId,
            title: input.title,
            rrule: input.rrule,
            start_date: input.startDate,
            category_id: input.categoryId ?? null,
            is_active: input.isActive ?? true,
        });
        return res.data as TodoScheduleProps;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "createTodoSchedule API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("createTodoSchedule unexpected error:", error);
        }
    }
};

export interface UpdateTodoSchedulePatch {
    title?: string;
    rrule?: string;
    startDate?: string;
    categoryId?: number | null;
    isActive?: boolean;
    // `null` re-arms the rule (resets the cursor so it can fire again today).
    lastMaterializedDate?: string | null;
}

export const updateTodoSchedule = async (
    accessToken: string | null,
    scheduleId: number,
    patch: UpdateTodoSchedulePatch
): Promise<TodoScheduleProps | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const body: Record<string, unknown> = {};
        if (patch.title !== undefined) body.title = patch.title;
        if (patch.rrule !== undefined) body.rrule = patch.rrule;
        if (patch.startDate !== undefined) body.start_date = patch.startDate;
        if (patch.categoryId !== undefined) body.category_id = patch.categoryId;
        if (patch.isActive !== undefined) body.is_active = patch.isActive;
        if (patch.lastMaterializedDate !== undefined)
            body.last_materialized_date = patch.lastMaterializedDate;
        const res = await api.patch(`/todo/schedules/${scheduleId}/`, body);
        return res.data as TodoScheduleProps;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "updateTodoSchedule API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("updateTodoSchedule unexpected error:", error);
        }
    }
};

export const deleteTodoSchedule = async (
    accessToken: string | null,
    scheduleId: number
): Promise<boolean> => {
    try {
        const api = authApi(accessToken);
        if (!api) return false;
        await api.delete(`/todo/schedules/${scheduleId}/`);
        return true;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "deleteTodoSchedule API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("deleteTodoSchedule unexpected error:", error);
        }
        return false;
    }
};

// Claiming a day (MIP-3052). A schedule's item for a day is created by whichever client gets here
// first: two tabs, browsers or devices that opened the app together each saw "not done today" and
// each created it. The server moves the schedule's cursor to `date` in one conditional update and,
// in the same transaction, creates the item. A client that claimed and then created in a second
// request could stop between them (the computer going back to sleep), and the day was lost.
export interface ClaimTodoScheduleDayResult {
    // True for the one call that got the day.
    claimed: boolean;
    // The schedule as the server holds it now (a client that lost adopts its cursor).
    schedule: TodoScheduleProps;
    // The to-do the server made with the claim; null when it made none (the claim was lost, or
    // the day already had it). Absent from an api that predates it: the caller creates the item.
    item?: TodoItemProps | null;
}

// Undefined when the request failed (offline, server error): nothing was claimed.
export const claimTodoScheduleDay = async (
    accessToken: string | null,
    scheduleId: number,
    date: string
): Promise<ClaimTodoScheduleDayResult | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const res = await api.post(`/todo/schedules/${scheduleId}/claim/`, {
            date,
            create_item: true,
        });
        return res.data as ClaimTodoScheduleDayResult;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "claimTodoScheduleDay API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("claimTodoScheduleDay unexpected error:", error);
        }
    }
};

// The winner's way back when creating the item failed: the cursor returns to `previous`, only
// while it is still `date`, so the next open creates the item. Resolves the schedule as it is now.
export const releaseTodoScheduleDay = async (
    accessToken: string | null,
    scheduleId: number,
    date: string,
    previous: string | null
): Promise<TodoScheduleProps | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const res = await api.delete(`/todo/schedules/${scheduleId}/claim/`, {
            data: { date, previous },
        });
        return (res.data as { schedule: TodoScheduleProps }).schedule;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error(
                "releaseTodoScheduleDay API error:",
                error.response?.status,
                error.response?.data
            );
        } else {
            console.error("releaseTodoScheduleDay unexpected error:", error);
        }
    }
};
