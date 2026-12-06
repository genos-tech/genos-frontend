import { useEffect, useRef } from "react";

import type { TaskManagementState } from "../../../../../hooks/tasks/useTaskManagement";
import type { ProjectProps } from "../../../../../types/tasks";
import { taskLinkUnavailableVariant } from "../../../utils/taskLinkUnavailable";
import { TaskLinkUnavailable } from "./TaskLinkUnavailable";

type JoinProjectRequest = {
    flag: boolean;
    projectId: number;
    projectName: string;
    isPrivate: boolean;
    systemUserId: string;
};

type TaskLinkUnavailableHostProps = {
    useTM: Pick<TaskManagementState, "currentPreviewTaskId" | "previewLoadFailure" | "loadTask">;
    teamProjects: readonly ProjectProps[];
    /** Opens the Join dialog of the task page (the one the Join list uses). */
    onJoinProject?: (value: JoinProjectRequest) => void;
};

// Wires the panel to the failed load: picks the variant, runs Retry, opens Join, and loads the
// task again once the person has joined (the join changes the list, so the panel changes to the
// task instead of staying on a sentence that is no longer true).
export const TaskLinkUnavailableHost = ({
    useTM,
    teamProjects,
    onJoinProject,
}: TaskLinkUnavailableHostProps) => {
    const failure = useTM.previewLoadFailure;
    const taskId = useTM.currentPreviewTaskId;
    const project = failure
        ? teamProjects.find((p) => Number(p.projectId) === Number(failure.projectId))
        : undefined;
    const joined = project?.isJoined === true;
    const failedProjectId = failure?.projectId;
    const kind = failure?.kind;

    const { loadTask } = useTM;
    // Only the moment the person BECOMES a member counts: a panel that opens on a project the
    // list already shows as joined (the task is simply not there for them) must not ask again, and
    // loadTask clears and re-sets the failure, which remounts this host: asking on mount loops.
    const wasJoined = useRef(joined);
    useEffect(() => {
        const justJoined = joined && !wasJoined.current;
        wasJoined.current = joined;
        if (justJoined && kind === "refused" && failedProjectId != null) {
            void loadTask(failedProjectId, taskId);
        }
        // `loadTask` is a new function every render; the inputs that matter are listed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind, joined, failedProjectId, taskId]);

    if (!failure) return null;
    const variant = taskLinkUnavailableVariant(failure.kind, failure.projectId, teamProjects);

    return (
        <TaskLinkUnavailable
            variant={variant}
            onRetry={() => void loadTask(failure.projectId, taskId)}
            onJoin={
                onJoinProject && project
                    ? () =>
                          onJoinProject({
                              flag: true,
                              projectId: project.projectId,
                              projectName: project.projectName,
                              isPrivate: project.isPrivate ?? true,
                              systemUserId: project.systemUserId ?? "",
                          })
                    : undefined
            }
        />
    );
};
