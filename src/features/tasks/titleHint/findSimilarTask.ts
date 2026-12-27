import { authApi } from "../../../services/api";

/** The task or milestone the title looks like (`services/task_title_hint.py`). */
export type SimilarTask = {
    taskId: number;
    displayId: string;
    title: string;
    status: string;
    customStatusId: number | null;
    isMilestone: boolean;
};

export type TitleHintQuestion = {
    projectId: number;
    title: string;
    /** Where the new task goes: never named as its own double. */
    parentTaskId?: number | null;
    milestoneId?: number | null;
};

/** Compares words only: no AI, no credits. Rejects on a failed or aborted request. */
export const findSimilarTask = async (
    accessToken: string | null,
    question: TitleHintQuestion,
    signal?: AbortSignal
): Promise<SimilarTask | null> => {
    const api = authApi(accessToken);
    if (!api) throw new Error("Unauthorized");
    const { data } = await api.post<{ task?: SimilarTask | null }>("/task/titleHint/", question, {
        signal,
        suppressErrorToast: true,
    });
    return data?.task ?? null;
};
