import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

import type { ProjectManagementState } from "../../../hooks/common/useProjectManagement";
import type { TaskManagementState } from "../../../hooks/tasks/useTaskManagement";

/**
 * What a pick in the task search box does (MIP-3233).
 *
 * The preview pane loads its task in the OPEN project, so a task of the open project is just
 * selected. The search reaches every project though: a task of another one goes through its own
 * address, as a pasted task link does (`useTaskRouting` opens the project, then the task).
 */
export const useOpenSearchedTask = (
    usePM: Pick<ProjectManagementState, "currentProject">,
    useTM: Pick<TaskManagementState, "setCurrentPreviewTaskId" | "setIsTaskPreviewVisible">
) => {
    const navigate = useNavigate();
    const openProjectId = usePM.currentProject?.projectId;
    const { setCurrentPreviewTaskId, setIsTaskPreviewVisible } = useTM;
    return useCallback(
        (taskId: number, projectId: number) => {
            if (projectId !== openProjectId) {
                navigate(`/workspace/tasks/project/${projectId}/task/${taskId}`);
                return;
            }
            setCurrentPreviewTaskId(taskId);
            setIsTaskPreviewVisible(true);
        },
        [openProjectId, navigate, setCurrentPreviewTaskId, setIsTaskPreviewVisible]
    );
};
