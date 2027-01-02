import { authApi } from "../../services/api";

/**
 * `POST /project/first/` (MIP-4355): the project a new person's first task goes in. The server
 * makes it only when they have none, so asking twice is safe.
 *
 * null when there is no answer, the demo, or a server without the route.
 */
export const ensureFirstProject = async (
    accessToken: string | null,
    teamId: string,
    name: string
): Promise<number | null> => {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.post<{ projectId?: unknown }>(
            "/project/first/",
            { team_id: teamId, name },
            // The Tasks page opens either way.
            { suppressErrorToast: true }
        );
        const id = res.data?.projectId;
        return typeof id === "number" ? id : null;
    } catch {
        return null;
    }
};
