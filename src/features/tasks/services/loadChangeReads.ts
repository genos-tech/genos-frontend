import axios from "axios";

import { authApi } from "../../../services/api";

/** One thing an AI app session read before a change, as `GET /task/activity/reads/` sends it. */
export type ChangeReadItem =
    | { type: "task"; task_id: number; display_id: string; title: string; path?: string }
    | {
          type: "note";
          note_id: number;
          note_type: "personal" | "task" | "chat";
          title: string;
          is_decision?: boolean;
          path?: string;
      }
    | { type: "chat_thread"; chat_id: string; thread_id?: string; path?: string };

/** A link already on the task (its source thread, chat or note). `title` is the chat's or note's name. */
export type ChangeReadAnchor = {
    anchor_type: "thread" | "chat" | "note";
    anchor_id: string;
    title?: string;
    path?: string;
};

export type ChangeReads = {
    /** `null` when the switch is off or there is nothing to say. */
    change: { activity_id: number; app?: string } | null;
    read_before: ChangeReadItem[];
    earlier_in_session: number;
    anchors: ChangeReadAnchor[];
};

/**
 * What the AI app session read just before one history row's change (MIP-2833). Asked only when
 * the card is opened, never when the history loads. Resolves to `null` when the request failed, so
 * the card falls back to the plain tooltip text; an answer with nothing to show is a value.
 */
export const loadChangeReads = async (
    taskId: number,
    activityId: number,
    accessToken: string | null
): Promise<ChangeReads | null> => {
    try {
        const api = authApi(accessToken);
        if (!api) return null;
        const params = new URLSearchParams({
            task_id: String(taskId),
            activity_id: String(activityId),
        });
        const res = await api.get(`/task/activity/reads/?${params.toString()}`);
        const d = res.data as Partial<ChangeReads> | null;
        if (!d || typeof d !== "object") return null;
        return {
            change: d.change ?? null,
            read_before: Array.isArray(d.read_before) ? d.read_before : [],
            earlier_in_session:
                typeof d.earlier_in_session === "number" ? d.earlier_in_session : 0,
            anchors: Array.isArray(d.anchors) ? d.anchors : [],
        };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            console.error("loadChangeReads API error:", error.response?.status);
        }
        return null;
    }
};
