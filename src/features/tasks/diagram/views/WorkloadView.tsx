import { useId, useMemo, useState } from "react";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Alert, Box, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { SegmentedChips } from "../../../../components/ui/dashboard/SegmentedChips";
import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { useWorkloadViewPreference } from "../../../../hooks/common/useWorkloadViewPreference";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../theme/tokens";
import type { TaskTableProps } from "../../../../types/tasks";
import {
    calendarDaysUntil,
    formatMonthDay,
    parseCalendarDate,
    todayCalendarIso,
} from "../../../../utils/calendarDate";
import { AssigneeAvatar } from "../../components/card";
import { BUCKETS } from "../../components/dashboard/capacityBuckets";
import { PriorityIcon } from "../../components/meta/PriorityIcon";
import { StatusLabel } from "../../components/meta/StatusLabel";
import { WeightChip } from "../../components/meta/WeightChip";
import { EFFORT_NAMES, toneCss } from "../../meta/taskTone";
import { formatTaskDisplayId } from "../../utils/taskDisplayId";
import { taskMetaLabel } from "../../utils/taskMeta";
import { effortPoints, MAX_TASK_WEIGHT, type DueBucket } from "../../utils/taskWeight";
import { finishedTasks } from "../utils/finishedTasks";
import { closedMilestones } from "../utils/milestoneVerdict";
import { BucketDot } from "./bucketDot";
import { dueFill } from "./dueColors";
import { PointsBar } from "./PointsBar";
import { ProjectDoneList } from "./ProjectDoneList";
import {
    buildProjectWorkload,
    MAX_BLOCK_POINTS,
    type ProjectWorkload,
} from "./projectWorkloadModel";
import { ProjectWorkloadBlock, ProjectWorkloadRow } from "./ProjectWorkloadRows";
import { QUIET_LINE } from "./spareStyle";
import type { TaskGraphViewProps } from "./taskGraphViews";
import { WorkloadBoard } from "./WorkloadBoard";
import {
    buildWorkload,
    doneByPerson,
    UNASSIGNED,
    withDonePeople,
    type WorkloadPerson,
    type WorkloadTask,
} from "./workloadModel";

/** Below this width of the view itself (not of the window) rows stack. */
const NARROW = "@container (max-width: 699px)";
/** The headline's left edge of the other schedule views, kept by everything under it. */
const PX = { px: "20px" } as const;
/** Where a person's name starts, past the avatar: their tasks start there too. */
const UNDER_NAME = "48px";

/** A person with more milestones than this sees the first ones, and a button for the rest. */
const MILESTONES_SHOWN = 6;
/** The points of the biggest task: a full bar. */
const MAX_POINTS = effortPoints("Extensive");
const NO_SPRINTS: ReadonlyMap<number, string> = new Map();

/**
 * The Workload view (MIP-3133): "Who carries what". One sentence on top, then each person with
 * their effort points (the dashboard's "Team Capacity" currency and due windows) and their open
 * tasks by title, highest Task Weight first. No calendar and no days of work. The same numbers
 * also come as a board by due window (MIP-3134, `WorkloadBoard`), behind a switch.
 *
 * In a project's milestone graph (MIP-3137) a person's rows are milestones, not tasks.
 */
