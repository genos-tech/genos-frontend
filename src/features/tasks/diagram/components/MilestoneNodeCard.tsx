import { memo, useMemo } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import LaunchRoundedIcon from "@mui/icons-material/LaunchRounded";
import { Box, LinearProgress } from "@mui/joy";
import { NodeProps } from "@xyflow/react";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { fmt, useTranslation, type Locale } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g, type } from "../../../../theme/tokens";
import { formatMonthDay, todayCalendarIso } from "../../../../utils/calendarDate";
import {
    DueText,
    MilestoneFlag,
    TaskCardFrame,
    TaskIdText,
    TaskTitle,
} from "../../components/card";
import { StatusLabel } from "../../components/meta/StatusLabel";
import { isOpenBlockerStatus } from "../../utils/blockerStatus";
import { useDiagramZIndex } from "../diagramZIndex";
import { TaskNodeData } from "../types";
import { sameCardData } from "../utils/keepUnchanged";
import { NODE_WIDTH } from "../utils/layoutDiagram";
import { milestoneStanding, VERDICT_TONE } from "../utils/milestoneVerdict";
import { computeHealth, getMilestoneWindow, getScheduleStatus } from "../utils/scheduleStatus";
import { DurationText, HealthLabel, NodeBadge, NodeHandles, NodeIconButton } from "./nodeParts";
import { NodeStatusPicker } from "./NodeStatusPicker";
import {
    dueToneOf,
    HEALTH_COLOR,
    NODE_TITLE_MIN_HEIGHT,
    scheduleDateText,
    useScheduleLabel,
} from "./nodeTone";
import { useCardControlsOutOfTabOrder } from "./useCardControlsOutOfTabOrder";

const fmtDate = (iso: string | null | undefined, locale: Locale): string => {
    if (!iso) return "";
    return formatMonthDay(iso, locale) ?? iso;
};

/**
 * A milestone as a node of the graph (MIP-1124 3/3): the family's card surface
 * with the milestone flag, the same schedule rows as `TaskNodeCard`, and a
 * progress bar. Read-only on the structure side; the dependency handles stay
 * live so a milestone can still be a blocker / blocked target. Like the task
 * node it renders from the node's `data` alone; `withHandles` is the canvas's.
 *
 * A milestone's identity is the flag (as on the board and in the table) and a
 * stronger border, not an orange frame; the "current preview" highlight is the
 * same accent as on a task node.
 */
