import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Socket } from "socket.io-client";

import { invalidateCachedFullTask } from "../../db/services/task-full.service";
import { addTask } from "../../features/tasks/services/addTask";
import { emitTaskMetadataSaved } from "../../features/tasks/services/taskEvents";
import { forgetInFlightTask } from "../../features/tasks/services/taskLoadInFlight";
import {
    addMilestoneAssignee,
    createMilestone,
    createMilestoneFolder,
    CreateMilestoneInput,
    createSprint,
    CreateSprintInput,
    deleteMilestone,
    deleteMilestoneFolder,
    deleteSprint,
    loadMilestoneFavorites,
    loadMilestoneFolders,
    loadProjectMilestones,
    LoadProjectMilestonesOptions,
    loadProjectSprints,
    LoadProjectSprintsOptions,
    loadSprintConfig,
    lookupMilestone,
    markMilestoneOpened,
    moveMilestoneToSprint,
    removeMilestoneAssignee,
    setMilestoneFavorite,
    SprintConfigInput,
    updateMilestone,
    updateMilestoneFolder,
    UpdateMilestoneInput,
    updateSprint,
    UpdateSprintInput,
    upsertSprintConfig,
} from "../../features/tasks/sprint-milestone/services";
import type { ConvertedTaskRef } from "../../features/tasks/sprint-milestone/services/convertTaskMilestone";
import type { MilestoneRefusalHooks } from "../../features/tasks/sprint-milestone/services/milestoneRefusal";
import type { MilestoneMentionContext } from "../../features/tasks/sprint-milestone/services/updateMilestone";
import {
    Milestone,
    MilestoneFavorite,
    MilestoneFolder,
    Sprint,
    SprintConfig,
} from "../../features/tasks/sprint-milestone/types";
import { upsertMilestoneInList } from "../../features/tasks/sprint-milestone/utils/milestoneListState";
import { overlayPendingMilestoneDeletes } from "../../features/tasks/utils/pendingTaskDelete";
import { useTokenSession } from "../common/useTokenSession";
import { useUndoHidden } from "../common/useUndoableAction";

// Every milestone mutation goes through `_sync_backing_task` on the
// backend, which mirrors the milestone's status / dates / sprint /
// assignee / etc. onto the milestone's backing TaskMaster row. The
// two frontend IDB caches that store that row do NOT get touched by
// the milestone API roundtrip, though — so without this helper, any
// surface that reads the backing task (parent-task chip in
// TaskMainBlock, table row, diagram node) keeps replaying pre-update
// values from cache until the user hard-refreshes.
//
//   1. `invalidateCachedFullTask` clears the TaskProps blob that
//      `loadSpecificTask` returns to the parent-task / preview path.
//   2. `addTask` upserts a fresh TaskTableProps row into the project
//      table cache so table views also reflect the change.
//
// We synthesise the table-row from the fresh Milestone payload (which
// the backend `_sync_backing_task` just copied INTO the backing task,
// so it's the canonical source of truth right now). Single-assignee
// = oldest assignee, falling back to the reporter — same convention
// as the backend.
const syncMilestoneBackingTaskCaches = (milestone: Milestone): void => {
    if (milestone.taskId == null) return;
    void invalidateCachedFullTask(milestone.taskId);
    forgetInFlightTask(milestone.taskId);
    const firstAssignee = milestone.assignees?.[0];
    const reporter = milestone.reporter ?? null;
    void addTask({
        id: String(milestone.taskId),
        // Preserve the milestone's human-readable id on the IDB row.
        // Without this, every refreshMilestone() overwrites the cached
        // backing-task row with one missing `displayId`, so the next
        // table render of `DraggableTaskRow` falls back to "#<id>".
        displayId: milestone.displayId ?? null,
        title: milestone.title ?? null,
        priority: milestone.priority ?? null,
        effortLevel: milestone.effortLevel ?? null,
        createdDate: milestone.tsCreatedAt ?? null,
        updatedAt: milestone.tsUpdatedAt ?? null,
        dueDate: milestone.dueDate ?? null,
        startDate: milestone.startDate ?? null,
        daysLeft: null,
        status: milestone.status ?? null,
        assigneeId: firstAssignee?.userId
            ? String(firstAssignee.userId)
            : reporter?.userId
              ? String(reporter.userId)
              : null,
        assigneeEmail: firstAssignee?.email ?? reporter?.email ?? null,
        assigneeName: firstAssignee?.username ?? reporter?.username ?? null,
        assigneeImgPath: firstAssignee?.profileImageUrl ?? reporter?.profileImageUrl ?? null,
        parentTaskId: null,
        threadId: null,
        tags: (milestone.tags as never) ?? [],
        concatTags: null,
        teamId: milestone.teamId != null ? String(milestone.teamId) : null,
        projectId: milestone.projectId,
        isMilestone: true,
        milestoneId: milestone.milestoneId,
        sprintId: milestone.sprintId ?? null,
        // Backing-task custom-field values ride the milestone payload
        // (single source of truth is the backing row) — mirror them so
        // the table's custom columns survive a cache read.
        customFieldValues: milestone.customFieldValues ?? undefined,
    });
};

