import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { loadSpecificTask } from "./loadSpecificTask";
import { servedFromCache } from "./servedFromCache";
import { inFlightTaskChecks, taskCheckKey } from "./taskLoadInFlight";

const attachmentIds = (task: TaskProps): string =>
    (task.attachments ?? [])
        .map((a) => a.attachment_id)
        .sort((a, b) => a - b)
        .join(",");

/**
 * For a view that SHOWS a task: if `loaded` (a `loadSpecificTask` answer) came from the cache, ask
 * the server and resolve its copy when it differs; otherwise resolve null.
 *
 * The cache's updated time cannot be trusted alone (MIP-2752). A cold page load has no newer time to
 * compare with, and a tab holding an old copy stamps it with the time of its own save, so files added
 * on another device stayed hidden for good. The file list is therefore compared as well.
 */
export const revalidateCachedTask = async (
    myself: UserProps,
    projectId: number,
    loaded: TaskProps[],
    accessToken: string | null
): Promise<TaskProps | null> => {
    if (!servedFromCache.has(loaded)) return null;
    const shown = loaded[0];
    if (shown?.id == null) return null;
    const [fresh] = await inFlightTaskChecks.get(
        taskCheckKey(shown.id, myself.teamId, projectId),
        () =>
            loadSpecificTask(myself, projectId, shown.id!, accessToken, {
                forceRefresh: true,
            })
    );
    if (!fresh) return null;
    const unchanged =
        String(fresh.updatedAt) === String(shown.updatedAt) &&
        attachmentIds(fresh) === attachmentIds(shown) &&
        // A change to a repeat does not move the updated time of its tasks (MIP-4106).
        JSON.stringify(fresh.repeat ?? null) === JSON.stringify(shown.repeat ?? null);
    return unchanged ? null : fresh;
};
