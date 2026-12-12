// A project's Workload draws milestones where a milestone's draws tasks (MIP-3137): the row of
// "By person", the block of "By due window", and the title both share.

import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { BUCKET_TONE } from "../../components/dashboard/capacityBuckets";
import { TaskMentionHoverCard } from "../../components/TaskMentionHoverCard";
import { toneCss, toneSolid } from "../../meta/taskTone";
import { formatTaskDisplayId } from "../../utils/taskDisplayId";
import { MAX_TASK_WEIGHT, weightBand } from "../../utils/taskWeight";
import { NO_MILESTONE } from "./projectWorkloadModel";
import { ViewHint } from "./ViewHint";
import { POINT_HEIGHT } from "./WorkloadBoard";
import type { WorkloadTask } from "./workloadModel";

/** A block stops growing here: one milestone can hold a hundred points. */
export const MAX_BLOCK_POINTS = 32;

/** One point is one line; above that two lines and a little more for each point, so a taller
 *  block is still more points without a screenful per milestone. */
export const blockHeight = (points: number): number =>
    points <= 1 ? POINT_HEIGHT : 40 + (Math.min(points, MAX_BLOCK_POINTS) - 2) * 4;

type Props = {
    task: WorkloadTask;
    openMilestone?: (taskId: number) => void;
};

/**
 * The milestone's name. Resting on it shows the card a `#` mention shows; pressing it goes down
 * to the milestone's own Workload. The tasks in no milestone are words only.
 */
const MilestoneTitle = ({ task, openMilestone, clamp }: Props & { clamp?: number }) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const { row } = task;
    const name = row.title || t.tasks.milestones.untitled;
    // Clamped on a span: a button does not clamp in every browser.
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
            <ViewHint hint={text.noMilestoneHint} underline sx={{ fontWeight: 500 }}>
                {words}
            </ViewHint>
        );

    return (
        <AppTooltip
            describeChild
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
        >
            <Box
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
            </Box>
        </AppTooltip>
    );
};