const removeMilestoneBackingTaskCaches = (taskId: number | null | undefined): void => {
    if (taskId == null) return;
    void invalidateCachedFullTask(taskId);
    forgetInFlightTask(taskId);
};

export interface SprintMilestoneManagementState {
    // Per-project sprint config (the cadence settings).
    sprintConfig: SprintConfig | null;
    setSprintConfig: (config: SprintConfig | null) => void;
    // All known sprints for the current project, keyed by projectId so
    // a project switch keeps neighbour data in cache for free.
    projectSprints: Record<number, Sprint[]>;
    setProjectSprints: (next: Record<number, Sprint[]>) => void;
    // Sprint the user is currently inspecting in the dashboard. Defaults
    // to the active sprint when sprints load.
    currentSprint: Sprint | null;
    setCurrentSprint: (s: Sprint | null) => void;

    // Milestones, keyed by projectId.
    projectMilestones: Record<number, Milestone[]>;
    setProjectMilestones: (next: Record<number, Milestone[]>) => void;
    /** Per project: the LAST milestone load failed (MIP-1906). `projectMilestones` then still
     *  holds the previous list, or has no key at all when the first load failed: never an
     *  invented empty list. A screen shows an error state with Retry from this. */
    milestonesFailed: Record<number, boolean>;
    currentMilestone: Milestone | null;
    setCurrentMilestone: (m: Milestone | null) => void;

    // Milestone folders (MIP-847), keyed by projectId. A milestone points at
    // one through `folderId`; folders do not nest.
    projectFolders: Record<number, MilestoneFolder[]>;
    loadFoldersForProject: (projectId: number) => Promise<MilestoneFolder[]>;
    createFolder: (projectId: number, name: string) => Promise<MilestoneFolder | null>;
    renameFolder: (
        folderId: number,
        projectId: number,
        name: string
    ) => Promise<MilestoneFolder | null>;
    /** Deleting a folder unfiles its milestones; nothing else is deleted. */
    removeFolder: (folderId: number, projectId: number) => Promise<boolean>;
    /** File a milestone into a folder of its project, or out of any (`null`). */
    moveMilestoneToFolder: (
        milestoneId: number,
        folderId: number | null
    ) => Promise<Milestone | null>;

    // Favorite milestones (MIP-1053), most recently opened first. Private to the
    // user and across teams: the sidebar shows the ones whose project it lists.
    milestoneFavorites: MilestoneFavorite[];
    isMilestoneFavorited: (milestoneId: number) => boolean;
    /** Star or unstar. Takes the milestone so the star shows at once, before the
     *  list is re-read from the server. */
    toggleMilestoneFavorite: (
        milestone: Pick<Milestone, "milestoneId" | "title" | "projectId" | "status"> &
            Partial<Pick<Milestone, "taskId" | "displayId">>
    ) => Promise<void>;
    /** The user opened a milestone: if it is a favorite it moves to the top. */
    noteMilestoneOpened: (milestoneId: number) => void;

    /** Something has shown milestones or sprints, so the open project's are kept loaded
     *  (MIP-2999). Until then a page that shows none does not read them. */
    projectExtrasDemanded: boolean;
    demandProjectExtras: () => void;

    // Mutation flags so other parts of the app can react.
    tsLastMilestonesLoaded: number | undefined;
    tsLastSprintsLoaded: number | undefined;

