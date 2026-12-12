import { useMemo, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Alert, Box, IconButton } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../theme/tokens";
import { formatMonthDay, todayCalendarIso } from "../../../../utils/calendarDate";
import {
    projectStandings,
    VERDICT_ORDER,
    type MilestoneRow,
    type MilestoneVerdict,
} from "../utils/milestoneVerdict";
import type { TaskGraphViewProps } from "./taskGraphViews";

type GroupId = "attention" | "wait" | "ok" | "cannot";

const GROUPS: ReadonlyArray<{ id: GroupId; verdicts: readonly MilestoneVerdict[] }> = [
    { id: "attention", verdicts: ["late", "miss"] },
    { id: "wait", verdicts: ["wait"] },
    { id: "ok", verdicts: ["ok"] },
    { id: "cannot", verdicts: ["noDate", "empty"] },
];

const EDGE: Record<MilestoneVerdict, string> = {
    late: g.danger.solid,
    miss: g.danger.solid,
    wait: g.warning.solid,
    ok: g.success.solid,
    noDate: g.border.strong,
    empty: g.border.default,
};

/** How a verdict is painted in the bar and its key. "Will miss" is outlined, so it is not
 *  told from "Late" by a word alone; the two that cannot be judged are one grey. */
const swatch = (
    verdict: MilestoneVerdict
): { background?: string; border?: string; boxSizing?: "border-box" } =>
    verdict === "miss"
        ? { boxSizing: "border-box", border: `2px solid ${g.danger.solid}` }
        : { background: verdict === "empty" ? g.border.strong : EDGE[verdict] };

const CANNOT: readonly MilestoneVerdict[] = ["noDate", "empty"];

const WORD: Record<MilestoneVerdict, string> = {
    late: g.danger.text,
    miss: g.danger.text,
    wait: g.warning.text,
    ok: g.success.text,
    noDate: g.text.secondary,
    empty: g.text.secondary,
};

/** Items joined by " · ", each kept as its own node. */
const Dotted = ({ items }: { items: React.ReactNode[] }) => (
    <>
        {items.map((item, i) => (
            <span key={i}>
                {i > 0 ? " · " : ""}
                {item}
            </span>
        ))}
    </>
);

/**
 * Runway one level up (MIP-3136, drawings in MIP-3135): a status line for the project, then each
 * open milestone with its progress, date, verdict and what holds it up. Pressing a milestone's
 * title goes down to its own task graph. It reads what the milestone graph already loaded.
 */