const WorkloadView = ({
    data,
    schedule,
    sprintEndByTaskId = NO_SPRINTS,
    onOpenMilestone,
    hideClosed,
}: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload;
    const capacity = t.tasks.dashboard.capacity;
    const rows = data.graph?.tasks;
    const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
    const [grouping, setGrouping] = useWorkloadViewPreference();
    // A project's person shows their first milestones until asked for all.
    const [all, setAll] = useState<ReadonlySet<string>>(new Set());
    const [keyOpen, setKeyOpen] = useState(false);
    const keyId = useId();
    const board = grouping === "window";

    const todayIso = schedule.today ?? todayCalendarIso();
    const graph = data.graph;
    const isProject = graph?.kind === "milestones";
    const words = text.project;
    const project: ProjectWorkload | null = useMemo(
        () =>
            graph?.kind === "milestones"
                ? buildProjectWorkload(
                      graph,
                      { unassigned: text.noOne, noMilestone: words.noMilestone },
                      sprintEndByTaskId,
                      parseCalendarDate(todayIso) ?? new Date()
                  )
                : null,
        [graph, text.noOne, words.noMilestone, sprintEndByTaskId, todayIso]
    );
    const taskWork = useMemo(
        () =>
            isProject
                ? null
                : buildWorkload(rows ?? [], text.noOne, parseCalendarDate(todayIso) ?? new Date()),
        [isProject, rows, text.noOne, todayIso]
    );
    const work = (project ?? taskWork)!;
    const done = useMemo(
        () => doneByPerson(graph && !hideClosed ? finishedTasks(graph) : []),
        [graph, hideClosed]
    );
    const people = useMemo(
        () => withDonePeople(work.people, done, text.noOne),
        [work.people, done, text.noOne]
    );
    // A project's rows are milestones, so what is closed there is a milestone: listed below.
    const doneMilestones = useMemo(
        () => (graph && isProject && !hideClosed ? closedMilestones(graph) : []),
        [graph, isProject, hideClosed]
    );
    const number = useMemo(
        () => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
        [locale]
    );
    const root = rows?.find((row) => Number(row.id) === data.graph?.rootTaskId);
    const isMilestone = root?.isMilestone === true;

    const errorAlert = data.error && (
        <Alert color="danger" sx={{ m: 1 }} variant="soft">
            {data.error}
        </Alert>
    );

    if (work.taskCount === 0 && done.size === 0 && doneMilestones.length === 0) {
        const anyTask = project
            ? project.anyTask
            : (rows ?? []).some((row) => Number(row.id) !== data.graph?.rootTaskId);
        return (
            <Box sx={{ flex: 1, overflow: "auto" }}>
                {errorAlert}
                <EmptyState size="sm" title={anyTask ? text.allDone : text.noTasks} />
            </Box>
        );
    }

    const shortDate = (iso: string) => formatMonthDay(iso, locale) ?? iso;
    const longDate = (iso: string) =>
        parseCalendarDate(iso)?.toLocaleDateString(locale, {
            weekday: "short",
            month: "short",
            day: "numeric",
        }) ?? iso;

    const share = work.evenShare == null ? null : number.format(Math.round(work.evenShare));
    const persons = work.people.filter((p) => p.id !== UNASSIGNED);
    const heaviest = persons.find((p) => p.tooMuch);

    const sentence = (() => {
        if (work.taskCount === 0) return text.allDone;
        if (work.persons === 0)
            return fmt(text.sayNobody, { points: work.openPoints, count: work.taskCount });
        if (work.persons === 1) {
            const [only] = persons;
            return only.points === work.openPoints
                ? fmt(text.sayOne, { person: only.name, points: only.points, count: only.count })
                : fmt(text.sayOneAndNobody, {
                      person: only.name,
                      points: only.points,
                      left: work.openPoints,
                  });
        }
        return heaviest
            ? fmt(text.sayTooMuch, {
                  person: heaviest.name,
                  points: heaviest.points,
                  left: work.openPoints,
                  share: share ?? "",
              })
            : fmt(text.saySpread, {
                  share: fmt(text.points, { count: Math.round(work.evenShare ?? 0) }),
              });
    })();

    const due = (() => {
        const dueIso = root?.dueDate;
        const diff = dueIso ? calendarDaysUntil(dueIso, parseCalendarDate(todayIso)!) : null;
        if (!dueIso || diff == null) {
            return schedule.targetSource === "sprintEnd" && schedule.target != null
                ? { line: fmt(text.noDueSprint, { date: longDate(schedule.target) }), past: false }
                : { line: text.noDue, past: false };
        }
        const words = isMilestone ? text.milestone : text.task;
        const line =
            diff > 0
                ? fmt(words.dueIn, { date: longDate(dueIso), count: diff })
                : diff === 0
                  ? fmt(words.dueToday, { date: longDate(dueIso) })
                  : diff === -1
                    ? fmt(words.dueYesterday, { date: longDate(dueIso) })
                    : fmt(words.duePast, { date: longDate(dueIso) });
        return { line, past: diff < 0 };
    })();

    const bucketName = (bucket: DueBucket) => capacity[bucket];

    const barHint = (person: WorkloadPerson) => {
        const parts = BUCKETS.filter((b) => person.buckets[b] > 0)
            .map((b) =>
                fmt(capacity.effortTooltip, { label: bucketName(b), points: person.buckets[b] })
            )
            .join(", ");
        return work.persons > 1 && person.id !== UNASSIGNED
            ? `${parts}. ${fmt(text.hintMark, { share: share ?? "" })}`
            : parts;
    };

    const totalHint = (person: WorkloadPerson) =>
        fmt(person.id === UNASSIGNED ? text.hintNobodyTotal : text.hintTotal, {
            card: capacity.title,
        });
    // From the rounded share, the one the sentence on top says.
    const flagWords = (person: WorkloadPerson) =>
        fmt(text.flag, { count: person.points - Math.round(work.evenShare ?? 0) });

    // The person's one explanation on the Tab key: it says the total's and the flag's too.
    const bar = (person: WorkloadPerson) => (
        <InfoTip
            label={`${person.name}: ${barHint(person)}`}
            sx={{ display: "block", position: "relative", py: "5px", minWidth: 0 }}
            title={barHint(person)}
            focusTitle={[
                `${barHint(person)}.`,
                totalHint(person),
                ...(person.tooMuch ? [`${flagWords(person)}. ${text.hintTooMuch}`] : []),
            ].join(" ")}
        >
            <Box
                component="span"
                sx={{
                    display: "flex",
                    gap: "2px",
                    height: 8,
                    borderRadius: g.radius.full,
                    background: g.border.subtle,
                    overflow: "hidden",
                }}
            >
                {BUCKETS.filter((b) => person.buckets[b] > 0).map((b) => (
                    <Box
                        key={b}
                        component="span"
                        data-segment={b}
                        sx={{
                            flex: `${person.buckets[b]} 1 0`,
                            minWidth: 2,
                            ...dueFill(b),
                        }}
                    />
                ))}
                {work.maxPoints > person.points && (
                    <Box component="span" sx={{ flex: `${work.maxPoints - person.points} 1 0` }} />
                )}
            </Box>
            {work.persons > 1 && person.id !== UNASSIGNED && work.evenShare != null && (
                <Box
                    component="span"
                    data-testid="even-share"
                    sx={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        ...QUIET_LINE,
                        insetInlineStart: `calc(${(work.evenShare / work.maxPoints) * 100}% - 0.5px)`,
                    }}
                />
            )}
        </InfoTip>
    );

    const taskRow = (task: WorkloadTask) => {
        const { row, bucket } = task;
        const id = formatTaskDisplayId(row);
        const level = taskMetaLabel(row.effortLevel, t.tasks.filters);
        const weightHint = fmt(text.hintWeight, { weight: task.weight, max: MAX_TASK_WEIGHT });
        const effortHint = row.effortLevel
            ? fmt(text.hintEffort, { level, points: task.points })
            : text.hintEffortUnset;
        const date = row.dueDate ? shortDate(row.dueDate) : "";
        const when =
            bucket === "none"
                ? text.whenNone
                : fmt(
                      bucket === "overdue"
                          ? text.whenOverdue
                          : bucket === "today"
                            ? text.whenToday
                            : text.whenDue,
                      { date }
                  );
        return (
            <Box
                key={task.taskId}
                component="li"
                data-testid="workload-task"
                sx={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) 148px 150px",
                    columnGap: 1.5,
                    rowGap: 0.25,
                    alignItems: "center",
                    py: "7px",
                    paddingInlineStart: UNDER_NAME,
                    paddingInlineEnd: PX.px,
                    borderTop: `1px solid ${g.border.subtle}`,
                    [NARROW]: {
                        gridTemplateColumns: "minmax(0, 1fr) auto",
                        alignItems: "start",
                        px: PX.px,
                        py: 1,
                    },
                }}
            >
                <Box sx={{ minWidth: 0, [NARROW]: { gridColumn: "1 / -1" } }}>
                    {/* The row is one Tab stop: a focus the keyboard makes says what its marks say. */}
                    <AppTooltip
                        maxWidth={280}
                        placement="bottom-start"
                        title={[weightHint, effortHint, text.hintBucket[bucket]].join(" ")}
                        describeChild
                        disableHoverListener
                        disableTouchListener
                    >
                        <Box
                            component="button"
                            type="button"
                            sx={{
                                display: "block",
                                maxWidth: "100%",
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
                                "&:focus-visible": { outline: `2px solid ${g.focus}` },
                            }}
                            onClick={() => data.openPreview(task.taskId)}
                        >
                            <bdi>{row.title || t.tasks.diagram.untitled}</bdi>
                        </Box>
                    </AppTooltip>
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
                        <PriorityIcon priority={row.priority} size={14} />
                        {/* As in the task table: no chip where nothing sets a weight. */}
                        {(row.priority || row.dueDate) && (
                            <InfoTip
                                sx={{ display: "inline-flex" }}
                                tabIndex={-1}
                                title={weightHint}
                                underline={false}
                            >
                                <WeightChip
                                    label={fmt(text.weightValue, { weight: task.weight })}
                                    size="sm"
                                    weight={task.weight}
                                />
                            </InfoTip>
                        )}
                        <StatusLabel
                            customStatusId={row.customStatusId}
                            projectId={row.projectId}
                            status={row.status}
                        />
                    </Box>
                </Box>
                <InfoTip
                    tabIndex={-1}
                    title={effortHint}
                    underline={false}
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        width: "fit-content",
                        whiteSpace: "nowrap",
                        [NARROW]: { gridColumn: 1 },
                    }}
                >
                    <PointsBar
                        bucket={bucket}
                        guessed={!row.effortLevel}
                        max={MAX_POINTS}
                        points={task.points}
                    />
                    {fmt(text.points, { count: task.points })}
                </InfoTip>
                <InfoTip
                    tabIndex={-1}
                    title={text.hintBucket[bucket]}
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
                        [NARROW]: { gridColumn: 2, gridRow: 2 },
                    }}
                >
                    {when}
                </InfoTip>
            </Box>
        );
    };

    const milestoneRows = (person: WorkloadPerson) => {
        // Folding one row away behind a button saves nothing.
        const long = person.tasks.length > MILESTONES_SHOWN + 1;
        const showAll = !long || all.has(person.id);
        const shown = showAll ? person.tasks : person.tasks.slice(0, MILESTONES_SHOWN);
        return (
            <>
                {shown.map((task) => (
                    <ProjectWorkloadRow
                        key={task.taskId}
                        maxShare={project!.maxShare}
                        openMilestone={onOpenMilestone}
                        task={task}
                    />
                ))}
                {long && (
                    <Box
                        component="li"
                        sx={{
                            paddingInlineStart: UNDER_NAME,
                            borderTop: `1px solid ${g.border.subtle}`,
                            [NARROW]: { paddingInlineStart: PX.px },
                        }}
                    >
                        <Box
                            aria-expanded={showAll}
                            component="button"
                            type="button"
                            sx={{
                                minHeight: 36,
                                p: 0,
                                border: 0,
                                background: "none",
                                font: "inherit",
                                fontWeight: 500,
                                color: g.accent.text,
                                cursor: "pointer",
                                "&:hover": { textDecoration: "underline" },
                                "&:focus-visible": focusRing,
                            }}
                            onClick={() =>
                                setAll((before) => {
                                    const next = new Set(before);
                                    if (!next.delete(person.id)) next.add(person.id);
                                    return next;
                                })
                            }
                        >
                            {showAll
                                ? words.showFewer
                                : fmt(words.showMore, {
                                      count: person.tasks.length - MILESTONES_SHOWN,
                                      // What is folded away, so a big one is not hidden unsaid.
                                      points: fmt(text.points, {
                                          count: person.tasks
                                              .slice(MILESTONES_SHOWN)
                                              .reduce((sum, task) => sum + task.points, 0),
                                      }),
                                  })}
                        </Box>
                    </Box>
                )}
            </>
        );
    };

    // A closed task: its title, id and status. No weight, effort or date: nothing is left to do.
    const doneRow = (row: TaskTableProps) => (
        <Box
            key={row.id}
            component="li"
            data-testid="workload-done"
            sx={{
                py: "5px",
                paddingInlineStart: UNDER_NAME,
                paddingInlineEnd: PX.px,
                borderTop: `1px solid ${g.border.subtle}`,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1,
                color: g.text.secondary,
                [NARROW]: { px: PX.px },
            }}
        >
            <Box
                component="button"
                type="button"
                sx={{
                    minWidth: 0,
                    p: 0,
                    border: 0,
                    background: "none",
                    font: "inherit",
                    color: "inherit",
                    textAlign: "start",
                    overflowWrap: "anywhere",
                    cursor: "pointer",
                    "&:hover": { textDecoration: "underline" },
                    "&:focus-visible": { outline: `2px solid ${g.focus}` },
                }}
                onClick={() => data.openPreview(Number(row.id))}
            >
                <bdi>{row.title || t.tasks.diagram.untitled}</bdi>
            </Box>
            <Box
                sx={{
                    ...type("body-xs"),
                    display: "flex",
                    alignItems: "center",
                    columnGap: 0.75,
                }}
            >
                <bdi dir="ltr">{formatTaskDisplayId(row)}</bdi>
                <StatusLabel
                    customStatusId={row.customStatusId}
                    projectId={row.projectId}
                    status={row.status}
                />
            </Box>
        </Box>
    );

    const section = (person: WorkloadPerson) => {
        const open = !folded.has(person.id);
        const unassigned = person.id === UNASSIGNED;
        return (
            <Box
                key={person.id}
                aria-label={person.name}
                component="section"
                data-person={person.id}
                sx={{ borderTop: `1px solid ${g.border.subtle}` }}
            >
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: "minmax(120px, 186px) minmax(0, 1fr) 150px",
                        columnGap: 1.5,
                        rowGap: 0.5,
                        alignItems: "center",
                        pt: 1.5,
                        pb: 1,
                        ...PX,
                        [NARROW]: { gridTemplateColumns: "minmax(0, 1fr) auto" },
                    }}
                >
                    <Box
                        aria-expanded={open}
                        component="button"
                        type="button"
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1,
                            minWidth: 0,
                            minHeight: 32,
                            p: 0,
                            border: 0,
                            background: "none",
                            font: "inherit",
                            color: g.text.primary,
                            textAlign: "start",
                            cursor: "pointer",
                            "&:focus-visible": { outline: `2px solid ${g.focus}` },
                        }}
                        onClick={() =>
                            setFolded((before) => {
                                const next = new Set(before);
                                if (!next.delete(person.id)) next.add(person.id);
                                return next;
                            })
                        }
                    >
                        <AssigneeAvatar
                            name={unassigned ? null : person.name}
                            size="xs"
                            userId={unassigned ? null : person.id}
                        />
                        <Box
                            component="span"
                            sx={{ ...type("title-sm"), minWidth: 0, overflowWrap: "anywhere" }}
                        >
                            <bdi>{person.name}</bdi>
                        </Box>
                        <ExpandMoreRoundedIcon
                            aria-hidden="true"
                            sx={{
                                fontSize: 16,
                                flexShrink: 0,
                                transform: open ? "none" : "rotate(-90deg)",
                            }}
                        />
                    </Box>
                    <Box sx={{ minWidth: 0, [NARROW]: { gridColumn: "1 / -1", gridRow: 2 } }}>
                        {person.count > 0 && bar(person)}
                    </Box>
                    <InfoTip
                        sx={{ color: g.text.secondary, width: "fit-content" }}
                        tabIndex={-1}
                        title={totalHint(person)}
                    >
                        <Box component="b" sx={{ color: g.text.primary }}>
                            {fmt(text.points, { count: person.points })}
                        </Box>
                        {" · "}
                        {fmt(text.tasks, { count: person.count })}
                    </InfoTip>
                </Box>
                {person.tooMuch && (
                    <Box sx={{ paddingInlineStart: UNDER_NAME, paddingInlineEnd: PX.px, pb: 1 }}>
                        <InfoTip
                            tabIndex={-1}
                            title={text.hintTooMuch}
                            underline={false}
                            sx={{
                                ...type("body-xs"),
                                display: "inline-block",
                                px: 1,
                                py: 0.25,
                                border: `1px solid ${g.border.strong}`,
                                borderRadius: g.radius.sm,
                                color: g.text.primary,
                                fontWeight: 600,
                            }}
                        >
                            {flagWords(person)}
                        </InfoTip>
                    </Box>
                )}
                {open && (
                    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                        {project ? milestoneRows(person) : person.tasks.map(taskRow)}
                        {done.get(person.id)?.map(doneRow)}
                    </Box>
                )}
            </Box>
        );
    };

    const term = (word: string, hint: string, rest: string) => (
        <Box component="p" sx={{ m: 0, mb: 0.5 }}>
            <InfoTip title={hint}>
                <Box component="b" sx={{ color: g.text.primary }}>
                    {word}
                </Box>
            </InfoTip>
            {": "}
            {rest}
        </Box>
    );

    const hintPoints = fmt(text.hintPoints, { card: capacity.title });

    const bucketHint = project ? words.hintBucket : text.hintBucket;
    const effortSure =
        work.noEffort > 0
            ? fmt(text.sureNoEffort, { count: work.noEffort, total: work.taskCount })
            : fmt(text.sureAllEffort, { count: work.taskCount });
    const sure = project
        ? [
              effortSure,
              project.undated > 0
                  ? fmt(words.sureUndated, {
                        count: project.undated,
                        total: project.milestonesWithWork,
                    })
                  : words.sureAllDated,
              fmt(words.scope, { card: capacity.title }),
          ]
        : [
              effortSure,
              work.noDue === 0
                  ? text.sureAllDue
                  : work.noDue === work.taskCount
                    ? text.sureNoneDue
                    : fmt(text.sureSomeDue, { count: work.noDue, total: work.taskCount }),
              fmt(isMilestone ? text.milestone.scope : text.task.scope, { card: capacity.title }),
          ];

    const colourKey = (
        <Box
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1.75,
                rowGap: 0.5,
            }}
        >
            <span>{project ? words.colourIsDue : text.colourIsDue}</span>
            {BUCKETS.map((b) => (
                <InfoTip
                    key={b}
                    title={bucketHint[b]}
                    underline={false}
                    sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.625,
                    }}
                >
                    <BucketDot bucket={b} />
                    {b === "week" ? fmt(text.weekRange, { week: bucketName(b) }) : bucketName(b)}
                </InfoTip>
            ))}
            {/* Only "By person" draws the line, and only with someone to share with. Its key sits
                apart from the due colours: it is not one of them. */}
            {!board && work.persons > 1 && (
                <InfoTip
                    title={text.hintShare}
                    underline={false}
                    sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.625,
                        marginInlineStart: "auto",
                        [NARROW]: { flexBasis: "100%", marginInlineStart: 0 },
                    }}
                >
                    <Box
                        aria-hidden="true"
                        component="span"
                        data-testid="even-share-key"
                        sx={{ ...QUIET_LINE, height: 14, mx: "3px" }}
                    />
                    {text.keyShare}
                </InfoTip>
            )}
        </Box>
    );

    return (
        <Box
            data-testid="workload-view"
            sx={{
                flex: 1,
                minWidth: 0,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                containerType: "inline-size",
                ...type("body-sm"),
                color: g.text.primary,
                fontVariantNumeric: "tabular-nums",
            }}
        >
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    overflow: "auto",
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                {errorAlert}
                <Box
                    sx={{
                        py: 1.5,
                        ...PX,
                        borderBottom: `1px solid ${g.border.subtle}`,
                    }}
                >
                    <Box sx={{ display: "flex", mb: 1 }}>
                        <SegmentedChips
                            ariaLabel={text.groupLabel}
                            value={grouping}
                            options={[
                                { value: "person", label: text.byPerson },
                                { value: "window", label: text.byWindow },
                            ]}
                            onChange={setGrouping}
                        />
                    </Box>
                    <Typography level="title-sm" sx={{ color: g.text.primary }}>
                        <InfoTip title={hintPoints} underline={false}>
                            {sentence}
                        </InfoTip>
                    </Typography>
                    <Box sx={{ color: g.text.secondary, mt: 0.25 }}>
                        <Box component="b" sx={{ color: g.text.primary }}>
                            {fmt(text.todayIs, { date: longDate(todayIso) })}
                        </Box>{" "}
                        {project ? (
                            <InfoTip title={words.hintAcross}>
                                {fmt(words.across, { count: project.milestones })}
                            </InfoTip>
                        ) : (
                            <Box
                                component="span"
                                data-past={due.past || undefined}
                                sx={
                                    due.past
                                        ? { color: toneCss("danger").text, fontWeight: 600 }
                                        : {}
                                }
                            >
                                {due.line}
                            </Box>
                        )}{" "}
                        <InfoTip title={text.hintLeft}>
                            {fmt(text.left, { left: work.openPoints, count: work.allPoints })}
                        </InfoTip>
                    </Box>
                </Box>
                {board ? (
                    <WorkloadBoard
                        done={done}
                        openTask={data.openPreview}
                        todayIso={todayIso}
                        work={{ ...work, people }}
                        project={
                            project
                                ? {
                                      ...words,
                                      renderBlock: (task) => (
                                          <ProjectWorkloadBlock
                                              key={task.taskId}
                                              openMilestone={onOpenMilestone}
                                              task={task}
                                          />
                                      ),
                                  }
                                : undefined
                        }
                    />
                ) : (
                    people.map(section)
                )}
                <ProjectDoneList rows={doneMilestones} onOpen={onOpenMilestone} />
                {/* The key and "how sure" stay at the bottom, also under a short list. */}
                <Box sx={{ mt: "auto" }}>
                    <Box
                        data-testid="workload-key"
                        sx={{
                            py: 1,
                            ...PX,
                            ...type("body-xs"),
                            color: g.text.secondary,
                            borderTop: `1px solid ${g.border.subtle}`,
                        }}
                    >
                        {/* On a phone the key is folded away until it is asked for. */}
                        <Box
                            aria-controls={keyId}
                            aria-expanded={keyOpen}
                            component="button"
                            type="button"
                            sx={{
                                display: "none",
                                alignItems: "center",
                                gap: 0.5,
                                minHeight: 32,
                                p: 0,
                                border: 0,
                                background: "none",
                                font: "inherit",
                                fontWeight: 600,
                                color: g.text.primary,
                                cursor: "pointer",
                                "&:focus-visible": { outline: `2px solid ${g.focus}` },
                                [NARROW]: { display: "flex" },
                            }}
                            onClick={() => setKeyOpen((open) => !open)}
                        >
                            {text.keyTitle}
                            <ExpandMoreRoundedIcon
                                aria-hidden="true"
                                sx={{
                                    fontSize: 16,
                                    transform: keyOpen ? "rotate(180deg)" : "none",
                                }}
                            />
                        </Box>
                        <Box id={keyId} sx={{ [NARROW]: { display: keyOpen ? "block" : "none" } }}>
                            {term(
                                text.effortTitle,
                                hintPoints,
                                fmt(
                                    text.howEffort,
                                    Object.fromEntries(
                                        EFFORT_NAMES.map((name) => [
                                            name.toLowerCase(),
                                            taskMetaLabel(name, t.tasks.filters),
                                        ])
                                    )
                                ) +
                                    (!board
                                        ? ""
                                        : project
                                          ? ` ${fmt(words.tallBlock, { max: MAX_BLOCK_POINTS })}`
                                          : ` ${text.tallBlock}`)
                            )}
                            {project
                                ? term(text.weightTitle, words.hintWeightWord, words.howWeight)
                                : term(text.weightTitle, text.hintWeightWord, text.howWeight)}
                            {work.persons > 1 &&
                                (board
                                    ? term(
                                          text.tooMuchTitle,
                                          text.hintTooMuch,
                                          fmt(text.howTooMuchShare, { share: share ?? "" })
                                      )
                                    : term(text.tooMuchTitle, text.hintTooMuch, text.howTooMuch))}
                            {work.persons === 1 &&
                                term(text.tooMuchTitle, text.hintTooMuch, text.howOnePerson)}
                            <Box sx={{ display: "none", [NARROW]: { display: "block" } }}>
                                {colourKey}
                            </Box>
                            {project && (
                                <Box component="p" sx={{ m: 0, mt: 0.5 }}>
                                    {fmt(words.colourNote, { card: capacity.title })}
                                </Box>
                            )}
                        </Box>
                    </Box>
                    <Box
                        data-testid="workload-sure"
                        sx={{
                            py: 1.25,
                            ...PX,
                            ...type("body-xs"),
                            color: g.text.secondary,
                            background: g.bg.subtle,
                            borderTop: `1px solid ${g.border.default}`,
                        }}
                    >
                        <InfoTip title={text.hintSure}>
                            <Box component="b" sx={{ color: g.text.primary }}>
                                {text.sureTitle}
                            </Box>
                        </InfoTip>{" "}
                        {sure.join(" ")}
                    </Box>
                </Box>
            </Box>
            {/* What the colours mean stays on screen while the people scroll; a phone has it in
                the key. */}
            <Box
                data-testid="workload-colours"
                sx={{
                    flexShrink: 0,
                    py: 0.75,
                    ...PX,
                    ...type("body-xs"),
                    color: g.text.secondary,
                    borderTop: `1px solid ${g.border.default}`,
                    [NARROW]: { display: "none" },
                }}
            >
                {colourKey}
            </Box>
        </Box>
    );
};

export default WorkloadView;