    // Loaders
    loadConfigForProject: (projectId: number) => Promise<SprintConfig | null>;
    saveConfig: (input: SprintConfigInput) => Promise<SprintConfig | null>;
    loadSprintsForProject: (
        projectId: number,
        opts?: LoadProjectSprintsOptions
    ) => Promise<Sprint[]>;
    /**
     * Same load as `loadSprintsForProject`, but says whether it worked:
     * `[]` from the one above is both "this project has no sprints" and "the
     * request failed", and the change-driven refresh must not record a token
     * for a load that failed.
     */
    refreshSprintsForProject: (
        projectId: number,
        opts?: LoadProjectSprintsOptions
    ) => Promise<boolean>;
    loadMilestonesForProject: (
        projectId: number,
        opts?: LoadProjectMilestonesOptions
    ) => Promise<Milestone[]>;
    refreshMilestone: (milestoneId: number) => Promise<Milestone | null>;
    /** Milestones that became tasks (MIP-1042), by their old id: filled when a read of
     *  one answers "converted", so an open preview or an old link can follow it. */
    convertedMilestones: Record<number, ConvertedTaskRef>;
    /** Drop a milestone from local state WITHOUT deleting it on the server (it became a task). */
    forgetMilestone: (milestoneId: number, projectId: number) => void;

    // CRUD
    createNewSprint: (input: CreateSprintInput) => Promise<Sprint | null>;
    updateExistingSprint: (input: UpdateSprintInput) => Promise<Sprint | null>;
    removeSprint: (sprintId: number, projectId: number) => Promise<boolean>;

    createNewMilestone: (
        input: CreateMilestoneInput,
        refusal?: MilestoneRefusalHooks
    ) => Promise<Milestone | null>;
    updateExistingMilestone: (
        input: UpdateMilestoneInput,
        projectId: number,
        socket?: Socket | null,
        mentionMeta?: Omit<MilestoneMentionContext, "socket" | "tsUpdatedAt">,
        opts?: { deferStateSync?: boolean; refusal?: MilestoneRefusalHooks }
    ) => Promise<Milestone | null>;
    /** The App-root state writes `updateExistingMilestone` performs by
     *  default (milestone-list upsert + currentMilestone mirror). A
     *  `deferStateSync` caller invokes this itself once its editing
     *  session goes idle. */
    applyMilestoneToState: (m: Milestone) => void;
    moveMilestone: (
        milestoneId: number,
        sprintId: number | null,
        projectId: number
    ) => Promise<Milestone | null>;
    removeMilestone: (milestoneId: number, projectId: number) => Promise<boolean>;

    assignMilestoneMember: (
        milestoneId: number,
        userId: number | string,
        projectId: number
    ) => Promise<Milestone | null>;
    unassignMilestoneMember: (
        milestoneId: number,
        userId: number | string,
        projectId: number
    ) => Promise<Milestone | null>;

    // Reset (used on team switch).
    initializeSprintMilestoneStates: () => void;
}

