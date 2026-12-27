import { useEffect, useState } from "react";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { findSimilarTask, type SimilarTask } from "./findSimilarTask";

/** Typing has stopped for this long. */
const PAUSE_MS = 500;
/** Shorter titles do not say which job it is. */
const MIN_CHARS = 3;

type Wanted = {
    title: string;
    projectId: number | undefined;
    parentTaskId: number | null | undefined;
    milestoneId: number | null | undefined;
};

/**
 * The task a half-written title looks like, asked for when typing pauses (MIP-4098). Until the next
 * answer the last one stays, so the line does not blink at each word; it goes at once when the
 * title is emptied or the project changes. A failed request says nothing: it is only a hint.
 */
export const useSimilarTask = (wanted: Wanted): SimilarTask | null => {
    const { projectId, parentTaskId, milestoneId } = wanted;
    const { accessToken } = useAuth();
    const { getToken } = useTokenSession(accessToken);
    const title = wanted.title.trim();
    const askable = projectId != null && title.length >= MIN_CHARS;
    const [answer, setAnswer] = useState<{ projectId: number; task: SimilarTask | null }>();

    useEffect(() => {
        if (!askable || projectId == null) {
            setAnswer(undefined);
            return;
        }
        const request = new AbortController();
        const timer = setTimeout(() => {
            findSimilarTask(
                getToken(),
                { projectId, title, parentTaskId, milestoneId },
                request.signal
            )
                .catch(() => null)
                .then((task) => {
                    if (!request.signal.aborted) setAnswer({ projectId, task });
                });
        }, PAUSE_MS);
        return () => {
            clearTimeout(timer);
            request.abort();
        };
    }, [askable, title, projectId, parentTaskId, milestoneId, getToken]);

    return askable && answer?.projectId === projectId ? answer.task : null;
};
