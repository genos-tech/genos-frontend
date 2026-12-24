import { useEffect, useState } from "react";
import axios from "axios";

import { useAuth } from "../../../context/authState";
import { authApi } from "../../../services/api";
import { PROJECT_READ } from "../../../services/projectRead";
import type { ProjectProps } from "../../../types/tasks";

// One question per project at a time: a task view has several blocks that ask together.
const asking = new Map<number, Promise<boolean>>();

const askServer = (projectId: number, accessToken: string | null): Promise<boolean> => {
    const pending = asking.get(projectId);
    if (pending) return pending;
    const api = authApi(accessToken);
    if (!api) return Promise.resolve(false);
    const question = api
        .get(`/projects/${projectId}/statuses/`, { suppressErrorToast: true })
        .then(() => false)
        .catch((error: unknown) => {
            const status = axios.isAxiosError(error) ? error.response?.status : undefined;
            return PROJECT_READ.quietStatuses.some((refused) => refused === status);
        })
        .finally(() => asking.delete(projectId));
    asking.set(projectId, question);
    return question;
};

/**
 * Whether the member is outside this project: they may hold one of its tasks, but the project's
 * create buttons and pickers are not theirs to use (MIP-3620).
 *
 * The project list answers for a listed project. For one it does not list (a hidden project, or
 * an archived one) the server is asked. Until there is an answer the member counts as inside.
 */
export const useIsOutsideProject = (
    projectId: number | null | undefined,
    teamProjects: readonly ProjectProps[] | undefined
): boolean => {
    const { accessToken } = useAuth();
    const listed = teamProjects?.find((p) => p.projectId === projectId);
    const unlisted = projectId != null && !listed && !!teamProjects?.length;
    const [answer, setAnswer] = useState<{ projectId: number; outside: boolean } | null>(null);
    const hasToken = Boolean(accessToken);

    useEffect(() => {
        if (!unlisted || !hasToken) return;
        let cancelled = false;
        void askServer(projectId, accessToken).then((outside) => {
            if (!cancelled) setAnswer({ projectId, outside });
        });
        return () => {
            cancelled = true;
        };
        // A renewed token is no reason to ask again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unlisted, projectId, hasToken]);

    if (listed) return listed.isJoined === false;
    return unlisted && answer?.projectId === projectId && answer.outside;
};
