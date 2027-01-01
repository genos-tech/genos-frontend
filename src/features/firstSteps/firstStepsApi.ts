import { authApi } from "../../services/api";

/** `GET /agent/first-steps/` (MIP-4187): has an AI app connected, and what did it write first. */
export type FirstStepsApp = "claude" | "chatgpt" | null;

export interface FirstRecordStep {
    title: string;
    done: boolean;
}

export interface FirstRecord {
    kind: "task" | "note";
    app: FirstStepsApp;
    at: string;
    title: string;
    display_id?: string;
    task?: { task_id: number; project_id: number };
    note?: {
        note_type: 1 | 2 | 3;
        note_id: number;
        team_folder?: boolean;
        project_id?: number;
        task_id?: number | string | null;
        chat_type?: number;
        chat_id?: string;
        thread_id?: string | null;
    };
    preview?: string;
    steps: FirstRecordStep[];
    counts: { tasks: number; steps: number; notes: number; decisions: number };
}

export interface FirstStepsState {
    connected: boolean;
    app: FirstStepsApp;
    record: FirstRecord | null;
}

/** null when there is no answer: the page keeps what it knew and asks again. */
export const fetchFirstSteps = async (
    accessToken: string | null,
    teamId: string
): Promise<FirstStepsState | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.get<FirstStepsState>("/agent/first-steps/", {
            params: { team_id: teamId },
            // Asked every few seconds: a dropped one is not worth a message.
            suppressErrorToast: true,
        });
        return typeof res.data?.connected === "boolean" ? res.data : null;
    } catch {
        return null;
    }
};