export const MilestoneNodeView = ({
    data,
    withHandles = false,
}: {
    data: TaskNodeData;
    withHandles?: boolean;
}) => {
    const { t, locale } = useTranslation(withTasks);

    const {
        task,
        isCurrentPreview,
        closedDescendantCount,
        totalDescendantCount,
        sprint,
        milestoneGraph,
        milestoneWork,
        onChange,
        onAddSubtask,
        onOpenPreview,
    } = data;
    const cardRef = useCardControlsOutOfTabOrder(withHandles);
    // The status menu stacks ABOVE the enclosing diagram dialog (diagramZIndex.ts).
    const popupZIndex = useDiagramZIndex() + 1;

    const schedule = getScheduleStatus(task.startDate, task.dueDate, task.status, locale);
    const scheduleLabel = useScheduleLabel(schedule, task.status);

    const total = totalDescendantCount ?? 0;
    const closed = closedDescendantCount ?? 0;
    const pct = total > 0 ? Math.round((closed / total) * 100) : 0;

    // Per-milestone health verdict — same maths as the modal header but scoped
    // to *this* milestone's own descendants and window. When a tree contains
    // multiple milestones the user sees a verdict per milestone without opening
    // each. Not in a milestone graph: there the verdict below is the one Runway
    // gives (MIP-3136), and a second rule beside it could disagree.
    const health = milestoneGraph
        ? null
        : computeHealth(
              getMilestoneWindow({
                  sprint: sprint ? { startDate: sprint.startDate, endDate: sprint.endDate } : null,
                  spanStart: task.startDate ?? null,
                  spanEnd: task.dueDate ?? null,
              }),
              total,
              closed
          );
    const healthLabel = health
        ? health.tone === "on-track"
            ? t.tasks.diagram.schedule.onTrack
            : health.tone === "at-risk"
              ? t.tasks.diagram.schedule.atRisk
              : t.tasks.diagram.schedule.behind
        : null;
    const verdict = useMemo(
        () =>
            milestoneWork && isOpenBlockerStatus(task.status)
                ? milestoneStanding(
                      task,
                      milestoneWork.tasks,
                      milestoneWork.dependencyEdges,
                      todayCalendarIso(),
                      sprint?.endDate ?? null,
                      milestoneWork.workingDays
                  ).verdict
                : null,
        [milestoneWork, task, sprint?.endDate]
    );
    const verdictTone = verdict ? VERDICT_TONE[verdict] : null;

    const dateText = scheduleDateText(schedule);

    return (
        <TaskCardFrame
            ref={cardRef}
            clickable={false}
            emphasis={isCurrentPreview ? "current" : undefined}
            width={NODE_WIDTH}
            prominent
        >
            {withHandles && <NodeHandles structureConnectable={false} dependencyConnectable />}

            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.75,
                    minHeight: 22,
                    minWidth: 0,
                }}
            >
                <MilestoneFlag size={16} />
                <TaskIdText task={task} />
                {/* In a milestone graph the status is picked here (MIP-3035); in a task graph the
                    milestone is the tree's top and its status stays in its preview. */}
                {milestoneGraph ? (
                    <NodeStatusPicker
                        outOfTabOrder={withHandles}
                        popupZIndex={popupZIndex}
                        task={task}
                        onChange={onChange}
                    />
                ) : (
                    <StatusLabel
                        customStatusId={task.customStatusId}
                        projectId={task.projectId}
                        status={task.status}
                    />
                )}
                {/* Schedule health — visible per milestone so the user spots a
                    slipping milestone inside a multi-milestone tree without
                    opening each card. Skipped when there's no window or no
                    descendants. */}
                {health && total > 0 && healthLabel && (
                    <HealthLabel
                        label={healthLabel}
                        tone={health.tone}
                        tooltip={fmt(t.tasks.diagram.tooltips.healthSummary, {
                            actualPct: Math.round(health.actualPct),
                            expectedPct: Math.round(health.expectedPct),
                        })}
                    />
                )}
                <Box sx={{ flex: 1 }} />
                <AppTooltip title={t.tasks.diagram.tooltips.openMilestone}>
                    <Box component="span" sx={{ display: "inline-flex" }}>
                        <NodeIconButton
                            label={t.tasks.diagram.tooltips.openMilestone}
                            onClick={onOpenPreview}
                        >
                            <LaunchRoundedIcon sx={{ fontSize: 14 }} />
                        </NodeIconButton>
                    </Box>
                </AppTooltip>
            </Box>

            <Box sx={{ display: "flex", minHeight: NODE_TITLE_MIN_HEIGHT }}>
                <TaskTitle lines={2}>{task.title || t.tasks.milestones.untitled}</TaskTitle>
            </Box>

            {/* Schedule row */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 0.75,
                    rowGap: 0.5,
                    minHeight: 22,
                }}
            >
                <CalendarMonthRoundedIcon
                    aria-hidden="true"
                    sx={{ fontSize: 14, color: g.text.tertiary, "--Icon-color": g.text.tertiary }}
                />
                <Box
                    component="span"
                    data-testid="node-dates"
                    sx={{
                        ...type("body-xs"),
                        fontWeight: 500,
                        color: dateText ? g.text.primary : g.text.tertiary,
                    }}
                >
                    {dateText ?? t.tasks.diagram.noDates}
                </Box>
                {schedule.durationDays != null && (
                    <DurationText>
                        {fmt(t.tasks.diagram.durationDays, { count: schedule.durationDays })}
                    </DurationText>
                )}
                {scheduleLabel && (
                    <DueText text={scheduleLabel} tone={dueToneOf(schedule.tone)} icon />
                )}
            </Box>

            {/* Sprint linkage — when the milestone is attached to a sprint we
                surface its name + date range so the milestone reads as
                scheduled within a concrete cycle. */}
            {sprint && (
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 0.75,
                        rowGap: 0.5,
                        minHeight: 22,
                    }}
                >
                    <BoltRoundedIcon
                        aria-hidden="true"
                        sx={{ fontSize: 14, color: g.accent.text, "--Icon-color": g.accent.text }}
                    />
                    <Box
                        component="span"
                        sx={{
                            ...type("body-xs"),
                            fontWeight: 500,
                            color: g.text.primary,
                            whiteSpace: "nowrap",
                        }}
                    >
                        {sprint.name}
                    </Box>
                    <Box
                        component="span"
                        sx={{ ...type("body-xs"), color: g.text.tertiary, whiteSpace: "nowrap" }}
                    >
                        {fmtDate(sprint.startDate, locale)} – {fmtDate(sprint.endDate, locale)}
                    </Box>
                </Box>
            )}

            {/* Progress bar — only when the milestone has descendants. A vertical
                "expected by now" marker overlays the bar at health.expectedPct
                so the gap between actual and expected progress is visible right
                on the card. */}
            {total > 0 && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box sx={{ flex: 1, position: "relative" }}>
                        <LinearProgress
                            color={pct === 100 ? "success" : "primary"}
                            size="sm"
                            sx={{ "--LinearProgress-thickness": "5px" }}
                            value={pct}
                            aria-label={fmt(t.tasks.diagram.tooltips.tasksRemaining, {
                                remaining: total - closed,
                                total,
                            })}
                            determinate
                        />
                        {health && (
                            <Box
                                data-health={health.tone}
                                data-testid="node-expected-marker"
                                sx={{
                                    position: "absolute",
                                    top: -2,
                                    bottom: -2,
                                    left: `${health.expectedPct}%`,
                                    width: "2px",
                                    background: HEALTH_COLOR[health.tone],
                                    borderRadius: "1px",
                                    boxShadow: `0 0 0 1px ${g.surface.default}`,
                                }}
                            />
                        )}
                    </Box>
                    <Box
                        component="span"
                        sx={{
                            ...type("body-xs"),
                            fontWeight: 500,
                            color: g.text.tertiary,
                            minWidth: 42,
                            textAlign: "end",
                            fontVariantNumeric: "tabular-nums",
                        }}
                    >
                        {closed}/{total}
                    </Box>
                </Box>
            )}

            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <NodeBadge>{t.tasks.titleBlock.milestoneBadge}</NodeBadge>
                <Box sx={{ flex: 1 }} />
                {/* Down here, not beside the status: the longer verdicts do not fit there. */}
                {verdict && verdictTone && (
                    <HealthLabel
                        label={t.tasks.diagram.projectRunway.verdicts[verdict]}
                        tone={verdictTone}
                        tooltip={t.tasks.diagram.projectRunway.tips[verdict]}
                    />
                )}
                {/* A milestone graph holds milestones only: a task added here would not appear. */}
                {!milestoneGraph && (
                    <AppTooltip title={t.tasks.diagram.tooltips.addTaskToMilestone}>
                        <Box component="span" sx={{ display: "inline-flex" }}>
                            <NodeIconButton
                                label={t.tasks.diagram.tooltips.addTaskToMilestone}
                                size={24}
                                onClick={() => void onAddSubtask()}
                            >
                                <AddRoundedIcon sx={{ fontSize: 16 }} />
                            </NodeIconButton>
                        </Box>
                    </AppTooltip>
                )}
            </Box>
        </TaskCardFrame>
    );
};

export const MilestoneNodeCard = memo(
    (props: NodeProps) => (
        <MilestoneNodeView data={props.data as unknown as TaskNodeData} withHandles />
    ),
    sameCardData
);

MilestoneNodeCard.displayName = "MilestoneNodeCard";
