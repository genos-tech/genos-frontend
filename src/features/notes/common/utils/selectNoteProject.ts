import type { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import type { ProjectProps, TaskProps } from "../../../../types/tasks";

/**
 * Make `projectId` the open project, when it is not already (MIP-3051).
 *
 * The task preview pane loads its task in the OPEN project (`useProjectTaskManagement`), so a task
 * opened from a note of another project must have that project selected first, as Recents and the
 * chat bubbles do. Otherwise the server is asked for a project and task that do not belong together
 * and answers 400.
 *
 * The project comes from the team's list when it is there (a full row), else from the task that was
 * loaded for the note's header (what the server returned for it). A project known from neither is
 * left alone: the pane then loads as it did before.
 */
export const selectNoteProject = (
    usePM: Pick<ProjectManagementState, "currentProject" | "teamProjects" | "setCurrentProject">,
    projectId: number,
    loadedTask: TaskProps | undefined
): void => {
    if (usePM.currentProject?.projectId === projectId) return;
    const listed = usePM.teamProjects.find((p) => p.projectId === projectId);
    const own = loadedTask?.project;
    const fromTask: ProjectProps | null =
        own?.projectId === projectId ? { ...own, projectTags: own.projectTags ?? [] } : null;
    const project = listed ?? fromTask;
    if (project) usePM.setCurrentProject(project);
};
