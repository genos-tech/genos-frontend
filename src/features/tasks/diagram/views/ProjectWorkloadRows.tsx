// A project's Workload draws milestones where a milestone's draws tasks (MIP-3137): the row of
// "By person", the block of "By due window", and the title both share.

import { useId } from "react";
import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, rem, type } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { WeightChip } from "../../components/meta/WeightChip";
import { TaskMentionHoverCard } from "../../components/TaskMentionHoverCard";
import { toneCss } from "../../meta/taskTone";
import { formatTaskDisplayId } from "../../utils/taskDisplayId";
import { MAX_TASK_WEIGHT } from "../../utils/taskWeight";
import { dueStripe } from "./dueColors";
import { PointsBar } from "./PointsBar";
import { MAX_BLOCK_POINTS, NO_MILESTONE } from "./projectWorkloadModel";
import { POINT_HEIGHT } from "./WorkloadBoard";
import type { WorkloadTask } from "./workloadModel";

type Props = {
    task: WorkloadTask;
    openMilestone?: (taskId: number) => void;
};

/**
 * The milestone's name. Resting on it shows the card a `#` mention shows; pressing it goes down
 * to the milestone's own Workload. The tasks in no milestone are words only.
 */
const MilestoneTitle = ({
    task,
    openMilestone,
    clamp,
    focusHint,
}: Props & { clamp?: number; focusHint?: string }) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const { row } = task;
    const name = row.title || t.tasks.milestones.untitled;
    // Clamped on a span: a button does not clamp in every browser.
    const descId = useId();
    const words = (
        <Box
            component="span"
            sx={
                clamp
                    ? {
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: clamp,
                          overflow: "hidden",
                      }
                    : undefined
            }
        >
            <bdi>{name}</bdi>
        </Box>
    );

    if (task.taskId === NO_MILESTONE)
        return (
            <InfoTip focusTitle={focusHint} sx={{ fontWeight: 500 }} title={text.noMilestoneHint}>
                {words}
            </InfoTip>
        );

    return (
        <AppTooltip
            enterDelay={250}
            placement="top-start"
            surface="none"
            viewportPadding={8}
            title={
                <TaskMentionHoverCard
                    displayId={formatTaskDisplayId(row) || String(task.taskId)}
                    projectId={String(row.projectId)}
                    taskId={String(task.taskId)}
                    title={name}
                />
            }
            describeChild
        >
            <Box
                aria-describedby={focusHint ? descId : undefined}
                aria-label={fmt(text.openWorkload, { title: name })}
                component="button"
                type="button"
                sx={{
                    display: "block",
                    maxWidth: "100%",
                    minWidth: 0,
                    p: 0,
                    border: 0,
                    background: "none",
                    font: "inherit",
                    fontWeight: 500,
                    color: g.text.primary,
                    textAlign: "start",
                    overflowWrap: "anywhere",
                    cursor: "pointer",
                    "&:hover": { textDecoration: "underline" },
                    "&:focus-visible": focusRing,
                }}
                onClick={() => openMilestone?.(task.taskId)}
            >
                {words}
                {focusHint && (
                    <span id={descId} hidden>
                        {focusHint}
                    </span>
                )}
            </Box>
        </AppTooltip>
    );
};

