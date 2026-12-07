import axios from "axios";

import {
    cacheFullTask,
    getCachedFullTask,
    invalidateCachedFullTask,
} from "../../../db/services/task-full.service";
import { allowTaskView, purgeTaskView } from "../../../db/services/task-view.service";
import { authApi } from "../../../services/api";
import { emitRequestError } from "../../../services/requestErrorNotifier";
import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { refetchedOverStaleCopy, servedFromCache } from "./servedFromCache";
import { clearTaskLoadFailure, recordTaskLoadFailure } from "./taskLoadFailure";
import { inFlightTaskKey, inFlightTaskLoads } from "./taskLoadInFlight";
import { storedFieldsOf } from "./taskSaveFields";

// Defensive scrub for stale cache entries: strip any negative-id
// "in-flight" attachment that leaked into IDB before the
// `sendUpdatedSpecificTask` cache write started filtering them out.
// Without this, a stale negative-id row would resurrect on every load
// and the next save would re-POST it (creating a duplicate file on
// the server every drop until the cache entry is naturally evicted).
const scrubInFlightAttachments = (task: TaskProps): TaskProps => ({
    ...withStoredProject(task),
    attachments: (task.attachments ?? []).filter((a) => a.attachment_id >= 0),
});

// The server's project of a copy that does not say it yet (a fresh answer, or a cache row from
// before the field): its `project` is the stored one then (MIP-2524). The same for the
// fields a save compares against (MIP-2917).
const withStoredProject = (task: TaskProps): TaskProps => ({
    ...task,
    storedProjectId: task.storedProjectId ?? task.project?.projectId,
    storedFields: task.storedFields ?? storedFieldsOf(task),
});

// Concurrent callers for the same task share ONE load (the IndexedDB read, the
// request and the IndexedDB write), see `taskLoadInFlight`. The result is shared
// too: callers must treat the returned array and task as read-only.
// `forceRefresh` never joins a running load (it asks for the server's copy).
export const loadSpecificTask = (
    myself: UserProps,
    projectId: number,
    taskId: number,
    accessToken: string | null,
    options?: { forceRefresh?: boolean; expectedMinUpdatedAt?: string | null }
): Promise<TaskProps[]> =>
    inFlightTaskLoads.get(
        inFlightTaskKey(taskId, myself?.teamId, projectId, options?.expectedMinUpdatedAt),
        () => fetchSpecificTask(myself, projectId, taskId, accessToken, options),
        { forceRefresh: options?.forceRefresh }
    );

// Always an array: `[]` when the task could not be loaded (request failed, no
// auth token, IndexedDB error). Callers read `.length` straight away, and a
// failed load used to resolve `undefined` and make each of them throw (MIP-987).
const fetchSpecificTask = async (
    myself: UserProps,
    projectId: number,
    taskId: number,
    accessToken: string | null,
    options?: { forceRefresh?: boolean; expectedMinUpdatedAt?: string | null }
): Promise<TaskProps[]> => {
    // A note with no task (or a link with a broken id) asks for task `null`: nothing to load,
    // and nothing to send (the server answers such a request with an error, MIP-2957).
    if (!Number.isInteger(taskId) || taskId <= 0) return [];
    let hadStaleCopy = false;
    try {
        if (!options?.forceRefresh) {
            const cached = await getCachedFullTask(taskId);
            if (cached) {
                // Freshness guard: when the caller knows a baseline
                // timestamp (typically the row's `updatedAt` from the
                // project task list, which was just refreshed), trust
                // the cache only when its `updatedAt` is at least that
                // recent. A mismatch means a teammate (or a backend
                // job like the PR-merge auto-closer) wrote a newer
                // version we haven't observed — fall through to the
                // API to pick it up.
                const expected = options?.expectedMinUpdatedAt;
                if (
                    !expected ||
                    (cached.updatedAt != null && String(cached.updatedAt) >= String(expected))
                ) {
                    clearTaskLoadFailure(taskId);
                    const answer = [scrubInFlightAttachments(cached)];
                    servedFromCache.add(answer);
                    return answer;
                }
                hadStaleCopy = true;
            }
        }

        const api = authApi(accessToken);
        if (api) {
            // `attachments=meta` skips the server's base64 inlining —
            // attachments arrive as `file` (storage path) + `file_url`
            // and previews lazy-load from /media/ instead of shipping
            // every attachment byte inside the JSON (and the IDB cache
            // entry). See useAttachmentPreviews.resolvePreview.
            const query: string = `team_id=${myself.teamId}&project_id=${projectId}&task_id=${taskId}&attachments=meta`;
            // 403/404 are answered by the pane itself (a panel that says why), so the generic
            // toast is off for this request; the other failures keep theirs below.
            const res = await api.get(`/task/getTask/?${query}`, { suppressErrorToast: true });
            const data = res.data;
            if (!Array.isArray(data)) return [];
            clearTaskLoadFailure(taskId);
            allowTaskView(taskId);
            const tasks = (data as TaskProps[]).map(withStoredProject);
            if (tasks[0]) await cacheFullTask(tasks[0]);
            if (hadStaleCopy) refetchedOverStaleCopy.add(tasks);
            return tasks;
        } else {
            console.error("Unauthorized. Auth toke is not found.");
        }
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            console.error("API error:", error.response?.status, error.response?.data);
            const status = error.response?.status;
            if (status === 403 || status === 404) {
                recordTaskLoadFailure(taskId, "refused");
                // No copy of a task the server refuses stays on the device.
                await Promise.all([invalidateCachedFullTask(taskId), purgeTaskView(taskId)]);
            } else {
                recordTaskLoadFailure(taskId, "failed");
                // What the interceptor would have toasted. No response = the offline banner's.
                if (status != null && status !== 401) {
                    emitRequestError(status >= 500 ? "serverError" : "requestFailed");
                }
            }
        } else {
            recordTaskLoadFailure(taskId, "failed");
            console.error("Unexpected error:", error);
        }
    }
    return [];
};