const WeightSquare = ({ task, small }: { task: WorkloadTask; small?: boolean }) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const size = small ? { width: 19, height: 18 } : { width: 24, height: 24 };
    // No milestone, no Weight: the place stays empty so the titles line up.
    if (task.taskId === NO_MILESTONE)
        return <Box aria-hidden="true" component="span" sx={{ ...size, flexShrink: 0 }} />;
    const values = { weight: task.weight, max: MAX_TASK_WEIGHT };
    return (
        <ViewHint
            hint={fmt(text.hintWeight, values)}
            label={fmt(t.tasks.table.weightTooltip, values)}
            sx={{
                ...type(small ? "body-xs" : "title-sm"),
                ...size,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 600,
                color: "white",
                backgroundColor: weightBand(task.weight).color,
            }}
        >
            {task.weight}
        </ViewHint>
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
    const id = task.taskId === NO_MILESTONE ? "" : formatTaskDisplayId(task.row);
    const date = share?.due ? (formatMonthDay(share.due, locale) ?? share.due) : "";
    const due =
        share?.dueFrom === "sprint"
            ? { words: fmt(runway.sprintEnds, { date }), hint: text.hintSprintEnds }
            : share?.due
              ? { words: fmt(runway.due, { date }), hint: text.hintDue }
              : { words: runway.noDate, hint: text.hintBucket.none };

    return (
        <Box
            component="li"
            data-testid="project-workload-row"
            data-milestone={task.taskId}
            sx={{
                display: "grid",
                gridTemplateColumns: "24px minmax(0, 1fr) 148px 150px",
                columnGap: 1.5,
                rowGap: 0.25,
                alignItems: "center",
                py: "7px",
                paddingInlineStart: "54px",
                paddingInlineEnd: "18px",
                borderTop: `1px solid ${g.border.subtle}`,
                "@container (max-width: 699px)": {
                    gridTemplateColumns: "24px minmax(0, 1fr) auto",
                    alignItems: "start",
                    px: "14px",
                    py: 1,
                },
            }}
        >
            <WeightSquare task={task} />
            <Box sx={{ minWidth: 0 }}>
                <MilestoneTitle openMilestone={openMilestone} task={task} />
                <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    {id && (
                        <>
                            <bdi dir="ltr">{id}</bdi>
                            {" · "}
                        </>
                    )}
                    <ViewHint hint={text.hintRowTasks} underline>
                        {fmt(workload.tasks, { count: share?.count ?? 0 })}
                    </ViewHint>
                </Box>
            </Box>
            <ViewHint
                hint={text.hintRowPoints}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    minWidth: 0,
                    "@container (max-width: 699px)": { gridColumn: 2 },
                }}
            >
                <Box
                    aria-hidden="true"
                    component="span"
                    sx={{
                        width: 72,
                        height: 8,
                        flexShrink: 0,
                        display: "flex",
                        borderRadius: g.radius.full,
                        background: g.border.subtle,
                        overflow: "hidden",
                    }}
                >
                    <Box
                        component="span"
                        sx={{
                            width: `${(points / Math.max(1, maxShare)) * 100}%`,
                            minWidth: 2,
                            background: toneSolid(BUCKET_TONE[bucket]).bg,
                        }}
                    />
                </Box>
                <Box component="span" sx={{ whiteSpace: "nowrap" }}>
                    {fmt(workload.points, { count: points })}
                </Box>
            </ViewHint>
            <ViewHint
                hint={due.hint}
                sx={{
                    width: "fit-content",
                    color:
                        bucket === "overdue"
                            ? toneCss("danger").text
                            : bucket === "today"
                              ? toneCss("warning").text
                              : g.text.secondary,
                    fontWeight: bucket === "overdue" || bucket === "today" ? 600 : 400,
                    "@container (max-width: 699px)": { gridColumn: 3, gridRow: 2 },
                }}
            >
                {due.words}
            </ViewHint>
        </Box>
    );
};

/** A person's share of one milestone, as a block of "By due window". Taller is more points. */
export const ProjectWorkloadBlock = ({ task, openMilestone }: Props) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload.project;
    const { points, bucket } = task;
    const height = blockHeight(points);
    const oneLine = points <= 1;
    const id = task.taskId === NO_MILESTONE ? "" : formatTaskDisplayId(task.row);
    return (
        <Box
            data-points={points}
            data-testid="board-block"
            sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: "7px",
                height,
                mb: 0.5,
                px: "6px",
                overflow: "hidden",
                border: `1px solid ${g.border.default}`,
                borderInlineStart: `4px solid ${toneSolid(BUCKET_TONE[bucket]).bg}`,
                borderRadius: g.radius.sm,
                background: g.bg.subtle,
            }}
        >
            <Box sx={{ mt: "1px", display: "flex" }}>
                <WeightSquare task={task} small />
            </Box>
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    pt: "1px",
                    display: "flex",
                    flexDirection: oneLine ? "row" : "column",
                    gap: oneLine ? 0.75 : 0,
                    ...type("body-xs"),
                    lineHeight: "17px",
                }}
            >
                <Box sx={{ minWidth: 0, flex: oneLine ? "1 1 0" : "0 0 auto" }}>
                    <MilestoneTitle
                        // As many lines as the height holds, one of them for the points.
                        clamp={Math.max(1, Math.floor(height / 17) - 1)}
                        openMilestone={openMilestone}
                        task={task}
                    />
                </Box>
                <ViewHint
                    hint={text.hintRowPoints}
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
                    {!oneLine && id && (
                        <>
                            <bdi dir="ltr">{id}</bdi>
                            {" · "}
                        </>
                    )}
                    {fmt(t.tasks.diagram.workload.points, { count: points })}
                </ViewHint>
            </Box>
        </Box>
    );
};
