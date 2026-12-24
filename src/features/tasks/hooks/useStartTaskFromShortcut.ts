import { emitRequestError } from "../../../services/requestErrorNotifier";
import type { ProjectProps } from "../../../types/tasks";
import { useIsOutsideProject } from "./useIsOutsideProject";

/**
 * The action of the global "new task" shortcut (MIP-3669). The create form files the task in the
 * open project, so on a project the person is not on it says so and starts nothing, as the
 * "+ Task" button is not offered there.
 */
export const useStartTaskFromShortcut = (
    projectId: number | null | undefined,
    teamProjects: readonly ProjectProps[] | undefined,
    startTask: () => void
): (() => void) => {
    const outside = useIsOutsideProject(projectId, teamProjects);
    return () => {
        if (outside) emitRequestError("permissionDenied");
        else startTask();
    };
};
