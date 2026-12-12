import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import { TaskMentionHoverCard } from "../../../components/TaskMentionHoverCard";
import type { TaskInfo } from "./lineMapModel";

type AnchorBox = { left: number; top: number; width: number | string; height: number | string };

/**
 * The card of the stop or row under the pointer, the keyboard focus or a finger: the one a `#`
 * task mention shows. It is placed over a box of the nearest positioned parent (the dot with its
 * title, or the row), so 500 stops do not mount 500 tooltips.
 */
export const StopCard = ({
    task,
    box,
    onEnter,
    onLeave,
    onAddWait,
}: {
    task: Pick<TaskInfo, "taskId" | "displayId" | "title" | "projectId">;
    box: AnchorBox;
    /** The mouse is on the card, or has left it. */
    onEnter: () => void;
    onLeave: () => void;
    /** "Add to Blocked by" (MIP-3148); absent where links cannot change. */
    onAddWait?: () => void;
}) => {
    const { t } = useTranslation(withTasks);
    return (
        <AppTooltip
            // A moved box (the side panel opened, the map was resized) places the card again.
            key={`${box.left}:${box.top}`}
            surface="none"
            viewportPadding={8}
            title={
                <Box
                    // A tap or click on the card leaves the focus on its stop, so it stays open.
                    onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                    onPointerEnter={onEnter}
                    onPointerLeave={onLeave}
                >
                    <TaskMentionHoverCard
                        displayId={task.displayId}
                        projectId={task.projectId}
                        taskId={String(task.taskId)}
                        title={task.title}
                        footer={
                            onAddWait && (
                                <Button
                                    color="neutral"
                                    size="sm"
                                    startDecorator={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                                    sx={{ alignSelf: "flex-start", color: g.accent.text }}
                                    variant="plain"
                                    onClick={onAddWait}
                                >
                                    {fmt(t.tasks.dependencies.addRowTooltip, {
                                        label: t.tasks.dependencies.blockedByLabel,
                                    })}
                                </Button>
                            )
                        }
                    />
                </Box>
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
};
