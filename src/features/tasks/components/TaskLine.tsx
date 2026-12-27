import { Box } from "@mui/joy";

import { TaskProps } from "../../../types/tasks";
import { MilestoneFlag, TaskIdText, TaskTitle } from "./card";
import { StatusLabel } from "./meta/StatusLabel";

/** The page of a task, for `openModalByHref`. Null when its project is unknown. */
// eslint-disable-next-line react-refresh/only-export-components
export const taskHref = (task: TaskProps): string | null =>
    task.project?.projectId != null
        ? `/workspace/tasks/project/${task.project.projectId}/task/${task.id}`
        : null;

/**
 * What a row says about one task: id, title and status (MIP-653). The row itself, a menu item or a
 * button, is the caller's. The title gives way first.
 */
export const TaskLine = ({ task }: { task: TaskProps }) => (
    <Box
        component="span"
        sx={{ display: "flex", alignItems: "center", gap: 1, flex: 1, minWidth: 0 }}
    >
        <TaskIdText copyable={false} task={task} />
        {task.isMilestone === true && <MilestoneFlag />}
        <Box component="span" sx={{ display: "flex", flex: 1, minWidth: 0 }}>
            <TaskTitle>{task.title}</TaskTitle>
        </Box>
        {task.status?.status ? (
            <Box component="span" sx={{ display: "flex", flexShrink: 0, maxWidth: 140 }}>
                <StatusLabel
                    customStatusId={task.customStatusId}
                    projectId={task.project?.projectId}
                    status={task.status.status}
                />
            </Box>
        ) : null}
    </Box>
);
