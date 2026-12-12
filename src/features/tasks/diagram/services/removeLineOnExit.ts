/** The two removals of a graph line, for a page that is going away: axios is abandoned with the
 *  page, a `fetch` with `keepalive` is not. Fire and forget. */
const send = (accessToken: string | null, path: string, method: string, body?: object): void => {
    if (!accessToken || typeof fetch !== "function") return;
    try {
        void fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, {
            method,
            keepalive: true,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
            },
            body: body && JSON.stringify(body),
        }).catch(() => undefined);
    } catch {
        // Never let this break a page transition.
    }
};

export const removeDependencyOnExit = (accessToken: string | null, dependencyId: number): void =>
    send(accessToken, `/task/dependency/${dependencyId}/`, "DELETE");

export const removeParentOnExit = (accessToken: string | null, childTaskId: number): void =>
    send(accessToken, "/task/", "PUT", {
        task_id: childTaskId,
        parent_task_id: null,
        milestone: null,
    });
