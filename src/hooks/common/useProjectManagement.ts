import { useCallback, useEffect, useRef, useState } from "react";

import {
    WORKING_DAYS_EVENT,
    type WorkingDaysDetail,
} from "../../features/admin/services/workingDaysEvent";
import {
    PROJECT_DELETED_EVENT,
    type ProjectDeletedDetail,
} from "../../features/agentQA/approvedProjectWrites";
import { archivedJoinedProjects } from "../../features/archive/archiveApi";
import { getArchiveSnapshot, setArchivedProjects } from "../../features/archive/archiveState";
import {
    loadProjectTasks,
    loadProjectTasksAtBoot,
} from "../../features/tasks/services/loadProjectTasks";
import { isProjectGoneError } from "../../features/tasks/services/loadProjectTasksFromApi";
import { loadTeamProjects } from "../../features/tasks/services/loadTeamProjects";
import { useAskWhen } from "../../features/webPart/askWhen";
import { syncStatus, tasksScope } from "../../services/syncStatus";
import { UserProps } from "../../types/admin";
import { ProjectProps } from "../../types/tasks";
import { keepIfEqual } from "../../utils/keepIfEqual";

export interface ProjectManagementState {
    teamProjects: ProjectProps[];
    setTeamProjects: (projects: ProjectProps[]) => void;
    openCreateProject: boolean;
    setOpenCreateProject: (open: boolean) => void;
    isNewProjectCreated: boolean;
    setIsNewProjectCreated: (created: boolean) => void;
    currentProject: ProjectProps | null;
    setCurrentProject: (project: ProjectProps | null) => void;
    loadProjectsAndTasks: (targetProjectId: number) => Promise<void>;
    // `joinBoot`: the rows were just asked for by the boot or wake refresh, so
    // join that load (see `loadProjectTasksAtBoot`) and only announce the rows.
    refreshProjectTasks: (
        projectId: number,
        opts?: { joinBoot?: boolean; fresh?: boolean }
    ) => Promise<void>;
    // Open a project the user picked (sidebar, milestone of another project,
    // dashboard picker). The project is the open one in the same render as
    // the click, and its rows are refreshed from the server in the background.
    openProject: (project: ProjectProps) => void;
    // Signal that tasks for `projectId` have just finished being written to
    // IndexedDB by `loadProjectTasks`. Consumers can react to this to fetch
    // the freshly-cached rows into React state, instead of guessing with a
    // fixed setTimeout.
    tsTasksLoadedToIDB: { ts: number; projectId: number } | undefined;
}

// The fields of a listed project that the open project keeps.
const toCurrentProject = (p: ProjectProps): ProjectProps => ({
    projectId: p.projectId,
    projectName: p.projectName,
    projectTags: p.projectTags,
    projectLabels: p.projectLabels,
    isPrivate: p.isPrivate,
    systemUserId: p.systemUserId,
});

/** Whether the page's address is one of this project's task pages. */
const addressNames = (projectId: number): boolean =>
    new RegExp(`^/workspace/tasks/project/${projectId}(/|$)`).test(window.location.pathname);

// Drop the remembered "last open project" when it is the one that turned out stale.
// A different value (another tab opened another project meanwhile) is left alone.
const forgetLastProject = (projectId: number) => {
    try {
        if (localStorage.getItem("lastProjectId") === String(projectId)) {
            localStorage.removeItem("lastProjectId");
        }
    } catch {
        /* storage unavailable: nothing to forget */
    }
};

