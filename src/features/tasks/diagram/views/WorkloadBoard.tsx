import type { ReactNode } from "react";
import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g, rem, type } from "../../../../theme/tokens";
import {
    formatMonthDay,
    localCalendarIso,
    parseCalendarDate,
} from "../../../../utils/calendarDate";
import { AssigneeAvatar } from "../../components/card";
import { BUCKETS } from "../../components/dashboard/capacityBuckets";
import { WeightChip } from "../../components/meta/WeightChip";
import { formatTaskDisplayId } from "../../utils/taskDisplayId";
import { taskMetaLabel } from "../../utils/taskMeta";
import { MAX_TASK_WEIGHT, type DueBucket } from "../../utils/taskWeight";
import { BucketDot } from "./bucketDot";
import { dueStripe } from "./dueColors";
import {
    UNASSIGNED,
    type DoneByPerson,
    type Workload,
    type WorkloadPerson,
    type WorkloadTask,
} from "./workloadModel";

/** Below this width of the view itself the windows stack, each with its people under it: five
 *  columns beside the names are too narrow for a title. */
const NARROW = "@container (max-width: 899px)";

/** A block is this many pixels per effort point, so a tall stack is a heavy one. */
export const POINT_HEIGHT = 22;
const LINE = 17;

type Props = {
    work: Workload;
    todayIso: string;
    openTask: (taskId: number) => void;
    /** A project's board (MIP-3137): its rows are milestones, drawn and explained its own way. */
    project?: {
        renderBlock: (task: WorkloadTask) => ReactNode;
        noDateWhy: string;
        hintBucket: Record<DueBucket, string>;
        hintWindowTotal: string;
        hintCellNobody: string;
        /** With `{person}`. */
        hintCell: string;
    };
    /** Closed tasks, in a "Done" column of their own: no due window, since nothing is due. */
    done: DoneByPerson;
};

/**
 * The Workload view's board (MIP-3134): the dashboard's due windows as columns, a row per person,
 * each task a block as tall as its effort points. The same numbers as "By person": both read
 * `buildWorkload`. One set of elements serves the wide board and the narrow stack.
 */
