import axios from "axios";
import { Socket } from "socket.io-client";

import { cacheFullTask, invalidateCachedFullTask } from "../../../db/services/task-full.service";
import { getMessages } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { authApi } from "../../../services/api";
import { emitRequestError } from "../../../services/requestErrorNotifier";
import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { wasRefusedFile } from "../../safety/filterLine/uploadRefusals";
import { collaboratorRefusalText, refusedCollaboratorId } from "../utils/collaboratorRefusal";
import { toServerTimestamp } from "../utils/serverTimestamp";
import { addTask } from "./addTask";
import { collaboratorsAfterMove } from "./collaboratorsAfterMove";
import { forgetCachedSubtree } from "./forgetCachedSubtree";
import { isRetryableSaveError } from "./isRetryableSaveError";
import { showMoveNotice } from "./moveNotice";
import { emitTaskMetadataSaved, emitTasksBulkChanged } from "./taskEvents";
import { forgetInFlightTask } from "./taskLoadInFlight";
import {
    beginFieldSave,
    changedSaveFields,
    copyIsBehindServer,
    fieldsInFlight,
    recordAfterSave,
    storedFieldsOf,
    taskSaveFields,
} from "./taskSaveFields";
import { TaskSaveRefusedError } from "./taskSaveRefusedError";
import { uploadTaskAttachments } from "./uploadTaskAttachments";

// PUT the task. The server's HTTP 400 is a REFUSAL: it read the request and
// declined it, so nothing was stored and any copy of the task that already
// shows the new value is wrong. That is the one outcome the callers cannot
// ignore, so it leaves here as a `TaskSaveRefusedError` after the reason has
// been shown. Scoped to this one call on purpose: a 400 from anything later
// in the save (the attachment upload, the PM card sync) says nothing about
// whether the task was stored.
//
// What the person reads, in order of preference:
//   1. the translated sub-task message, for that one `code` (kept from
//      before: it explains the rule better than the raw sentence). A move
//      to a project where the task's assignee (or a sub-task's) could not
//      work it (`assignee_not_on_destination`, MIP-1597) falls under 3: the
//      server's sentence names the tasks by display id;
//   2. a collaborator who could not open the task (MIP-1567): the server's
//      sentence again, but with the person's name instead of their id;
//   3. the server's own `error` sentence, shown as-is (English, whatever the
//      UI language: it names the exact field and id, which is what makes it
//      useful);
//   4. nothing extra, when the body has no single sentence (the serializer's
//      field -> [messages] map). The response interceptor has already raised
//      the generic "couldn't complete" toast for every 400, so they are not
//      left without a signal, and the caller still puts its state back.
// A reason is emitted AFTER that generic toast, and the snackbar keeps only
// the newest, so the reason is what stays on screen.
const putTask = async (
    api: NonNullable<ReturnType<typeof authApi>>,
    body: Record<string, unknown>,
    setErrorMessage?: (value: string) => void,
    collaborators?: UserProps[]
) => {
    try {
        return await api.put("/task/", body);
    } catch (error: unknown) {
        if (!axios.isAxiosError(error) || error.response?.status !== 400) throw error;
        console.error("HTTP 400 error:", error.response?.data);
        const data = error.response?.data as { error?: unknown; code?: unknown } | undefined;
        const code = typeof data?.code === "string" ? data.code : null;
        const serverText = typeof data?.error === "string" && data.error ? data.error : null;
        const reason =
            code === "subtask_project_move_forbidden"
                ? withTasks(getMessages()).tasks.errors.subTaskProjectMoveForbidden
                : (collaboratorRefusalText(serverText, collaborators) ?? serverText);
        if (reason) emitRequestError("serverMessage", reason);
        // A 400 with nothing to say keeps the callback's old fallback text.
        setErrorMessage?.(reason ?? withTasks(getMessages()).tasks.errors.messageIdExists);
        throw new TaskSaveRefusedError(reason, code, refusedCollaboratorId(serverText));
    }
};