export const useProjectManagement = (
    myself: UserProps,
    accessToken: string | null,
    currentTeamId: string
): ProjectManagementState => {
    const [teamProjects, setTeamProjectsRaw] = useState<ProjectProps[]>([]);
    // The one write path for the project list. A caller that re-fetches the
    // list on a timer (the `#`-mention refresh in App.tsx) hands in a new
    // array every time, even when the server's answer is unchanged, and a new
    // identity re-renders the project sidebar, dashboard and routing effects.
    // Handing back `prev` for an equal list makes that write a no-op; any
    // real change (add / join / rename / delete / reorder) still lands as a
    // new array. Stable identity, because it is threaded into services and
    // memoized props.
    const setTeamProjects = useCallback(
        (projects: ProjectProps[]) => setTeamProjectsRaw((prev) => keepIfEqual(prev, projects)),
        []
    );
    const [openCreateProject, setOpenCreateProject] = useState(false);
    const [isNewProjectCreated, setIsNewProjectCreated] = useState(false);
    const [currentProject, setCurrentProject] = useState<ProjectProps | null>(null);
    const [tsTasksLoadedToIDB, setTsTasksLoadedToIDB] = useState<
        { ts: number; projectId: number } | undefined
    >(undefined);

    // Held in a ref because the `[myself]` effect below uses this to
    // throttle re-fires. The previous `let` reset to undefined on every
    // render, so the throttle check was always taking the "first run"
    // branch — every myself update triggered another `loadProjectsAndTasks`
    // (and therefore another `getProjectTasks` fetch).
    const tsLastLoadProjectAndTasks = useRef<number | undefined>(undefined);

    // Load the latest tasks of the project just picked and announce them (the table
    // reads them from IndexedDB). A failed load must not escape: `loadProjectsAndTasks`
    // is awaited by an un-awaited IIFE in the `[myself]` effect, so a rejection was an
    // unhandled promise rejection (MIP-1324). `loadProjectTasks` has already told the
    // sync status (`report("tasks", false)`, so the banner and Retry exist); this only
    // logs, and still announces, so the table shows the rows IndexedDB already has.
    // Resolves `true` when the server says the project is gone for this user (404,
    // MIP-1399): the caller must not stay on it.
    const loadPickedProjectTasks = async (pickedProjectId: number): Promise<boolean> => {
        let gone = false;
        try {
            // Joins the load the page already started for this project, if any (see `loadProjectTasksAtBoot`).
            await loadProjectTasksAtBoot(myself, pickedProjectId, accessToken);
        } catch (error) {
            gone = isProjectGoneError(error);
            console.error(`Failed to load the tasks of project ${pickedProjectId}`, error);
        }
        setTsTasksLoadedToIDB({ ts: Date.now(), projectId: pickedProjectId });
        return gone;
    };

    // Retry of a failed project-list load: 2 s, 4 s, 8 s ... capped at 30 s. One timer at a time, and
    // it dies with the hook. The load itself schedules the next try, so a list that answers stops it.
    const listRetryCount = useRef(0);
    const listRetryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const loadProjectsAndTasksRef = useRef<(target: number) => Promise<void>>(async () => {});
    const scheduleListRetry = (targetProjectId: number) => {
        if (listRetryTimer.current) clearTimeout(listRetryTimer.current);
        const wait = Math.min(2_000 * 2 ** listRetryCount.current, 30_000);
        listRetryCount.current += 1;
        listRetryTimer.current = setTimeout(() => {
            listRetryTimer.current = undefined;
            void loadProjectsAndTasksRef.current(targetProjectId);
        }, wait);
    };
    useEffect(
        () => () => {
            if (listRetryTimer.current) clearTimeout(listRetryTimer.current);
        },
        []
    );

    const loadProjectsAndTasks = async (targetProjectId: number = -1) => {
        // Load the latest project as initial process
        // One read for both sections (MIP-1853): the list with the archived rows, each of which says it
        // is archived. The active list is the rows that are not; the archived section takes the rest.
        const allTeamProjects: ProjectProps[] | undefined = await loadTeamProjects(
            myself,
            accessToken,
            { includeArchived: true }
        );
        const loadedTeamProjects = allTeamProjects?.filter((p) => !p.archived);
        // Only stamp the throttle timestamp on a real response. If
        // `loadTeamProjects` early-returned (missing teamId, auth
        // error, network failure), updating the timestamp would block
        // the next `[myself]` re-fire — which is the one most likely
        // to succeed. The effect's own guard skips empty-myself calls,
        // but this protects every other failure mode too.
        if (!loadedTeamProjects) {
            // No answer. With a team and a token that is a failed load, not "no
            // projects": say so, or the sidebar and the dashboard claim "No
            // project selected" for a workspace that was never read (MIP-1298).
            if (accessToken && myself.teamId && myself.userId) {
                syncStatus.report("projects", false);
                // A task link opened during an API outage must end on the task once the API is
                // back, without a reload: keep asking, with a growing wait (MIP-3119).
                scheduleListRetry(targetProjectId);
            }
            return;
        }
        listRetryCount.current = 0;
        syncStatus.report("projects", true);
        // The archived projects sit in their own section (MIP-1693), taken from the same read.
        setArchivedProjects(archivedJoinedProjects(allTeamProjects ?? []));
        // A project the list no longer holds (deleted, left, access lost) has no
        // task load worth retrying: its failure must not hold the banner up for a
        // stale `lastProjectId` (MIP-1323).
        syncStatus.retainProjects(loadedTeamProjects.map((p) => p.projectId));
        tsLastLoadProjectAndTasks.current = Date.now();

        // When the user has just switched teams, any caller-supplied
        // `targetProjectId` (and any cached lastProjectId on localStorage,
        // which the public setTimeout caller resolves before us) refers to
        // the PREVIOUS team's project and is no longer applicable. Force it
        // to -1 so the joined-project default below picks a project the
        // user is actually a member of in the new team (`ProjectMembers`).
        const teamHasChanged = !!currentTeamId && myself.teamId !== currentTeamId;
        if (teamHasChanged) {
            targetProjectId = -1;
        }

        // A remembered project the list does not hold (deleted, left, access lost) is
        // stale: forget it and fall back to the default pick below, instead of opening
        // "No project selected" for a workspace that has projects (MIP-1399).
        if (
            targetProjectId !== -1 &&
            !loadedTeamProjects.some((p) => p.projectId === targetProjectId)
        ) {
            // The active list never holds an archived project, which stays openable for
            // reading (MIP-1920): the archived section came from the same read.
            const archived = getArchiveSnapshot().archivedProjects.find(
                (p) => p.projectId === targetProjectId
            );
            if (archived) {
                setTeamProjects([...loadedTeamProjects]);
                setCurrentProject(toCurrentProject(archived));
                await loadPickedProjectTasks(archived.projectId);
                return;
            }
            forgetLastProject(targetProjectId);
            targetProjectId = -1;
        }

        // Make a listed project the open one and load its rows. When the server then
        // says it is gone (listed, but its tasks answer 404), forget it and move to the
        // first other project the user has joined; with none, there is no project to show.
        const pickListedProject = async (project: ProjectProps) => {
            // Read before the pick: from then on the app writes the open project into a bare
            // address.
            const named = addressNames(project.projectId);
            setCurrentProject(toCurrentProject(project));
            if (!(await loadPickedProjectTasks(project.projectId))) return;
            // Outside a project, its rows answer 404 too: the address that names it keeps it
            // open (MIP-3702).
            if (project.isJoined === false && named) return;
            forgetLastProject(project.projectId);
            // The answer may be late: a project opened since (the picker, the address) stays.
            const leaveFor = (next: ProjectProps | null) =>
                setCurrentProject((current) =>
                    current && current.projectId !== project.projectId ? current : next
                );
            const next = loadedTeamProjects.find(
                (p) => p.projectId !== project.projectId && p.isJoined === true && p.projectId
            );
            if (!next) {
                leaveFor(null);
                return;
            }
            leaveFor(toCurrentProject(next));
            await loadPickedProjectTasks(next.projectId);
        };

        // Set the current project to one of the joining project.
        if (loadedTeamProjects && loadedTeamProjects.length > 0) {
            setTeamProjects([...loadedTeamProjects]);

            for (let i = 0; i < loadedTeamProjects.length; i++) {
                // If the current project is not set, or the current project is not the same
                // as the loaded team projects, set the current project to the loaded team projects.
                if (
                    currentProject === null ||
                    currentProject.projectId !== loadedTeamProjects[i].projectId
                ) {
                    if (targetProjectId !== -1 && currentProject && currentTeamId) {
                        // Defense in depth: when the team has just changed,
                        // also require `isJoined === true` here so we never
                        // auto-select a project the user isn't a member of.
                        // (`teamHasChanged` already nulls out `targetProjectId`
                        // above, so this branch shouldn't fire on team switch
                        // — but the explicit guard protects against any
                        // future caller path that supplies a stale id.)
                        if (
                            loadedTeamProjects[i].projectId === targetProjectId ||
                            (myself.teamId !== currentTeamId &&
                                loadedTeamProjects[i].isJoined === true)
                        ) {
                            await pickListedProject(loadedTeamProjects[i]);
                            break;
                        }
                    } else {
                        // If targetProjectId is not -1, set the target project as the current project
                        if (targetProjectId !== -1) {
                            if (loadedTeamProjects[i].projectId === targetProjectId) {
                                await pickListedProject(loadedTeamProjects[i]);
                                break;
                            }
                        } else if (
                            loadedTeamProjects[i].isJoined === true &&
                            loadedTeamProjects[i].projectId
                        ) {
                            await pickListedProject(loadedTeamProjects[i]);
                            break;
                        }
                    }
                }
            }
        }
    };

    loadProjectsAndTasksRef.current = loadProjectsAndTasks;

    const refreshProjectTasks = async (
        projectId: number,
        opts?: { joinBoot?: boolean; fresh?: boolean }
    ) => {
        if (opts?.joinBoot) await loadProjectTasksAtBoot(myself, projectId, accessToken);
        else if (opts?.fresh)
            await loadProjectTasks(myself, projectId, accessToken, undefined, { fresh: true });
        else await loadProjectTasks(myself, projectId, accessToken);
        setTsTasksLoadedToIDB({
            ts: Date.now(),
            projectId: projectId,
        });
    };

    // The click on a project. `loadProjectsAndTasks` was used for this, and
    // it first waited for the whole `GET /project/projects/` answer to pick the
    // project out of it, then set it as the open one, then loaded its tasks: two
    // round trips in series, with the open project (and so the URL, the
    // filters and the sort) unchanged until the first returned. The click
    // already holds the project, so: set it now, refresh its rows (`refreshProjectTasks`
    // announces them through `tsTasksLoadedToIDB`, which makes the table read
    // them), and leave the list to its own 60 s refresh.
    //
    // The list's record is the complete one (labels, `isExternal`,
    // `hostTeamName`, ...); the dashboard picker and the milestone click build
    // partial objects, so prefer the record and fall back to what was passed.
    const openProject = (project: ProjectProps) => {
        const projectId = project.projectId;
        setCurrentProject(teamProjects.find((p) => p.projectId === projectId) ?? project);
        refreshProjectTasks(projectId).catch((error: unknown) => {
            console.error(`Failed to refresh the tasks of project ${projectId}`, error);
        });
    };

    // Update project isPrivate if undefined
    useEffect(() => {
        if (currentProject && currentProject.isPrivate === undefined) {
            const targetProject: ProjectProps | undefined = teamProjects.find(
                (project) => project.projectId === currentProject.projectId
            );
            if (targetProject) {
                setCurrentProject(targetProject);
            }
        }
    }, [currentProject, teamProjects]);

    // The agent deleted a project (an approved `delete_project`). The server
    // has already done it, so this only drops the browser's copies, the same
    // two steps `ModalDeleteProject` takes on a 204 and with no call to the
    // delete endpoint: leave the project's page if it is the open one, and
    // take it out of the team project list (the sidebar). Functional updates,
    // because this listener is installed once and would otherwise close over
    // the first render's lists.
    useEffect(() => {
        const onProjectDeleted = (event: Event) => {
            const projectId = (event as CustomEvent<ProjectDeletedDetail>).detail?.projectId;
            if (typeof projectId !== "number") return;
            syncStatus.forget(tasksScope(projectId));
            setCurrentProject((current) => (current?.projectId === projectId ? null : current));
            setTeamProjectsRaw((projects) => projects.filter((p) => p.projectId !== projectId));
        };
        window.addEventListener(PROJECT_DELETED_EVENT, onProjectDeleted);
        return () => window.removeEventListener(PROJECT_DELETED_EVENT, onProjectDeleted);
    }, []);

    useEffect(() => {
        const onWorkingDays = (event: Event) => {
            const { projectId, workingDays } = (event as CustomEvent<WorkingDaysDetail>).detail;
            setTeamProjectsRaw((projects) =>
                projects.map((p) => (p.projectId === projectId ? { ...p, workingDays } : p))
            );
        };
        window.addEventListener(WORKING_DAYS_EVENT, onWorkingDays);
        return () => window.removeEventListener(WORKING_DAYS_EVENT, onWorkingDays);
    }, []);

    // Load projects and tasks when myself changes.
    //
    // GUARD: skip until `myself` actually has teamId + userId. On a
    // cold app load (fresh tab, post-deploy reload) `myself` arrives
    // as an empty placeholder first, then is replaced ~1s later when
    // the auth + getMyTeams round-trips complete. Without this guard:
    //   1. The first effect fires with empty `myself`.
    //   2. The 500ms timer calls `loadProjectsAndTasks` → which calls
    //      `loadTeamProjects`, which early-returns undefined because
    //      `teamId` is empty.
    //   3. Line 49 still stamps `tsLastLoadProjectAndTasks` on this
    //      failed call.
    //   4. The next render (myself now populated) re-fires the effect
    //      but the 1s throttle blocks it.
    //   5. Result: `teamProjects` stays at [] — the sidebar shows no
    //      projects, the task table / sprint board can't open. Until
    //      the user clicks a recent task (which finally gets the
    //      throttle to expire and a later re-render succeeds).
    // Skipping the effect entirely until myself is ready means the
    // first valid run is the only run, no wasted call.
    const hasToken = Boolean(accessToken);
    // A note of the phone app shows no project: there only the `#` menu needs them (MIP-3743).
    const wanted = useAskWhen("projects");
    useEffect(() => {
        // No token yet: the project list would only log "token was not found" and stamp the
        // throttle below. The token's arrival is a key of this effect, so it runs again then.
        if (!wanted || !myself.teamId || !myself.userId || !accessToken) return;
        const intervalMs: number = 1000;
        const now = Date.now();
        const last = tsLastLoadProjectAndTasks.current;
        if (last === undefined || now - last >= intervalMs) {
            // 500 ms ONLY while a team switch is still settling (MIP-2723): `currentTeamId` is advanced by
            // `useAppInitialization` once the wipe of the old team's IndexedDB stores has finished, and
            // rows written before that would be wiped with them. On a plain page load the two ids agree,
            // there is nothing to wait for, and the fixed wait put half a second in front of every
            // project list, task list, sprint and milestone request of the Tasks page.
            const switching = !!currentTeamId && currentTeamId !== myself.teamId;
            // The remembered project's rows go out NOW, together with the project list, instead of after it
            // (MIP-2723): the list only says which project to open, and the answer is nearly always the one
            // the person had open. The pick below joins this load. Not while switching: the remembered id may
            // be the old team's project and the wipe is not done.
            const remembered = Number(localStorage.getItem("lastProjectId"));
            if (accessToken && !switching && Number.isInteger(remembered) && remembered > 0) {
                loadProjectTasksAtBoot(myself, remembered, accessToken).catch(() => {
                    /* reported to the sync status by loadProjectTasks; the pick handles a gone project */
                });
            }
            setTimeout(
                () => {
                    (async () => {
                        await loadProjectsAndTasks(
                            localStorage.getItem("lastProjectId")
                                ? Number(localStorage.getItem("lastProjectId"))
                                : -1
                        );
                    })();
                },
                switching ? 500 : 0
            );
        }
        // Keyed on who, which team and whether there is a token yet, not on the `myself` object
        // (MIP-2718): the object is new for every field that lands on it after boot, and each run asked
        // for the project list again. The token's ARRIVAL stays a key because the load reads it and the
        // first run can come before it; a renewed token (a string to another string) does not re-run.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myself.userId, myself.teamId, hasToken, wanted]);

    return {
        teamProjects,
        setTeamProjects,
        openCreateProject,
        setOpenCreateProject,
        isNewProjectCreated,
        setIsNewProjectCreated,
        currentProject,
        setCurrentProject,
        loadProjectsAndTasks,
        refreshProjectTasks,
        openProject,
        tsTasksLoadedToIDB,
    };
};