/** A person's share of one milestone, as a row of "By person". */
export const ProjectWorkloadRow = ({
    task,
    openMilestone,
    maxShare,
}: Props & { maxShare: number }) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const workload = t.tasks.diagram.workload;
    const runway = t.tasks.diagram.projectRunway;
    const { share, bucket, points } = task;
    // No milestone has no id and no Weight.
    const none = task.taskId === NO_MILESTONE;
    const id = none ? "" : formatTaskDisplayId(task.row);
    const date = share?.due ? (formatMonthDay(share.due, locale) ?? share.due) : "";
    const due =
        share?.dueFrom === "sprint"
            ? { words: fmt(runway.sprintEnds, { date }), hint: text.hintSprintEnds }
            : share?.due
              ? { words: fmt(runway.due, { date }), hint: text.hintDue }
              : { words: runway.noDate, hint: text.hintBucket.none };
    const weight = { weight: task.weight, max: MAX_TASK_WEIGHT };
    // As in the task table: no chip where nothing sets a weight.
    const weighed = !none && (task.row.priority || task.row.dueDate);
    // The row's one explanation on the Tab key: it says what the other marks of the row would.
    const rowHint = [
        none ? text.noMilestoneHint : fmt(text.hintWeight, weight),
        text.hintRowTasks,
        text.hintRowPoints,
        due.hint,
    ].join(" ");

    return (
        <Box
            component="li"
            data-milestone={task.taskId}
            data-testid="project-workload-row"
            sx={{
                display: "grid",
                gridTemplateColumns: `minmax(0, 1fr) ${rem(148)} ${rem(150)}`,
                columnGap: 1.5,
                rowGap: 0.25,
                alignItems: "center",
                py: "7px",
                paddingInlineStart: "48px",
                paddingInlineEnd: "20px",
                borderTop: `1px solid ${g.border.subtle}`,
                "@container (max-width: 699px)": {
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    alignItems: "start",
                    px: "20px",
                    py: 1,
                },
            }}
        >
            <Box sx={{ minWidth: 0, "@container (max-width: 699px)": { gridColumn: "1 / -1" } }}>
                <MilestoneTitle focusHint={rowHint} openMilestone={openMilestone} task={task} />
                <Box
                    sx={{
                        ...type("body-xs"),
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        columnGap: 0.75,
                        color: g.text.secondary,
                    }}
                >
                    {id && <bdi dir="ltr">{id}</bdi>}
                    {weighed && (
                        <InfoTip
                            sx={{ display: "inline-flex" }}
                            tabIndex={-1}
                            title={fmt(text.hintWeight, weight)}
                            underline={false}
                        >
                            <WeightChip
                                label={fmt(workload.weightValue, weight)}
                                size="sm"
                                weight={task.weight}
                            />
                        </InfoTip>
                    )}
                    <InfoTip tabIndex={-1} title={text.hintRowTasks}>
                        {fmt(workload.tasks, { count: share?.count ?? 0 })}
                    </InfoTip>
                </Box>
            </Box>
            <InfoTip
                tabIndex={-1}
                title={text.hintRowPoints}
                underline={false}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    minWidth: 0,
                    "@container (max-width: 699px)": { gridColumn: 1 },
                }}
            >
                <PointsBar bucket={bucket} max={maxShare} points={points} />
                <Box component="span" sx={{ whiteSpace: "nowrap" }}>
                    {fmt(workload.points, { count: points })}
                </Box>
            </InfoTip>
            <InfoTip
                tabIndex={-1}
                title={due.hint}
                underline={false}
                sx={{
                    width: "fit-content",
                    color:
                        bucket === "overdue"
                            ? toneCss("danger").text
                            : bucket === "today"
                              ? g.text.primary
                              : g.text.secondary,
                    fontWeight: bucket === "overdue" || bucket === "today" ? 600 : 400,
                    "@container (max-width: 699px)": { gridColumn: 2, gridRow: 2 },
                }}
            >
                {due.words}
            </InfoTip>
        </Box>
    );
};

/** A person's share of one milestone, as a block of "By due window". Taller is more points. */
export const ProjectWorkloadBlock = ({ task, openMilestone }: Props) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const { points, bucket } = task;
    // One point is one line; above that two lines and a little more for each point, so a taller
    // block is still more points without a screenful per milestone.
    const height = points <= 1 ? POINT_HEIGHT : 40 + (Math.min(points, MAX_BLOCK_POINTS) - 2) * 4;
    const oneLine = points <= 1;
    const none = task.taskId === NO_MILESTONE;
    const id = none ? "" : formatTaskDisplayId(task.row);
    const weight = { weight: task.weight, max: MAX_TASK_WEIGHT };
    const chip = !none && (task.row.priority || task.row.dueDate) && (
        <WeightChip
            label={fmt(t.tasks.diagram.workload.weightValue, weight)}
            size="sm"
            weight={task.weight}
        />
    );
    const pointWords = fmt(t.tasks.diagram.workload.points, { count: points });
    // The block's one explanation: the weight, then what its height comes from.
    const hint = [none ? "" : fmt(text.hintWeight, weight), text.hintRowPoints]
        .filter(Boolean)
        .join(" ");
    return (
        <Box
            data-points={points}
            data-testid="board-block"
            sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: "7px",
                height: rem(height),
                mb: 0.5,
                px: "8px",
                overflow: "hidden",
                border: `1px solid ${g.border.default}`,
                borderInlineStart: dueStripe(bucket),
                borderRadius: g.radius.sm,
                background: g.bg.subtle,
            }}
        >
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    pt: "1px",
                    display: "flex",
                    flexDirection: oneLine ? "row" : "column",
                    gap: oneLine ? 0.75 : 0,
                    ...type("body-xs"),
                    lineHeight: rem(17),
                }}
            >
                <Box sx={{ minWidth: 0, flex: oneLine ? "1 1 0" : "0 0 auto" }}>
                    <MilestoneTitle
                        // As many lines as the height holds, one of them for the points.
                        clamp={Math.max(1, Math.floor(height / 17) - 1)}
                        focusHint={hint}
                        openMilestone={openMilestone}
                        task={task}
                    />
                </Box>
                {/* The title is already a stop, and says the same. */}
                <InfoTip
                    tabIndex={-1}
                    title={hint}
                    underline={false}
                    sx={{
                        flexShrink: 0,
                        width: "fit-content",
                        maxWidth: "100%",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        color: g.text.secondary,
                    }}
                >
                    {oneLine ? (
                        chip || pointWords
                    ) : (
                        <>
                            {id && (
                                <>
                                    <bdi dir="ltr">{id}</bdi>{" "}
                                </>
                            )}
                            {chip} {pointWords}
                        </>
                    )}
                </InfoTip>
            </Box>
        </Box>
    );
};