const ProjectRunwayView = ({ data, sprintEndByTaskId, onOpenMilestone }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.projectRunway;
    const tips = text.tips;
    const { graph, error, setError } = data;
    const today = todayCalendarIso();

    const project = useMemo(
        () => (graph ? projectStandings(graph, today, sprintEndByTaskId ?? new Map()) : null),
        [graph, today, sprintEndByTaskId]
    );
    // What could not be judged is folded until asked for: it is the longest and least urgent.
    const [folded, setFolded] = useState<ReadonlySet<GroupId>>(new Set(["cannot"]));

    if (!project) return null;
    const { rows, counts } = project;
    const date = (iso: string) => formatMonthDay(iso, locale) ?? iso;

    const headline = [
        fmt(text.headline, { ok: counts.ok, total: rows.length }),
        ...(counts.late > 0 ? [fmt(text.headlineLate, { count: counts.late })] : []),
        ...(counts.miss > 0 ? [fmt(text.headlineMiss, { count: counts.miss })] : []),
    ].join(text.join);

    const cannot = CANNOT.reduce((n, v) => n + counts[v], 0);
    const legend = [
        ...VERDICT_ORDER.filter((v) => counts[v] > 0 && !CANNOT.includes(v)).map((v) => ({
            verdict: v,
            label: text.verdicts[v],
            tip: tips[v],
            count: counts[v],
        })),
        ...(cannot > 0
            ? [
                  {
                      verdict: "noDate" as const,
                      label: text.groups.cannot,
                      tip: tips.cannot,
                      count: cannot,
                  },
              ]
            : []),
    ];

    const renderRow = (row: MilestoneRow) => {
        const name = row.title || t.tasks.milestones.untitled;
        const links: React.ReactNode[] = [];
        if (row.waitsOn.length > 0)
            links.push(
                <InfoTip title={tips.waitsOn}>
                    {fmt(text.waitsOn, { names: row.waitsOn.join(", ") })}
                </InfoTip>
            );
        if (row.holdsUp.length > 0)
            links.push(
                <InfoTip title={tips.holdsUp}>
                    {fmt(text.holdsUp, { names: row.holdsUp.join(", ") })}
                </InfoTip>
            );
        if (row.dueAfter > 0)
            links.push(
                <InfoTip title={tips.dueAfter}>
                    {fmt(text.dueAfter, { count: row.dueAfter })}
                </InfoTip>
            );
        if (row.overdue > 0)
            links.push(
                <InfoTip title={tips.overdue}>{fmt(text.overdue, { count: row.overdue })}</InfoTip>
            );

        const why: React.ReactNode[] = [];
        if (row.finish != null && row.verdict !== "wait")
            why.push(
                <InfoTip title={tips.finish}>
                    {fmt(text.finish, { date: date(row.finish) })}
                </InfoTip>
            );
        if (row.waiting > 0 && row.verdict !== "empty")
            why.push(
                <InfoTip title={tips.waits}>
                    {row.waiting === row.open
                        ? text.allWait
                        : fmt(text.someWait, { wait: row.waiting, total: row.open })}
                </InfoTip>
            );

        return (
            <Box
                key={row.taskId}
                data-milestone-row={row.taskId}
                role="listitem"
                sx={{
                    display: "grid",
                    gridTemplateColumns: {
                        xs: "minmax(0,1fr) auto",
                        md: "minmax(0,1fr) 150px 120px minmax(180px,28%)",
                    },
                    gridTemplateAreas: {
                        xs: `"main main" "status status" "progress due"`,
                        md: `"main progress due status"`,
                    },
                    alignItems: { xs: "end", md: "center" },
                    columnGap: 2,
                    rowGap: 0.5,
                    px: 2,
                    py: 1,
                    borderTop: `1px solid ${g.border.subtle}`,
                    borderInlineStart: `3px solid ${EDGE[row.verdict]}`,
                }}
            >
                <Box sx={{ gridArea: "main", minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0 }}>
                        <Box
                            component="span"
                            sx={{ ...type("body-xs"), color: g.text.secondary, flexShrink: 0 }}
                        >
                            {row.displayId}
                        </Box>
                        <InfoTip
                            pressOpens={false}
                            title={tips.openGraph}
                            control={
                                <Box
                                    aria-label={fmt(text.openGraph, { title: name })}
                                    component="button"
                                    type="button"
                                    sx={{
                                        all: "unset",
                                        cursor: "pointer",
                                        ...type("body-sm"),
                                        fontWeight: 500,
                                        color: g.text.primary,
                                        minWidth: 0,
                                        overflowWrap: "anywhere",
                                        borderRadius: g.radius.xs,
                                        "&:hover": { textDecoration: "underline" },
                                        "&:focus-visible": focusRing,
                                    }}
                                    onClick={() => onOpenMilestone?.(row.taskId)}
                                >
                                    {name}
                                </Box>
                            }
                        />
                    </Box>
                    {links.length > 0 && (
                        <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                            <Dotted items={links} />
                        </Box>
                    )}
                </Box>
                <Box sx={{ gridArea: "progress", minWidth: 0, ...type("body-xs") }}>
                    {row.total > 0 ? (
                        <>
                            <Box
                                aria-hidden="true"
                                sx={{
                                    height: 6,
                                    mb: 0.5,
                                    maxWidth: 200,
                                    borderRadius: g.radius.full,
                                    background: g.border.subtle,
                                    overflow: "hidden",
                                }}
                            >
                                <Box
                                    sx={{
                                        height: "100%",
                                        width: `${(row.closed / row.total) * 100}%`,
                                        background: g.accent.solid,
                                    }}
                                />
                            </Box>
                            <Box component="span" sx={{ color: g.text.secondary }}>
                                <InfoTip title={tips.progress}>
                                    {fmt(text.progress, { closed: row.closed, total: row.total })}
                                </InfoTip>
                            </Box>
                        </>
                    ) : (
                        <Box component="span" sx={{ color: g.text.secondary }}>
                            {text.noTasks}
                        </Box>
                    )}
                </Box>
                <Box
                    sx={{
                        gridArea: "due",
                        ...type("body-xs"),
                        color: g.text.secondary,
                        justifySelf: { xs: "end", md: "start" },
                    }}
                >
                    {row.due == null ? (
                        text.noDate
                    ) : row.dueFrom === "sprint" ? (
                        <InfoTip title={tips.sprintEnds}>
                            {fmt(text.sprintEnds, { date: date(row.due) })}
                        </InfoTip>
                    ) : (
                        fmt(text.due, { date: date(row.due) })
                    )}
                </Box>
                <Box sx={{ gridArea: "status", minWidth: 0 }}>
                    <Box sx={{ ...type("body-sm"), fontWeight: 600, color: WORD[row.verdict] }}>
                        <InfoTip title={tips[row.verdict]}>{text.verdicts[row.verdict]}</InfoTip>
                    </Box>
                    {why.length > 0 && (
                        <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                            <Dotted items={why} />
                        </Box>
                    )}
                </Box>
            </Box>
        );
    };

    return (
        <Box
            data-testid="project-runway"
            sx={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: "auto" }}
        >
            {error && (
                <Alert
                    color="danger"
                    role="alert"
                    size="sm"
                    sx={{ m: 1 }}
                    variant="soft"
                    endDecorator={
                        <IconButton
                            aria-label={t.common.actions.close}
                            color="danger"
                            size="sm"
                            variant="plain"
                            onClick={() => setError(null)}
                        >
                            <CloseRoundedIcon />
                        </IconButton>
                    }
                >
                    {error}
                </Alert>
            )}
            {rows.length === 0 ? (
                <EmptyState body={text.emptyHint} size="sm" title={text.noMilestones} />
            ) : (
                <>
                    <Box
                        sx={{
                            px: 2,
                            py: 1.5,
                            background: g.bg.subtle,
                            borderBottom: `1px solid ${g.border.default}`,
                        }}
                    >
                        <Box
                            component="h3"
                            data-testid="project-headline"
                            sx={{ ...type("title-sm"), color: g.text.primary, m: 0 }}
                        >
                            <InfoTip placement="bottom" title={tips.head}>
                                {headline}
                            </InfoTip>
                        </Box>
                        <Box
                            aria-label={text.barLabel}
                            role="img"
                            sx={{ display: "flex", gap: "2px", my: 1 }}
                        >
                            {rows.map((row) => (
                                <Box
                                    key={row.taskId}
                                    sx={{
                                        flex: 1,
                                        maxWidth: 60,
                                        height: 8,
                                        borderRadius: g.radius.xs,
                                        ...swatch(row.verdict),
                                    }}
                                />
                            ))}
                        </Box>
                        <Box
                            data-testid="project-key"
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                columnGap: 2,
                                rowGap: 0.5,
                                ...type("body-xs"),
                                color: g.text.secondary,
                            }}
                        >
                            {legend.map(({ verdict, label, tip, count }) => (
                                <Box
                                    key={verdict}
                                    component="span"
                                    sx={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 0.75,
                                    }}
                                >
                                    <Box
                                        aria-hidden="true"
                                        component="span"
                                        sx={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: g.radius.full,
                                            ...swatch(verdict),
                                        }}
                                    />
                                    <InfoTip placement="bottom" title={tip}>
                                        {label}
                                    </InfoTip>
                                    <Box
                                        component="b"
                                        sx={{ fontWeight: 600, color: g.text.primary }}
                                    >
                                        {count}
                                    </Box>
                                </Box>
                            ))}
                        </Box>
                        <Box sx={{ ...type("body-xs"), color: g.text.secondary, mt: 0.75 }}>
                            <Dotted
                                items={[
                                    <InfoTip placement="bottom" title={tips.closedOf}>
                                        {fmt(text.closedOf, {
                                            closed: project.closed,
                                            total: project.total,
                                        })}
                                    </InfoTip>,
                                    ...(project.nextDue
                                        ? [
                                              <InfoTip placement="bottom" title={tips.nextDue}>
                                                  {fmt(text.nextDue, {
                                                      date: date(project.nextDue.date),
                                                      count: project.nextDue.count,
                                                  })}
                                              </InfoTip>,
                                          ]
                                        : []),
                                ]}
                            />
                        </Box>
                    </Box>
                    {GROUPS.map((group) => {
                        const inGroup = rows.filter((r) => group.verdicts.includes(r.verdict));
                        if (inGroup.length === 0) return null;
                        const open = !folded.has(group.id);
                        const tip =
                            group.id === "attention"
                                ? tips.attention
                                : group.id === "cannot"
                                  ? tips.cannot
                                  : tips[group.id];
                        return (
                            <Box key={group.id}>
                                <Box component="h4" sx={{ m: 0, px: 1.5, pt: 1.5, pb: 0.5 }}>
                                    <InfoTip
                                        pressOpens={false}
                                        title={tip}
                                        control={
                                            <Box
                                                aria-expanded={open}
                                                component="button"
                                                type="button"
                                                sx={{
                                                    all: "unset",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: 0.5,
                                                    minHeight: 32,
                                                    px: 0.5,
                                                    cursor: "pointer",
                                                    borderRadius: g.radius.sm,
                                                    ...type("body-xs"),
                                                    fontWeight: 600,
                                                    color: g.text.secondary,
                                                    "&:hover": { color: g.text.primary },
                                                    "&:focus-visible": focusRing,
                                                }}
                                                onClick={() =>
                                                    setFolded((cur) => {
                                                        const next = new Set(cur);
                                                        if (open) next.add(group.id);
                                                        else next.delete(group.id);
                                                        return next;
                                                    })
                                                }
                                            >
                                                <ExpandMoreRoundedIcon
                                                    aria-hidden="true"
                                                    sx={{
                                                        fontSize: 16,
                                                        transform: open
                                                            ? "none"
                                                            : "rotate(-90deg)",
                                                    }}
                                                />
                                                {text.groups[group.id]}
                                                <Box component="span" sx={{ fontWeight: 400 }}>
                                                    {inGroup.length}
                                                </Box>
                                            </Box>
                                        }
                                    />
                                </Box>
                                {open && (
                                    <Box aria-label={text.listLabel} role="list">
                                        {inGroup.map(renderRow)}
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                    <Box
                        sx={{
                            px: 2,
                            py: 1.25,
                            borderTop: `1px solid ${g.border.default}`,
                            ...type("body-xs"),
                            color: g.text.secondary,
                        }}
                    >
                        {text.footer}
                    </Box>
                </>
            )}
        </Box>
    );
};

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default ProjectRunwayView;
