import { useState } from "react";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import { IconButton } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import type { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import type { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import type { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { LazyTaskDiagram } from "../../diagram/components/LazyTaskDiagram";
import { NO_ROOT_TASK_ID } from "../../diagram/types";

/**
 * The icon that opens the milestone graph of a project (MIP-3035): every milestone of the project
 * and the dependencies between them, drawn as the task graph draws a milestone's tasks. It is the
 * same icon as the task graph's, in the task table's and board's header and in the Task Stats page's.
 *
 * The graph is lazy (it brings the diagram library with it), so the chunk is fetched on the first
 * click, and a closed graph costs nothing.
 */
export const ProjectMilestoneGraphButton = ({
    myself,
    projectId,
    projectName,
    useTM,
    usePM,
    useSM,
}: {
    myself: UserProps;
    projectId: number;
    projectName: string;
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    useSM: SprintMilestoneManagementState;
}) => {
    const { t } = useTranslation(withTasks);
    const [open, setOpen] = useState(false);
    return (
        <>
            <AppTooltip title={t.tasks.tooltips.openMilestoneGraph}>
                <IconButton
                    aria-label={t.tasks.tooltips.openMilestoneGraph}
                    color="neutral"
                    data-testid="milestone-graph-button"
                    size="sm"
                    sx={{ "&:focus-visible": focusRing }}
                    variant="plain"
                    onClick={() => setOpen(true)}
                >
                    <AccountTreeRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
            </AppTooltip>
            <LazyTaskDiagram
                graphKind="milestones"
                myself={myself}
                open={open}
                projectId={projectId}
                rootLabel={projectName}
                rootTaskId={NO_ROOT_TASK_ID}
                usePM={usePM}
                useSM={useSM}
                useTM={useTM}
                onClose={() => setOpen(false)}
            />
        </>
    );
};