export const WorkloadBoard = ({ work, todayIso, openTask, project, done }: Props) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload;
    const capacity = t.tasks.dashboard.capacity;
    const words = project ?? text;

    const today = parseCalendarDate(todayIso) ?? new Date();
    const dayFrom = (days: number) => {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
        const iso = localCalendarIso(d);
        return formatMonthDay(iso, locale) ?? iso;
    };
    const rangeOf: Record<DueBucket, string> = {
        overdue: fmt(text.colOverdue, { date: dayFrom(0) }),
        today: dayFrom(0),
        // `dueBucket`: this week is the next 7 days, later is after them.
        week: fmt(text.colWeek, { from: dayFrom(1), to: dayFrom(7) }),
        later: fmt(text.colLater, { date: dayFrom(8) }),
        none: text.colNone,
    };

    const inWindow: Record<DueBucket, number> = {
        overdue: 0,
        today: 0,
        week: 0,
        later: 0,
        none: 0,
    };
    for (const person of work.people)
        for (const b of BUCKETS) inWindow[b] += person.buckets[b] ?? 0;

    const doneCount = [...done.values()].reduce((n, list) => n + list.length, 0);
    // In rem: the headings in them grow with the browser's text size.
    const columns = `${rem(150)} ${BUCKETS.map((b) =>
        inWindow[b] > 0 ? "minmax(0, 1fr)" : rem(74)
    ).join(" ")}${doneCount > 0 ? " minmax(0, 1fr)" : ""}`;
    const doneName = t.tasks.diagram.runway.groupDone;

    const doneColumn = () => (
        <Box aria-label={doneName} component="section" sx={{ display: "contents" }} data-done>
            <Box
                sx={{
                    gridColumn: BUCKETS.length + 2,
                    gridRow: 1,
                    minWidth: 0,
                    p: 1,
                    ...type("title-sm"),
                    color: g.text.secondary,
                    borderInlineStart: `1px solid ${g.border.subtle}`,
                    [NARROW]: {
                        px: "20px",
                        pt: 1.25,
                        pb: 0,
                        border: 0,
                        borderTop: `1px solid ${g.border.subtle}`,
                    },
                }}
            >
                {doneName}
                <Box component="span" sx={{ ...type("body-xs"), marginInlineStart: 1 }}>
                    {doneCount}
                </Box>
            </Box>
            {work.people.map((person, p) => {
                const rows = done.get(person.id);
                return (
                    <Box
                        key={person.id}
                        aria-label={rows && `${person.name}, ${doneName}`}
                        data-cell={`${person.id}:done`}
                        role={rows && "group"}
                        sx={{
                            gridColumn: BUCKETS.length + 2,
                            gridRow: p + 2,
                            minWidth: 0,
                            p: rows ? 1 : 0,
                            borderTop: `1px solid ${g.border.subtle}`,
                            borderInlineStart: `1px solid ${g.border.subtle}`,
                            [NARROW]: rows
                                ? {
                                      display: "grid",
                                      gridTemplateColumns: "92px minmax(0, 1fr)",
                                      columnGap: 1,
                                      px: "20px",
                                      py: 0.75,
                                      border: 0,
                                  }
                                : { display: "none" },
                        }}
                    >
                        {rows && (
                            <>
                                <Box
                                    sx={{
                                        display: "none",
                                        minWidth: 0,
                                        ...type("body-xs"),
                                        overflowWrap: "anywhere",
                                        [NARROW]: { display: "block" },
                                    }}
                                >
                                    <bdi>{person.name}</bdi>
                                </Box>
                                <Box sx={{ minWidth: 0 }}>
                                    {rows.map((row) => (
                                        <Box
                                            key={row.id}
                                            component="button"
                                            data-testid="board-done"
                                            title={row.title ?? undefined}
                                            type="button"
                                            sx={{
                                                display: "block",
                                                width: "100%",
                                                mb: 0.5,
                                                px: "8px",
                                                minHeight: rem(POINT_HEIGHT),
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                                ...type("body-xs"),
                                                color: g.text.secondary,
                                                textAlign: "start",
                                                border: `1px solid ${g.border.subtle}`,
                                                borderRadius: g.radius.sm,
                                                background: "none",
                                                cursor: "pointer",
                                                "&:hover": { textDecoration: "underline" },
                                                "&:focus-visible": {
                                                    outline: `2px solid ${g.focus}`,
                                                    outlineOffset: -2,
                                                },
                                            }}
                                            onClick={() => openTask(Number(row.id))}
                                        >
                                            <bdi>{row.title || t.tasks.diagram.untitled}</bdi>
                                        </Box>
                                    ))}
                                </Box>
                            </>
                        )}
                    </Box>
                );
            })}
        </Box>
    );

    const block = (task: WorkloadTask) => {
        const { row, bucket, points, weight } = task;
        const id = formatTaskDisplayId(row);
        const title = row.title || t.tasks.diagram.untitled;
        const priority = taskMetaLabel(row.priority, t.tasks.filters);
        const level = taskMetaLabel(row.effortLevel, t.tasks.filters);
        const date = row.dueDate ? (formatMonthDay(row.dueDate, locale) ?? row.dueDate) : "";
        const facts = [
            id,
            fmt(text.weightValue, { weight }),
            priority && fmt(text.priority, { priority }),
            row.effortLevel
                ? fmt(text.effortValue, { level, points: fmt(text.points, { count: points }) })
                : fmt(text.effortUnset, { points: fmt(text.points, { count: points }) }),
            bucket === "none"
                ? text.whenNone
                : fmt(
                      bucket === "overdue"
                          ? text.whenOverdue
                          : bucket === "today"
                            ? text.whenToday
                            : text.whenDue,
                      { date }
                  ),
        ]
            .filter(Boolean)
            .join(" · ");
        const oneLine = points === 1;
        // As in the task table: no chip where nothing sets a weight.
        const weighed = row.priority || row.dueDate;
        const chip = weighed && (
            <WeightChip label={fmt(text.weightValue, { weight })} size="sm" weight={weight} />
        );
        // The block's one explanation: the weight, then what its height comes from.
        const meta = (
            <InfoTip
                underline={false}
                sx={{
                    ...type("body-xs"),
                    display: "block",
                    flexShrink: 0,
                    width: "fit-content",
                    maxWidth: "100%",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    lineHeight: rem(LINE),
                    whiteSpace: "nowrap",
                    color: g.text.secondary,
                }}
                title={[
                    fmt(text.hintWeight, { weight, max: MAX_TASK_WEIGHT }),
                    row.effortLevel
                        ? fmt(text.hintEffort, { level, points })
                        : text.hintEffortUnset,
                ].join(" ")}
            >
                {oneLine ? (
                    chip || fmt(text.points, { count: points })
                ) : (
                    <>
                        {id && (
                            <>
                                <bdi dir="ltr">{id}</bdi>{" "}
                            </>
                        )}
                        {chip} {fmt(text.points, { count: points })}
                    </>
                )}
            </InfoTip>
        );
        return (
            <Box
                key={task.taskId}
                data-points={points}
                data-testid="board-block"
                sx={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "7px",
                    height: rem(points * POINT_HEIGHT),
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
                    }}
                >
                    <AppTooltip maxWidth={280} title={`${title} · ${facts}`} describeChild>
                        <Box
                            component="button"
                            type="button"
                            sx={{
                                display: "block",
                                flex: oneLine ? "1 1 0" : "0 0 auto",
                                minWidth: 0,
                                p: 0,
                                border: 0,
                                background: "none",
                                font: "inherit",
                                color: g.text.primary,
                                textAlign: "start",
                                cursor: "pointer",
                                "&:hover": { textDecoration: "underline" },
                                "&:focus-visible": {
                                    outline: `2px solid ${g.focus}`,
                                    outlineOffset: -2,
                                },
                            }}
                            onClick={() => openTask(task.taskId)}
                        >
                            {/* Clamped on a span: a button does not clamp in every browser. */}
                            <Box
                                component="span"
                                sx={{
                                    display: "-webkit-box",
                                    WebkitBoxOrient: "vertical",
                                    // As many lines as the height holds, one of them for the points.
                                    WebkitLineClamp: Math.max(1, points - 1),
                                    overflow: "hidden",
                                    ...type("body-xs"),
                                    lineHeight: rem(LINE),
                                    fontWeight: 500,
                                    overflowWrap: "anywhere",
                                }}
                            >
                                <bdi>{title}</bdi>
                            </Box>
                        </Box>
                    </AppTooltip>
                    {meta}
                </Box>
            </Box>
        );
    };

    const totalHint = (person: WorkloadPerson) =>
        fmt(person.id === UNASSIGNED ? text.hintNobodyTotal : text.hintTotal, {
            card: capacity.title,
        });
    const flagHint = (person: WorkloadPerson) =>
        `${fmt(text.flag, {
            count: person.points - Math.round(work.evenShare ?? 0),
        })}. ${text.hintTooMuch}`;

    const nameOf = (person: WorkloadPerson) => {
        const unassigned = person.id === UNASSIGNED;
        return (
            <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", minWidth: 0 }}>
                <AssigneeAvatar
                    name={unassigned ? null : person.name}
                    size="xs"
                    userId={unassigned ? null : person.id}
                />
                <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ ...type("title-sm"), overflowWrap: "anywhere" }}>
                        <bdi>{person.name}</bdi>
                    </Box>
                    <InfoTip
                        sx={{ ...type("body-xs"), color: g.text.secondary }}
                        title={totalHint(person)}
                        focusTitle={
                            person.tooMuch ? `${totalHint(person)} ${flagHint(person)}` : undefined
                        }
                    >
                        {fmt(text.points, { count: person.points })}
                    </InfoTip>
                </Box>
            </Box>
        );
    };

    // In the wide board the person's total is the Tab stop and says the flag's words too. The
    // narrow stack has no such total, so there the flag is a stop of its own.
    const flag = (person: WorkloadPerson, skipTab: boolean) =>
        person.tooMuch && (
            <InfoTip
                tabIndex={skipTab ? -1 : 0}
                title={flagHint(person)}
                underline={false}
                sx={{
                    ...type("body-xs"),
                    display: "inline-block",
                    mt: 0.75,
                    px: 1,
                    py: 0.25,
                    border: `1px solid ${g.border.strong}`,
                    borderRadius: g.radius.sm,
                    color: g.text.primary,
                    fontWeight: 600,
                }}
            >
                {text.tooMuchTitle}
            </InfoTip>
        );

    return (
        <Box
            data-testid="workload-board"
            sx={{
                display: "grid",
                gridTemplateColumns: columns,
                [NARROW]: { display: "flex", flexDirection: "column" },
            }}
        >
            {/* The row labels of the wide board. */}
            {work.people.map((person, p) => (
                <Box
                    key={person.id}
                    data-person={person.id}
                    sx={{
                        gridColumn: 1,
                        gridRow: p + 2,
                        minWidth: 0,
                        py: 1.25,
                        paddingInlineStart: "20px",
                        paddingInlineEnd: 1,
                        borderTop: `1px solid ${g.border.subtle}`,
                        [NARROW]: { display: "none" },
                    }}
                >
                    {nameOf(person)}
                    {flag(person, true)}
                </Box>
            ))}
            {BUCKETS.map((b, i) => {
                const empty = inWindow[b] === 0;
                return (
                    <Box
                        key={b}
                        aria-label={capacity[b]}
                        component="section"
                        data-bucket={b}
                        sx={{ display: "contents" }}
                    >
                        <Box
                            sx={{
                                gridColumn: i + 2,
                                gridRow: 1,
                                minWidth: 0,
                                p: empty ? "8px 5px" : 1,
                                ...type("body-xs"),
                                color: g.text.secondary,
                                borderInlineStart: `1px solid ${g.border.subtle}`,
                                [NARROW]: {
                                    px: "20px",
                                    pt: empty ? 0.75 : 1.25,
                                    pb: empty ? 0.75 : 0,
                                    border: 0,
                                    borderTop: `1px solid ${g.border.subtle}`,
                                },
                            }}
                        >
                            <InfoTip
                                underline={false}
                                sx={{
                                    ...type(empty ? "body-xs" : "title-sm"),
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.75,
                                    color: empty ? g.text.secondary : g.text.primary,
                                }}
                                title={
                                    b === "none"
                                        ? `${words.hintBucket[b]} ${words.noDateWhy}`
                                        : words.hintBucket[b]
                                }
                            >
                                <BucketDot bucket={b} />
                                {capacity[b]}
                            </InfoTip>
                            <Box sx={{ [NARROW]: { display: "inline", marginInlineStart: 1 } }}>
                                {empty ? text.colEmpty : rangeOf[b]}
                                {!empty && (
                                    <Box
                                        component="span"
                                        sx={{ display: "none", [NARROW]: { display: "inline" } }}
                                    >
                                        {" · "}
                                        <InfoTip title={words.hintWindowTotal}>
                                            {fmt(text.points, { count: inWindow[b] })}
                                        </InfoTip>
                                    </Box>
                                )}
                            </Box>
                        </Box>
                        {work.people.map((person, p) => {
                            const points = person.buckets[b] ?? 0;
                            const tasks = person.tasks.filter((task) => task.bucket === b);
                            return (
                                <Box
                                    key={person.id}
                                    aria-label={`${person.name}, ${capacity[b]}`}
                                    data-cell={`${person.id}:${b}`}
                                    role="group"
                                    sx={{
                                        gridColumn: i + 2,
                                        gridRow: p + 2,
                                        minWidth: 0,
                                        p: points > 0 ? 1 : 0,
                                        borderTop: `1px solid ${g.border.subtle}`,
                                        borderInlineStart: `1px solid ${g.border.subtle}`,
                                        [NARROW]:
                                            points > 0
                                                ? {
                                                      display: "grid",
                                                      gridTemplateColumns: "92px minmax(0, 1fr)",
                                                      columnGap: 1,
                                                      px: "20px",
                                                      py: 0.75,
                                                      border: 0,
                                                  }
                                                : { display: "none" },
                                    }}
                                >
                                    {points > 0 && (
                                        <>
                                            <Box
                                                sx={{
                                                    display: "none",
                                                    minWidth: 0,
                                                    [NARROW]: { display: "block" },
                                                }}
                                            >
                                                <AssigneeAvatar
                                                    size="xs"
                                                    name={
                                                        person.id === UNASSIGNED
                                                            ? null
                                                            : person.name
                                                    }
                                                    userId={
                                                        person.id === UNASSIGNED ? null : person.id
                                                    }
                                                />
                                                <Box
                                                    sx={{
                                                        ...type("body-xs"),
                                                        overflowWrap: "anywhere",
                                                    }}
                                                >
                                                    <bdi>{person.name}</bdi>
                                                </Box>
                                                {/* Once per person in the narrow stack. */}
                                                {BUCKETS.find((x) => person.buckets[x] > 0) ===
                                                    b && flag(person, false)}
                                            </Box>
                                            <Box sx={{ minWidth: 0 }}>
                                                <InfoTip
                                                    underline={false}
                                                    sx={{
                                                        ...type("title-sm"),
                                                        display: "block",
                                                        width: "fit-content",
                                                        mb: 0.625,
                                                    }}
                                                    title={
                                                        person.id === UNASSIGNED
                                                            ? words.hintCellNobody
                                                            : fmt(words.hintCell, {
                                                                  person: person.name,
                                                              })
                                                    }
                                                >
                                                    {fmt(text.points, { count: points })}
                                                </InfoTip>
                                                {tasks.map(project?.renderBlock ?? block)}
                                            </Box>
                                        </>
                                    )}
                                </Box>
                            );
                        })}
                    </Box>
                );
            })}
            {doneCount > 0 && doneColumn()}
        </Box>
    );
};
