import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { TaskMentionHoverCard } from "../../../components/TaskMentionHoverCard";
import type { TaskInfo } from "./lineMapModel";

type AnchorBox = { left: number; top: number; width: number | string; height: number };

/**
 * The card of the stop or row under the pointer, the keyboard focus or a finger: the one a `#`
 * task mention shows. It is placed over a box of the nearest positioned parent (the dot with its
 * title, or the row), so 500 stops do not mount 500 tooltips.
 */
export const StopCard = ({ task, box }: { task: TaskInfo; box: AnchorBox }) => (
    <AppTooltip
        // A moved box (the side panel opened, the map was resized) places the card again.
        key={`${box.left}:${box.top}`}
        surface="none"
        viewportPadding={8}
        title={
            <TaskMentionHoverCard
                displayId={task.displayId}
                projectId={task.projectId}
                taskId={String(task.taskId)}
                title={task.title}
            />
        }
        open
    >
        <Box
            aria-hidden="true"
            component="span"
            data-testid="stop-card-anchor"
            style={box}
            sx={{ position: "absolute", pointerEvents: "none" }}
        />
    </AppTooltip>
);
