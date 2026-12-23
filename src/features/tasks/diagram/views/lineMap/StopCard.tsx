import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import { Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, type } from "../../../../../theme/tokens";
import { TaskMentionHoverCard } from "../../../components/TaskMentionHoverCard";
import type { TargetSource } from "../../utils/computeSchedule";
import { useLineMapText, type TaskInfo } from "./lineMapModel";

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
    facts,
}: {
    task: Pick<TaskInfo, "taskId" | "displayId" | "title" | "projectId">;
    box: AnchorBox;
    /** The mouse is on the card, or has left it. */
    onEnter: () => void;
    onLeave: () => void;
    /** "Add to Blocked by" (MIP-3148); absent where links cannot change. */
    onAddWait?: () => void;
    /** What the map knows of the task and its mention card does not. */
    facts?: React.ReactNode;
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
                            <>
                                {facts}
                                {onAddWait && (
                                    <Button
                                        aria-keyshortcuts="+"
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
                                )}
                            </>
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

/**
 * When the schedule says the task finishes, where that is not the due date the card shows
 * (worked out, pushed by what blocks it, or past it), and how many days it can slip. Both were in
 * the side panel, which is gone (MIP-3180). Nothing for a finished task.
 */
export const StopFacts = ({
    task,
    targetSource,
}: {
    task: TaskInfo;
    /** What spare days are counted back from, for their explanation. */
    targetSource: TargetSource;
}) => {
    const { text, dateOf, spareText, dateTip, spareTip } = useLineMapText();
    const s = task.scheduled;
    if (task.done) return null;
    const moved = s.estimated || s.late || (!!s.end && s.end !== task.dueDate?.slice(0, 10));
    const spare = spareText(s.spareDays);
    const overlap = task.overlapWith ?? [];
    if (!moved && !spare && overlap.length === 0 && !task.beforeMilestone) return null;
    return (
        <Box
            data-testid="stop-facts"
            sx={{
                display: "flex",
                flexWrap: "wrap",
                columnGap: 1.5,
                rowGap: 0.25,
                ...type("body-xs"),
                color: g.text.secondary,
            }}
        >
            {moved && s.end && (
                <Box
                    component="span"
                    sx={{ ...FACT, color: s.late ? g.danger.text : undefined }}
                    title={dateTip(task)}
                >
                    <EventAvailableRoundedIcon sx={{ fontSize: 14 }} />
                    {text.finishes} {dateOf(task)}
                    {s.late ? ` · ${text.late}` : ""}
                </Box>
            )}
            {spare && (
                <Box component="span" sx={FACT} title={spareTip(targetSource, s.spareDays)}>
                    <HourglassEmptyRoundedIcon sx={{ fontSize: 14 }} />
                    {spare}
                </Box>
            )}
            {overlap.length > 0 && (
                <Box
                    component="span"
                    data-testid="stop-overlap"
                    sx={{ ...FACT, color: s.pushed ? g.danger.text : g.warning.text }}
                    title={text.tips.overlap}
                >
                    <HourglassTopRoundedIcon sx={{ fontSize: 14 }} />
                    {fmt(text.outside.waits, { tasks: overlap.join(", ") })}
                </Box>
            )}
            {task.beforeMilestone && (
                <Box component="span" sx={FACT} title={text.tips.beforeMilestone}>
                    <FlagOutlinedIcon sx={{ fontSize: 14 }} />
                    {text.beforeMilestone}
                </Box>
            )}
        </Box>
    );
};

const FACT = { display: "inline-flex", alignItems: "center", gap: 0.5 } as const;