export const sendUpdatedSpecificTask = async (
    socket: Socket | null,
    myself: UserProps,
    updatedTask: TaskProps,
    // True ONLY on a metadata save (status / title / assignee / priority /
    // effort / due), not on body autosaves or switch-persist saves: what shows
    // this task is told to re-read it. The CALLER knows which path it is;
    // `taskBodyEdited` cannot say, as the collaborative editor's Yjs
    // initial-sync `onChange` flips it after every task load.
    metadataSave: boolean,
    accessToken: string | null,
    setErrorMessage?: (value: string) => void,
    options?: {
        // False when this save does not edit the start date (a table / board
        // inline edit), so the PUT must not mention it at all. Defaults to
        // true: a save from the open task sends whatever the working copy
        // holds (see `start_date` below).
        sendStartDate?: boolean;
        // Called when this save MOVED the task to another project and the
        // server dropped collaborators who cannot open it there (MIP-1587),
        // with the ones that remain. The full-task cache row is already
        // written without them; the caller's working copy is not, and the
        // next save would send them again and be refused.
        onCollaboratorsPruned?: (kept: UserProps[]) => void;
        // Called when the PUT stored NOTHING and no `TaskSaveRefusedError` is thrown: this
        // function swallows those failures, and a caller that cannot tell would count the words
        // in the body as saved (MIP-2443). `retry` is false when sending it again cannot help.
        onNotSaved?: (retry: boolean, error?: unknown) => void;
        // False: the description is not part of this save (MIP-2806).
        sendContent?: boolean;
        // The PUT stored the task in `projectId` (MIP-2524): the working copy's
        // `storedProjectId` is now that.
        onStoredProject?: (projectId: number) => void;
        // The task had been moved elsewhere since this copy was read: the server kept it there,
        // saved the rest, and this copy must be reloaded from `projectId` (MIP-2524).
        onStaleProject?: (projectId: number) => void;
        // The PUT is over, stored or not answered (MIP-2917). `update` turns the record a copy
        // holds NOW into the one it should hold, for every copy from the same read as
        // `previous` (the record this save compared against). Not called for a refusal.
        onStoredFields?: (
            update: (
                record: Record<string, string> | undefined
            ) => Record<string, string> | undefined,
            previous: Record<string, string> | undefined
        ) => void;
        // Fields to send whatever the record says (MIP-2917): the ones the person edited.
        alsoSend?: Iterable<string>;
        // True when `alsoSend` is everything the person edited (a table cell): the fields
        // other saves are carrying are then not added, as this copy may be from before them.
        onlyEdited?: boolean;
    }
) => {
    const errMsgs = withTasks(getMessages()).tasks.errors;
    let stored = false;
    try {
        if (!updatedTask.project?.projectName) {
            if (setErrorMessage) {
                setErrorMessage(errMsgs.projectIdNotSpecified);
            }
            options?.onNotSaved?.(false);
            return [];
        }

        const api = authApi(accessToken);

        if (api) {
            // Only what the person changed since this copy was read: a copy older than a change
            // made elsewhere (another tab, an agent, a table edit) put that change back with
            // every save, the status included (MIP-2917). A project move sends everything,
            // as before: the server settles a move's milestone, tags and people itself.
            const fields = taskSaveFields(updatedTask, options?.sendStartDate !== false);
            const moved =
                updatedTask.storedProjectId != null &&
                String(updatedTask.storedProjectId) !== String(updatedTask.project.projectId);
            const sentFields = moved
                ? fields
                : changedSaveFields(
                      fields,
                      updatedTask.storedFields,
                      new Set([
                          ...(options?.alsoSend ?? []),
                          ...(updatedTask.id != null && !options?.onlyEdited
                              ? fieldsInFlight(Number(updatedTask.id))
                              : []),
                      ])
                  );
            const taskBody = {
                task_id: updatedTask.id,
                team: myself.teamId,
                project: updatedTask.project.projectId,
                // What `project` was when this copy was read: equal to it means the person did
                // not move the task, so a different stored project is not undone (MIP-2524).
                base_project: updatedTask.storedProjectId,
                ...sentFields,
                // Only a status the person just picked: re-sending the stored id could
                // write back a label the server has since cleared (MIP-2493).
                ...(updatedTask.customStatusPick != null
                    ? { custom_status: updatedTask.customStatusPick }
                    : {}),
                // A task that never had a description comes back with `body: null`: reading
                // `.length` of it threw and the whole save was lost (MIP-2572).
                // Null is "leave the stored description" (MIP-2806).
                content:
                    options?.sendContent !== false && updatedTask.body?.length
                        ? updatedTask.body
                        : null,
            };
            const endFieldSave =
                updatedTask.id != null
                    ? beginFieldSave(Number(updatedTask.id), Object.keys(sentFields))
                    : () => new Set<string>();
            // The record on `updatedTask` is the one this save compared against.
            const previous = updatedTask.storedFields;
            let res: Awaited<ReturnType<typeof putTask>>;
            let contested = new Set<string>();
            try {
                res = await putTask(api, taskBody, setErrorMessage, updatedTask.collaborators);
            } catch (error) {
                // No refusal and no answer: the server may hold these values or not.
                if (!(error instanceof TaskSaveRefusedError)) {
                    options?.onStoredFields?.(
                        (record) =>
                            recordAfterSave(record, sentFields, {
                                stored: false,
                                contested: new Set(),
                            }),
                        previous
                    );
                }
                throw error;
            } finally {
                contested = endFieldSave();
            }
            stored = true;
            // Right away, before anything is awaited: from here the save is no longer in
            // flight, so a save made next has only the record to compare against.
            if (res) {
                // A task moved elsewhere (MIP-2524) had the rest saved, but its answer is
                // not taken as the record: the sent fields are simply sent again.
                const answered = !res.data?.staleProject;
                const serverTask = res.data?.task;
                options?.onStoredFields?.(
                    (record) =>
                        recordAfterSave(record, sentFields, {
                            stored: answered,
                            serverTask,
                            contested,
                        }),
                    previous
                );
            }

            // MIP-2524: the task is in another project now. This copy's project, milestone,
            // tags and so on are old: nothing of it goes to the caches or the chat card.
            const staleProjectId: number | null = res?.data?.staleProject
                ? (res.data.task?.project ?? null)
                : null;

            // The save's own updated time, in the form the caches use. The
            // working copy's `updatedAt` is from BEFORE the save, so it is
            // only the fallback for an answer that carries no readable time.
            const savedAt = toServerTimestamp(res?.data?.task?.ts_updated_at);

            // The answer holds another value than this copy for a field the save did not send:
            // the copy is older than the stored task (MIP-2917). The change made elsewhere is
            // kept, and this copy must not go to the caches as the task, with this save's
            // time on it: every later open would show the old value.
            const behind =
                staleProjectId == null && copyIsBehindServer(fields, sentFields, res?.data?.task);
            // A save that did not send the start date (a table edit) caches the stored one, not
            // this copy's, which may be an older cached value (MIP-2917).
            const cachedStartDate: string | null | undefined =
                !("start_date" in fields) && res?.data?.task && "start_date" in res.data.task
                    ? (res.data.task.start_date ?? null)
                    : updatedTask.startDate;

            // Set when this PUT MOVED the task between projects; the response
            // is the only place the SOURCE project id survives.
            const movedFromProjectId: number | null = res?.data?.movedFromProjectId ?? null;
            // A move drops the collaborators who cannot open the task in the
            // destination, so the working copy no longer matches the server.
            // Settled BEFORE the cache write below so the row is stored right.
            let keptCollaborators: UserProps[] | null = null;
            if (
                res &&
                movedFromProjectId != null &&
                (updatedTask.collaborators?.length ?? 0) > 0
            ) {
                keptCollaborators = await collaboratorsAfterMove({
                    myself,
                    accessToken,
                    task: updatedTask,
                    storedCollaboratorIds: res.data?.task?.collaborators,
                });
            }
            const prunedCollaborators =
                keptCollaborators !== null &&
                keptCollaborators.length < (updatedTask.collaborators?.length ?? 0)
                    ? keptCollaborators
                    : null;

            if (res && staleProjectId != null) {
                if (updatedTask.id != null) {
                    await invalidateCachedFullTask(updatedTask.id);
                    forgetInFlightTask(updatedTask.id);
                }
            } else if (res && behind) {
                if (updatedTask.id != null) {
                    await invalidateCachedFullTask(updatedTask.id);
                    forgetInFlightTask(updatedTask.id);
                }
                if (prunedCollaborators) options?.onCollaboratorsPruned?.(prunedCollaborators);
                if (movedFromProjectId != null) {
                    options?.onStoredProject?.(updatedTask.project.projectId);
                }
            } else if (res) {
                // Mirror the freshly-PUT task into the full-task IDB
                // cache so the next `loadSpecificTask` reflects the
                // edit without a network refetch. Covers both
                // metadata-only and body-edit paths.
                //
                // CRITICAL: strip negative-id (in-flight) attachments
                // before caching. They're client-side constructs with
                // `File` payloads, not server-side rows; persisting
                // them causes a vicious cycle — `loadSpecificTask`
                // returns the stale negative-id row from cache, the
                // user's next drop appends to that array, and the
                // subsequent save's `uploadTaskAttachments` loop POSTs
                // BOTH the stale row and the new file (two POSTs per
                // drop). The negative-id rows survive only in
                // `tmpCurrentTaskContent` for the duration of the
                // upload round-trip — that's correct in-memory
                // behaviour, but they must never leak into IDB.
                const cacheableTask = {
                    ...updatedTask,
                    // The body was not sent: the cache takes the stored one, not this copy's,
                    // which may be older (MIP-2806).
                    ...(options?.sendContent === false && Array.isArray(res.data?.task?.content)
                        ? { body: res.data.task.content }
                        : {}),
                    startDate: cachedStartDate,
                    customStatusPick: undefined,
                    storedProjectId: updatedTask.project.projectId,
                    // A repeat stays in the project it was set in (MIP-4106).
                    repeat: movedFromProjectId != null ? null : updatedTask.repeat,
                    attachments: (updatedTask.attachments ?? []).filter(
                        (a) => a.attachment_id >= 0
                    ),
                    // The time the server stamped on THIS save (MIP-948);
                    // `updatedTask.updatedAt` is from when the task was
                    // opened. Both caches below carry the same one.
                    ...(savedAt ? { updatedAt: savedAt } : {}),
                    ...(prunedCollaborators ? { collaborators: prunedCollaborators } : {}),
                };
                // The fields as stored now, for the next save from this cache row (MIP-2917).
                cacheableTask.storedFields = storedFieldsOf(cacheableTask);
                for (const key of contested) delete cacheableTask.storedFields?.[key];
                await cacheFullTask(cacheableTask);
                // A `getTask` still running from before this save holds the
                // pre-save task: nobody arriving from now on may join it.
                if (cacheableTask.id != null) forgetInFlightTask(cacheableTask.id);
                if (prunedCollaborators) options?.onCollaboratorsPruned?.(prunedCollaborators);
                if (movedFromProjectId != null) {
                    options?.onStoredProject?.(updatedTask.project.projectId);
                }
            }

            if (res && staleProjectId == null) {
                const newly_mentioned_user_ids: string[] = res.data.newly_mentioned_user_ids ?? [];
                const all_mentioned_user_ids: string[] =
                    res.data.all_mentioned_user_ids ?? newly_mentioned_user_ids;
                const removed_user_ids: string[] = res.data.removed_user_ids ?? [];
                if (
                    socket &&
                    (newly_mentioned_user_ids.length > 0 || removed_user_ids.length > 0)
                ) {
                    socket.emit("task_body_mention", {
                        task_id: updatedTask.id,
                        task_title: updatedTask.title,
                        project_id: updatedTask.project.projectId,
                        project_name: updatedTask.project.projectName,
                        display_id: updatedTask.displayId,
                        ts_mentioned_at: res.data.task.ts_updated_at,
                        // `newly_*` drives the real-time per-user toast,
                        // `all_*` is written to the v3 `Activity` row so
                        // prior recipients keep their feed entry, and
                        // `removed_*` triggers a DELETE when the body
                        // has zero mentions left.
                        newly_mentioned_user_ids,
                        all_mentioned_user_ids,
                        removed_user_ids,
                    });
                }
            }

            // A metadata save: what shows this task re-reads it. The
            // project chat's card is rewritten and pushed by the api (MIP-2483).
            // Attachments and the IDB row mirror live OUTSIDE this guard —
            // they must always run, including for body-edit saves and saves
            // where the editor's Yjs initial-sync onChange spuriously marked
            // the body dirty even though the user only dropped a file.
            // Scoping the upload to this guard caused the "file disappears
            // with no POST in backend" bug: the PUT succeeded but
            // `uploadTaskAttachments` was skipped, then `useSendUpdatedTask`'s
            // post-save merge stripped the now-orphaned negative-id rows.
            if (res && metadataSave && staleProjectId == null) {
                emitTaskMetadataSaved();
            }

            // A copy older than the stored task leaves the list row alone: the list is pulled
            // again instead, so it shows the stored values rather than this copy's (MIP-2917).
            if (res && behind) emitTasksBulkChanged(updatedTask.project.projectId);

            if (res && updatedTask && staleProjectId == null && !behind) {
                // When the user clears the due date (TBD), the
                // local `daysLeft` is whatever the previous due
                // date computed to (e.g. -1 for a row that was
                // already expired). Persisting that into IDB makes
                // the table flash "Expired" on next render until a
                // fresh fetch overwrites it. Treat empty/null due
                // date as "no days-left" so the cached row matches
                // what the backend will later return.
                const hasDueDate = !!updatedTask.dueDate;
                addTask({
                    id: String(updatedTask.id),
                    // Preserve the human-readable displayId on the
                    // cached row so a subsequent re-render of
                    // DraggableTaskRow keeps showing "<code>-<n>"
                    // instead of falling back to "#<id>".
                    displayId: updatedTask.displayId ?? null,
                    title: updatedTask.title,
                    priority: updatedTask.priority.priority,
                    effortLevel: updatedTask.effortLevel.level,
                    createdDate: updatedTask.createdDate || null,
                    updatedAt: savedAt ?? (updatedTask.updatedAt || null),
                    dueDate: updatedTask.dueDate,
                    // Mirror start_date into the IDB row so the
                    // optimistic local update survives the next
                    // cache read (without this, the freshly-set
                    // value would disappear on re-render).
                    startDate: cachedStartDate ?? null,
                    daysLeft: hasDueDate ? updatedTask.daysLeft || null : null,
                    status: updatedTask.status.status,
                    customStatusId: updatedTask.customStatusId,
                    assigneeId: updatedTask.assignee?.userId ?? null,
                    assigneeEmail: updatedTask.assignee?.userEmail ?? null,
                    assigneeName: updatedTask.assignee?.userName ?? null,
                    assigneeImgPath: updatedTask.assignee?.avatarImgPath ?? null,
                    // Null stays null: `String(null)` is the text "null", and
                    // the table finds root rows with `parentTaskId == null`, so
                    // that row showed nowhere until a sync replaced it. A sync
                    // that ran while this PUT was in flight has already moved
                    // the checkpoint past the save, so none ever would
                    // (MIP-943).
                    parentTaskId:
                        updatedTask.parentTaskId != null ? String(updatedTask.parentTaskId) : null,
                    threadId: updatedTask.threadId,
                    tags: updatedTask.tags,
                    concatTags: updatedTask.concatTags || null,
                    teamId: myself.teamId,
                    projectId: updatedTask.project.projectId,
                    isMilestone: updatedTask.isMilestone ?? false,
                    milestoneId: updatedTask.milestoneId ?? null,
                    sprintId: updatedTask.sprintId ?? null,
                    // Mirror custom-field values into the IDB row so
                    // the table keeps showing a fresh edit across a
                    // cache read (same rationale as startDate above).
                    customFieldValues: updatedTask.customFieldValues,
                    // Not a field of the save, but the row is written whole (MIP-4106).
                    repeat: movedFromProjectId != null ? null : updatedTask.repeat,
                });
            }

            if (res) {
                // `TaskProps.id` is typed as optional, but by this point
                // we've already issued a `PUT /task/` against it and
                // mirrored the row into IndexedDB, so a missing id here
                // would mean we sent a malformed request upstream. Bail
                // out instead of forwarding `undefined` to the upload
                // helper (whose signature requires a real task id).
                if (updatedTask.id == null) return [];

                const uploadAttachments = await uploadTaskAttachments(
                    updatedTask.id,
                    updatedTask.attachments,
                    accessToken
                );

                // The cache write at line 80 happened BEFORE the upload,
                // so for in-flight rows it persisted the negative-id
                // File-bearing version. Invalidate after upload so the
                // next `loadSpecificTask` refetches the persisted shape
                // (positive ids, server paths, base64) — otherwise
                // reopening the task would render File-backed previews
                // for already-saved rows and a subsequent save would
                // try to re-upload them.
                // Also when the content filter refused a file: the cached copy must not keep
                // its row (MIP-3694).
                if (
                    uploadAttachments.length > 0 ||
                    updatedTask.attachments.some((a) => wasRefusedFile(a.file))
                ) {
                    await invalidateCachedFullTask(updatedTask.id);
                    forgetInFlightTask(updatedTask.id);
                }

                // A project move rewrote more than the row above: the task's
                // sub-tasks came along, every moved row got a fresh
                // `<CODE>-<n>`, and both projects' tables are now short or
                // long a sub-tree. Re-pull both rather than trying to mirror
                // a server-side cascade into IndexedDB from here. The
                // response is the only place the SOURCE project id survives.
                if (movedFromProjectId != null) {
                    // The sub-tasks' cached copies still list the collaborators
                    // the move dropped (MIP-1587); forget them first, while the
                    // source project's rows still say which tasks travelled.
                    await forgetCachedSubtree(updatedTask.id, movedFromProjectId);
                    emitTasksBulkChanged(movedFromProjectId);
                    emitTasksBulkChanged(updatedTask.project.projectId);
                    // What the move cost other people (task-note owners, people
                    // who filed the moved tasks), when the server says so.
                    showMoveNotice(res.data);
                }

                if (staleProjectId != null) {
                    // Both lists: the one that still shows the task and the one it is in.
                    emitTasksBulkChanged(updatedTask.project.projectId);
                    emitTasksBulkChanged(staleProjectId);
                    options?.onStaleProject?.(staleProjectId);
                }

                return uploadAttachments;
            }
        } else {
            options?.onNotSaved?.(true);
            console.error("Unauthorized. Auth toke is not found.");
            if (setErrorMessage) {
                setErrorMessage(errMsgs.unauthorizedNoToken);
            }
        }
    } catch (error: unknown) {
        // The refusal has been reported (see `putTask`); callers put their
        // own state back.
        if (error instanceof TaskSaveRefusedError) throw error;
        // A failure AFTER the PUT (an attachment upload) leaves the task itself stored.
        if (!stored) options?.onNotSaved?.(isRetryableSaveError(error), error);
        if (axios.isAxiosError(error)) {
            if (error.response?.status === 400) {
                console.error("HTTP 400 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(errMsgs.messageIdExists);
                }
            } else if (error.response?.status === 401) {
                console.error("HTTP 401 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(errMsgs.unauthorizedPleaseLogin);
                }
            } else {
                console.error("API error:", error.response?.status, error.response?.data);
            }
        } else {
            console.error("Unexpected error:", error);
        }
    }
};