export const useSprintMilestoneManagement = (
    accessToken: string | null
): SprintMilestoneManagementState => {
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [sprintConfig, setSprintConfig] = useState<SprintConfig | null>(null);
    const [projectSprints, setProjectSprintsState] = useState<Record<number, Sprint[]>>({});
    const [currentSprint, setCurrentSprint] = useState<Sprint | null>(null);

    const [convertedMilestones, setConvertedMilestones] = useState<
        Record<number, ConvertedTaskRef>
    >({});
    const [rawProjectMilestones, setProjectMilestonesState] = useState<
        Record<number, Milestone[]>
    >({});
    // A milestone whose delete waits behind its Undo toast (MIP-1303) reads as
    // Deleted here, so the sidebar and the pickers drop it at once, like the table
    // does. Raw rows stay the truth for every write above and a refetch.
    const undoHidden = useUndoHidden();
    const projectMilestones = useMemo(
        () => overlayPendingMilestoneDeletes(rawProjectMilestones, undoHidden),
        [rawProjectMilestones, undoHidden]
    );
    // The newest raw list, for a loader that must hand back what is already loaded.
    const rawMilestonesRef = useRef(rawProjectMilestones);
    rawMilestonesRef.current = rawProjectMilestones;
    const [milestonesFailed, setMilestonesFailed] = useState<Record<number, boolean>>({});
    const [currentMilestone, setCurrentMilestone] = useState<Milestone | null>(null);
    const [projectFolders, setProjectFolders] = useState<Record<number, MilestoneFolder[]>>({});

    // Tracks the sprintId we last auto-selected as the default
    // `currentSprint`. Lets a reload re-point that default to the newly
    // active sprint when the active sprint rotates (a tab left open across
    // a sprint boundary) WITHOUT overriding a sprint the user explicitly
    // picked in the dashboard. `null` = nothing auto-selected yet.
    const autoSelectedSprintIdRef = useRef<number | null>(null);

    const [tsLastSprintsLoaded, setTsLastSprintsLoaded] = useState<number | undefined>(undefined);
    const [tsLastMilestonesLoaded, setTsLastMilestonesLoaded] = useState<number | undefined>(
        undefined
    );

    // Stays set through a team switch: the next page to need the lists is already open or soon is.
    const [projectExtrasDemanded, setProjectExtrasDemanded] = useState(false);
    const demandProjectExtras = useCallback(() => setProjectExtrasDemanded(true), []);

    const setProjectSprints = useCallback((next: Record<number, Sprint[]>) => {
        setProjectSprintsState(next);
    }, []);

    const setProjectMilestones = useCallback((next: Record<number, Milestone[]>) => {
        setProjectMilestonesState(next);
    }, []);

    const initializeSprintMilestoneStates = useCallback(() => {
        setSprintConfig(null);
        setProjectSprintsState({});
        setCurrentSprint(null);
        setProjectMilestonesState({});
        setConvertedMilestones({});
        setCurrentMilestone(null);
        setProjectFolders({});
        autoSelectedSprintIdRef.current = null;
        setTsLastSprintsLoaded(undefined);
        setTsLastMilestonesLoaded(undefined);
    }, []);

    const loadConfigForProject = useCallback(
        async (projectId: number): Promise<SprintConfig | null> => {
            const res = await loadSprintConfig(projectId, accessToken);
            const next = res?.config ?? null;
            setSprintConfig(next);
            return next;
        },
        [accessToken]
    );

    const saveConfig = useCallback(
        async (input: SprintConfigInput): Promise<SprintConfig | null> => {
            const res = await upsertSprintConfig(input, accessToken);
            const next = res?.config ?? null;
            setSprintConfig(next);
            return next;
        },
        [accessToken]
    );

    // `null` when the request failed, so a caller that has to tell that from
    // an empty project can (see `refreshSprintsForProject`).
    const loadSprintsChecked = useCallback(
        async (projectId: number, opts?: LoadProjectSprintsOptions): Promise<Sprint[] | null> => {
            const res = await loadProjectSprints(projectId, accessToken, opts);
            // A failed request (transient auth gap on a focus/interval
            // refresh, network blip) resolves to `undefined` — distinct from
            // a project that genuinely has zero sprints (`{ sprints: [] }`).
            // Bail WITHOUT touching state so a background refresh can never
            // blank out the picker/dashboard that already have good data.
            if (!res) return null;
            const sprints = res.sprints ?? [];
            setProjectSprintsState((prev) => ({ ...prev, [projectId]: sprints }));
            setTsLastSprintsLoaded(Date.now());

            // Sprint `status` is recomputed server-side from *today's date*
            // on every request (genos-api `_derive_status`), so re-loading is
            // how the active-sprint rotation reaches the client. Re-resolve
            // the default selection against the fresh list: the active sprint
            // when one exists, else the first upcoming one.
            const active = sprints.find((s) => s.status === "active");
            const upcoming = sprints.find((s) => s.status === "upcoming");
            const nextDefault = active ?? upcoming ?? null;
            setCurrentSprint((prev) => {
                // No selection yet, or we're now looking at a different
                // project: adopt the computed default and remember it.
                if (!prev || prev.projectId !== projectId) {
                    autoSelectedSprintIdRef.current = nextDefault?.sprintId ?? null;
                    return nextDefault;
                }
                // Still sitting on the sprint we auto-selected: follow the
                // rotation when the active sprint has moved on, otherwise
                // just swap in the fresh object so its status/dates (and the
                // dashboard's derived window) aren't stale.
                if (prev.sprintId === autoSelectedSprintIdRef.current) {
                    if (nextDefault && nextDefault.sprintId !== prev.sprintId) {
                        autoSelectedSprintIdRef.current = nextDefault.sprintId;
                        return nextDefault;
                    }
                    return sprints.find((s) => s.sprintId === prev.sprintId) ?? prev;
                }
                // The user explicitly picked a different sprint (e.g. to
                // inspect a past one) — keep their choice, but refresh the
                // object so its status/dates stay current.
                return sprints.find((s) => s.sprintId === prev.sprintId) ?? prev;
            });
            return sprints;
        },
        [accessToken]
    );

    const loadSprintsForProject = useCallback(
        async (projectId: number, opts?: LoadProjectSprintsOptions): Promise<Sprint[]> =>
            (await loadSprintsChecked(projectId, opts)) ?? [],
        [loadSprintsChecked]
    );

    const refreshSprintsForProject = useCallback(
        async (projectId: number, opts?: LoadProjectSprintsOptions): Promise<boolean> =>
            (await loadSprintsChecked(projectId, opts)) !== null,
        [loadSprintsChecked]
    );

    const loadMilestonesForProject = useCallback(
        async (projectId: number, opts?: LoadProjectMilestonesOptions): Promise<Milestone[]> => {
            const res = await loadProjectMilestones(projectId, accessToken, opts);
            // A failed request (`undefined`) is not an empty project (MIP-1906): keep what
            // was loaded, leave the key absent when nothing was, and say the load failed.
            if (!res) {
                setMilestonesFailed((prev) =>
                    prev[projectId] ? prev : { ...prev, [projectId]: true }
                );
                return rawMilestonesRef.current[projectId] ?? [];
            }
            const milestones = res.milestones ?? [];
            setProjectMilestonesState((prev) => ({ ...prev, [projectId]: milestones }));
            setMilestonesFailed((prev) =>
                prev[projectId] === false ? prev : { ...prev, [projectId]: false }
            );
            setTsLastMilestonesLoaded(Date.now());
            return milestones;
        },
        [accessToken]
    );

    const refreshMilestone = useCallback(
        async (milestoneId: number): Promise<Milestone | null> => {
            const found = await lookupMilestone(milestoneId, accessToken);
            if (found.kind === "converted") {
                setConvertedMilestones((prev) => ({ ...prev, [milestoneId]: found.task }));
            }
            const m = found.kind === "found" ? found.milestone : null;
            if (m) {
                setProjectMilestonesState((prev) => {
                    const list = prev[m.projectId] ?? [];
                    const next = list.some((x) => x.milestoneId === m.milestoneId)
                        ? list.map((x) => (x.milestoneId === m.milestoneId ? m : x))
                        : [m, ...list];
                    return { ...prev, [m.projectId]: next };
                });
                if (currentMilestone?.milestoneId === m.milestoneId) {
                    setCurrentMilestone(m);
                }
            }
            return m;
        },
        [accessToken, currentMilestone]
    );

    const createNewSprint = useCallback(
        async (input: CreateSprintInput): Promise<Sprint | null> => {
            const res = await createSprint(input, accessToken);
            if (res?.sprint) {
                setProjectSprintsState((prev) => {
                    const list = prev[input.projectId] ?? [];
                    return {
                        ...prev,
                        [input.projectId]: [...list, res.sprint].sort((a, b) =>
                            a.startDate.localeCompare(b.startDate)
                        ),
                    };
                });
            }
            return res?.sprint ?? null;
        },
        [accessToken]
    );

    const updateExistingSprint = useCallback(
        async (input: UpdateSprintInput): Promise<Sprint | null> => {
            const res = await updateSprint(input, accessToken);
            if (res?.sprint) {
                const updated = res.sprint;
                setProjectSprintsState((prev) => {
                    const list = prev[updated.projectId] ?? [];
                    return {
                        ...prev,
                        [updated.projectId]: list.map((s) =>
                            s.sprintId === updated.sprintId ? updated : s
                        ),
                    };
                });
                if (currentSprint?.sprintId === updated.sprintId) {
                    setCurrentSprint(updated);
                }
            }
            return res?.sprint ?? null;
        },
        [accessToken, currentSprint]
    );

    const removeSprint = useCallback(
        async (sprintId: number, projectId: number): Promise<boolean> => {
            const ok = await deleteSprint(sprintId, accessToken);
            if (ok) {
                setProjectSprintsState((prev) => {
                    const list = prev[projectId] ?? [];
                    return {
                        ...prev,
                        [projectId]: list.filter((s) => s.sprintId !== sprintId),
                    };
                });
                // Detach the deleted sprint from in-memory milestones
                // so the UI doesn't keep referencing it.
                setProjectMilestonesState((prev) => {
                    const list = prev[projectId] ?? [];
                    return {
                        ...prev,
                        [projectId]: list.map((m) =>
                            m.sprintId === sprintId ? { ...m, sprintId: null } : m
                        ),
                    };
                });
                if (currentSprint?.sprintId === sprintId) {
                    setCurrentSprint(null);
                }
            }
            return ok;
        },
        [accessToken, currentSprint]
    );

    const createNewMilestone = useCallback(
        async (
            input: CreateMilestoneInput,
            refusal?: MilestoneRefusalHooks
        ): Promise<Milestone | null> => {
            const res = await createMilestone(input, accessToken, refusal);
            if (res?.milestone) {
                setProjectMilestonesState((prev) => upsertMilestoneInList(prev, res.milestone));
            }
            return res?.milestone ?? null;
        },
        [accessToken]
    );

    // App-root state writes for a freshly-updated milestone, split out of
    // `updateExistingMilestone` so the milestone-body autosave loop can
    // DEFER them to the end of a typing session: `projectMilestones` feeds
    // the open preview's own `milestone` memo, so an upsert here re-renders
    // the whole App AND rebuilds the preview subtree — every 3s while the
    // user is still typing.
    const applyMilestoneToState = useCallback((m: Milestone) => {
        setProjectMilestonesState((prev) => upsertMilestoneInList(prev, m));
        setCurrentMilestone((prev) => (prev && prev.milestoneId === m.milestoneId ? m : prev));
    }, []);

    const updateExistingMilestone = useCallback(
        async (
            input: UpdateMilestoneInput,
            _projectId: number,
            socket?: Socket | null,
            mentionMeta?: Omit<MilestoneMentionContext, "socket" | "tsUpdatedAt">,
            opts?: { deferStateSync?: boolean; refusal?: MilestoneRefusalHooks }
        ): Promise<Milestone | null> => {
            let mentionCtx: MilestoneMentionContext | undefined;
            if (socket && mentionMeta) {
                // `tsUpdatedAt` comes from the server response; use a
                // placeholder so the socket event can stamp itself.
                mentionCtx = { socket, tsUpdatedAt: new Date().toISOString(), ...mentionMeta };
            }
            const res = await updateMilestone(input, accessToken, mentionCtx, opts?.refusal);
            if (res?.milestone) {
                // IDB cache writes are render-free — immediate on both paths.
                syncMilestoneBackingTaskCaches(res.milestone);
                // `deferStateSync` callers own calling `applyMilestoneToState`
                // (+ their table sync) when their editing session goes idle.
                if (!opts?.deferStateSync) {
                    applyMilestoneToState(res.milestone);
                    // Deferred saves are the body autosave, not a status change.
                    emitTaskMetadataSaved();
                }
            }
            return res?.milestone ?? null;
        },
        [accessToken, applyMilestoneToState]
    );

    const moveMilestone = useCallback(
        async (
            milestoneId: number,
            sprintId: number | null,
            _projectId: number
        ): Promise<Milestone | null> => {
            const res = await moveMilestoneToSprint(milestoneId, sprintId, accessToken);
            if (res?.milestone) {
                setProjectMilestonesState((prev) => upsertMilestoneInList(prev, res.milestone));
                if (currentMilestone?.milestoneId === res.milestone.milestoneId) {
                    setCurrentMilestone(res.milestone);
                }
                syncMilestoneBackingTaskCaches(res.milestone);
            }
            return res?.milestone ?? null;
        },
        [accessToken, currentMilestone]
    );

    const loadFoldersForProject = useCallback(
        async (projectId: number): Promise<MilestoneFolder[]> => {
            const res = await loadMilestoneFolders(projectId, getToken());
            // A failed read resolves to `undefined`; keep what we had rather
            // than blanking the sidebar's folders on a transient error.
            if (!res) return [];
            const folders = res.folders ?? [];
            setProjectFolders((prev) => ({ ...prev, [projectId]: folders }));
            return folders;
        },
        [getToken]
    );

    const createFolder = useCallback(
        async (projectId: number, name: string): Promise<MilestoneFolder | null> => {
            const folder = await createMilestoneFolder(projectId, name, accessToken);
            if (folder) {
                setProjectFolders((prev) => ({
                    ...prev,
                    [projectId]: [...(prev[projectId] ?? []), folder],
                }));
            }
            return folder ?? null;
        },
        [accessToken]
    );

    const renameFolder = useCallback(
        async (
            folderId: number,
            projectId: number,
            name: string
        ): Promise<MilestoneFolder | null> => {
            const folder = await updateMilestoneFolder(folderId, { name }, accessToken);
            if (folder) {
                setProjectFolders((prev) => ({
                    ...prev,
                    [projectId]: (prev[projectId] ?? []).map((f) =>
                        f.folderId === folderId ? folder : f
                    ),
                }));
            }
            return folder ?? null;
        },
        [accessToken]
    );

    const removeFolder = useCallback(
        async (folderId: number, projectId: number): Promise<boolean> => {
            const ok = await deleteMilestoneFolder(folderId, accessToken);
            if (ok) {
                setProjectFolders((prev) => ({
                    ...prev,
                    [projectId]: (prev[projectId] ?? []).filter((f) => f.folderId !== folderId),
                }));
                // The server unfiled its milestones (SET_NULL); mirror that
                // locally so they move to the unfiled list without a reload.
                setProjectMilestonesState((prev) => ({
                    ...prev,
                    [projectId]: (prev[projectId] ?? []).map((m) =>
                        m.folderId === folderId ? { ...m, folderId: null } : m
                    ),
                }));
            }
            return ok;
        },
        [accessToken]
    );

    const moveMilestoneToFolder = useCallback(
        async (milestoneId: number, folderId: number | null): Promise<Milestone | null> => {
            const res = await updateMilestone({ milestoneId, folderId }, accessToken);
            if (res?.milestone) {
                setProjectMilestonesState((prev) => upsertMilestoneInList(prev, res.milestone));
                setCurrentMilestone((prev) =>
                    prev && prev.milestoneId === res.milestone.milestoneId ? res.milestone : prev
                );
            }
            return res?.milestone ?? null;
        },
        [accessToken]
    );

    const forgetMilestone = useCallback(
        (milestoneId: number, projectId: number) => {
            const milestoneTaskId =
                (projectMilestones[projectId] ?? []).find((m) => m.milestoneId === milestoneId)
                    ?.taskId ?? null;
            setProjectMilestonesState((prev) => ({
                ...prev,
                [projectId]: (prev[projectId] ?? []).filter((m) => m.milestoneId !== milestoneId),
            }));
            setCurrentMilestone((prev) => (prev?.milestoneId === milestoneId ? null : prev));
            removeMilestoneBackingTaskCaches(milestoneTaskId);
        },
        [projectMilestones]
    );

    const removeMilestone = useCallback(
        async (milestoneId: number, projectId: number): Promise<boolean> => {
            // Capture the backing-task id BEFORE the milestone gets
            // removed from local state, so we can invalidate its full-
            // task cache post-delete.
            const milestoneTaskId =
                (projectMilestones[projectId] ?? []).find((m) => m.milestoneId === milestoneId)
                    ?.taskId ?? null;
            const ok = await deleteMilestone(milestoneId, accessToken);
            if (ok) {
                setProjectMilestonesState((prev) => {
                    const list = prev[projectId] ?? [];
                    return {
                        ...prev,
                        [projectId]: list.filter((m) => m.milestoneId !== milestoneId),
                    };
                });
                if (currentMilestone?.milestoneId === milestoneId) {
                    setCurrentMilestone(null);
                }
                removeMilestoneBackingTaskCaches(milestoneTaskId);
            }
            return ok;
        },

        [accessToken, currentMilestone, projectMilestones]
    );

    const assignMilestoneMember = useCallback(
        async (
            milestoneId: number,
            userId: number | string,
            _projectId: number
        ): Promise<Milestone | null> => {
            const res = await addMilestoneAssignee(milestoneId, userId, accessToken);
            if (res?.milestone) {
                setProjectMilestonesState((prev) => upsertMilestoneInList(prev, res.milestone));
                if (currentMilestone?.milestoneId === res.milestone.milestoneId) {
                    setCurrentMilestone(res.milestone);
                }
                syncMilestoneBackingTaskCaches(res.milestone);
            }
            return res?.milestone ?? null;
        },
        [accessToken, currentMilestone]
    );

    const unassignMilestoneMember = useCallback(
        async (
            milestoneId: number,
            userId: number | string,
            _projectId: number
        ): Promise<Milestone | null> => {
            const res = await removeMilestoneAssignee(milestoneId, userId, accessToken);
            if (res?.milestone) {
                setProjectMilestonesState((prev) => upsertMilestoneInList(prev, res.milestone));
                if (currentMilestone?.milestoneId === res.milestone.milestoneId) {
                    setCurrentMilestone(res.milestone);
                }
                syncMilestoneBackingTaskCaches(res.milestone);
            }
            return res?.milestone ?? null;
        },
        [accessToken, currentMilestone]
    );

    // ---- Favorites (MIP-1053) ----------------------------------------------
    const [milestoneFavorites, setMilestoneFavorites] = useState<MilestoneFavorite[]>([]);
    // Read inside the callbacks below, so a quick second tap sees the first.
    const favoritesRef = useRef<MilestoneFavorite[]>([]);
    favoritesRef.current = milestoneFavorites;

    const refreshMilestoneFavorites = useCallback(async () => {
        const res = await loadMilestoneFavorites(getToken());
        // A failed read resolves to `undefined`: keep the list we had.
        if (res) setMilestoneFavorites(res.favorites ?? []);
    }, [getToken]);

    useEffect(() => {
        if (!sessionKey) return;
        void refreshMilestoneFavorites();
    }, [sessionKey, refreshMilestoneFavorites]);

    const favoriteIds = useMemo(
        () => new Set(milestoneFavorites.map((f) => f.milestoneId)),
        [milestoneFavorites]
    );
    const isMilestoneFavorited = useCallback(
        (milestoneId: number) => favoriteIds.has(milestoneId),
        [favoriteIds]
    );

    const toggleMilestoneFavorite = useCallback(
        async (
            milestone: Parameters<SprintMilestoneManagementState["toggleMilestoneFavorite"]>[0]
        ) => {
            if (!accessToken) return;
            const { milestoneId } = milestone;
            const before = favoritesRef.current;
            const wasFavorited = before.some((f) => f.milestoneId === milestoneId);
            if (wasFavorited) {
                setMilestoneFavorites((prev) => prev.filter((f) => f.milestoneId !== milestoneId));
            } else {
                // Shown at once; the re-read below fills in the server's view.
                const now = new Date().toISOString();
                setMilestoneFavorites((prev) => [
                    {
                        milestoneId,
                        taskId: milestone.taskId ?? null,
                        displayId: milestone.displayId ?? null,
                        title: milestone.title,
                        status: milestone.status,
                        projectId: milestone.projectId,
                        projectName: "",
                        teamId: null,
                        tsFavorited: now,
                        tsLastOpened: null,
                    },
                    ...prev.filter((f) => f.milestoneId !== milestoneId),
                ]);
            }
            const result = await setMilestoneFavorite(milestoneId, !wasFavorited, accessToken);
            if (result === null) {
                // The call failed: put the list back the way it was.
                setMilestoneFavorites(before);
                return;
            }
            // Re-read, which also fills in the project name of a new star.
            await refreshMilestoneFavorites();
        },
        [accessToken, refreshMilestoneFavorites]
    );

    const noteMilestoneOpened = useCallback(
        (milestoneId: number) => {
            if (!favoritesRef.current.some((f) => f.milestoneId === milestoneId)) return;
            setMilestoneFavorites((prev) => {
                const hit = prev.find((f) => f.milestoneId === milestoneId);
                if (!hit) return prev;
                return [
                    { ...hit, tsLastOpened: new Date().toISOString() },
                    ...prev.filter((f) => f.milestoneId !== milestoneId),
                ];
            });
            void markMilestoneOpened(milestoneId, getToken());
        },
        [getToken]
    );

    return {
        sprintConfig,
        setSprintConfig,
        projectSprints,
        setProjectSprints,
        currentSprint,
        setCurrentSprint,
        projectMilestones,
        setProjectMilestones,
        milestonesFailed,
        currentMilestone,
        setCurrentMilestone,
        projectFolders,
        loadFoldersForProject,
        createFolder,
        renameFolder,
        removeFolder,
        moveMilestoneToFolder,
        milestoneFavorites,
        isMilestoneFavorited,
        toggleMilestoneFavorite,
        noteMilestoneOpened,
        projectExtrasDemanded,
        demandProjectExtras,
        tsLastMilestonesLoaded,
        tsLastSprintsLoaded,
        loadConfigForProject,
        saveConfig,
        loadSprintsForProject,
        refreshSprintsForProject,
        loadMilestonesForProject,
        refreshMilestone,
        convertedMilestones,
        forgetMilestone,
        createNewSprint,
        updateExistingSprint,
        removeSprint,
        createNewMilestone,
        updateExistingMilestone,
        applyMilestoneToState,
        moveMilestone,
        removeMilestone,
        assignMilestoneMember,
        unassignMilestoneMember,
        initializeSprintMilestoneStates,
    };
};
