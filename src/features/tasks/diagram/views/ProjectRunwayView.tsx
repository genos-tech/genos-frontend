import { useMemo, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Alert, Box, IconButton } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { localeDirection } from "../../../../i18n/types";
import { focusRing, g, type } from "../../../../theme/tokens";
import { formatMonthDay, todayCalendarIso } from "../../../../utils/calendarDate";
import { spareDaysOf } from "../utils/milestoneSpare";
import {
    closedMilestones,
    projectStandings,
    VERDICT_ORDER,
    type MilestoneRow,
    type MilestoneVerdict,
} from "../utils/milestoneVerdict";
import { ProjectDoneList } from "./ProjectDoneList";
import { SpareBar } from "./SpareBar";
import { SpareKey } from "./SpareKey";
import { SPARE_GRID, spareColor } from "./spareStyle";
import type { TaskGraphViewProps } from "./taskGraphViews";
import { EDGE, WORD } from "./verdictColors";

type GroupId = "attention" | "wait" | "ok" | "cannot";

/** A milestone that is judged has its line, also when there is no figure for it. */
const hasBar = (verdict: MilestoneVerdict) =>
    verdict === "late" || verdict === "miss" || verdict === "ok";

const GROUPS: ReadonlyArray<{ id: GroupId; verdicts: readonly MilestoneVerdict[] }> = [
    { id: "attention", verdicts: ["late", "miss"] },
    { id: "wait", verdicts: ["wait"] },
    { id: "ok", verdicts: ["ok"] },
    { id: "cannot", verdicts: ["noDate", "empty"] },
];

/** How a verdict is painted in the bar and its key. "Will miss" is outlined, so it is not
 *  told from "Late" by a word alone; the two that cannot be judged are one grey. */
const swatch = (
    verdict: MilestoneVerdict
): { background?: string; border?: string; boxSizing?: "border-box" } =>
    verdict === "miss"
        ? { boxSizing: "border-box", border: `2px solid ${g.danger.solid}` }
        : { background: verdict === "empty" ? g.border.strong : EDGE[verdict] };

const CANNOT: readonly MilestoneVerdict[] = ["noDate", "empty"];

/** One grid for a milestone and for the column name over the rows. */
const ROW_GRID = "minmax(0,1fr) minmax(170px,26%) minmax(220px,34%)";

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
const ProjectRunwayView = ({
    data,
    sprintEndByTaskId,
    onOpenMilestone,
    hideClosed,
}: TaskGraphViewProps) => {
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

    const done = useMemo(
        () => (graph && !hideClosed ? closedMilestones(graph) : []),
        [graph, hideClosed]
    );

    if (!project) return null;
    const { rows, counts } = project;
    const date = (iso: string) => formatMonthDay(iso, locale) ?? iso;
    const rtl = localeDirection(locale) === "rtl";
    // The bars on screen, for the key. A project's finish is always an estimate.
    const marks = rows.flatMap((row) => {
        const group = GROUPS.find((g) => g.verdicts.includes(row.verdict));
        const spare = spareDaysOf(row);
        return !group || folded.has(group.id) || spare == null ? [] : [{ spare, estimated: true }];
    });
    // The column names, and the flag on top of the line, sit on the first group that has bars.
    const flagOn = GROUPS.find(
        (group) =>
            !folded.has(group.id) &&
            rows.some((r) => group.verdicts.includes(r.verdict) && spareDaysOf(r) != null)
    )?.id;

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
                <InfoTip title={tips.waitsOn} underline={false}>
                    {fmt(text.waitsOn, { names: row.waitsOn.join(", ") })}
                </InfoTip>
            );
        if (row.holdsUp.length > 0)
            links.push(
                <InfoTip title={tips.holdsUp} underline={false}>
                    {fmt(text.holdsUp, { names: row.holdsUp.join(", ") })}
                </InfoTip>
            );
        if (row.dueAfter > 0)
            links.push(
                <InfoTip title={tips.dueAfter} underline={false}>
                    {fmt(text.dueAfter, { count: row.dueAfter })}
                </InfoTip>
            );
        if (row.overdue > 0)
            links.push(
                <InfoTip sx={{ color: g.danger.text }} title={tips.overdue} underline={false}>
                    {fmt(text.overdue, { count: row.overdue })}
                </InfoTip>
            );

        const why: React.ReactNode[] = [];
        if (row.finish != null && row.verdict !== "wait")
            why.push(
                <InfoTip title={tips.finish} underline={false}>
                    {fmt(text.finish, { date: date(row.finish) })}
                </InfoTip>
            );
        // How many tasks wait explains "Only waiting"; elsewhere it is in the verdict's words.
        const waits =
            row.waiting === 0 || row.verdict === "empty"
                ? null
                : row.waiting === row.open
                  ? text.allWait
                  : fmt(text.someWait, { wait: row.waiting, total: row.open });
        if (waits && row.verdict === "wait")
            why.push(
                <InfoTip title={tips.waits} underline={false}>
                    {waits}
                </InfoTip>
            );

        const spare = spareDaysOf(row);
        const spareText =
            spare == null
                ? null
                : spare < 0
                  ? fmt(t.tasks.diagram.runway.over, { count: -spare })
                  : spare === 0
                    ? t.tasks.diagram.runway.noSpare
                    : fmt(t.tasks.diagram.runway.spare, { count: spare });
        const hasLine = hasBar(row.verdict);

        return (
            <Box
                key={row.taskId}
                data-milestone-row={row.taskId}
                role="listitem"
                sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "minmax(0,1fr)", md: ROW_GRID },
                    gridTemplateAreas: {
                        xs: `"main" "status" "bar"`,
                        md: `"main status bar"`,
                    },
                    alignItems: "center",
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
                <Box sx={{ gridArea: "status", minWidth: 0 }}>
                    <Box sx={{ ...type("body-sm"), fontWeight: 600, color: WORD[row.verdict] }}>
                        <InfoTip
                            underline={false}
                            title={[tips[row.verdict], row.verdict !== "wait" && waits]
                                .filter(Boolean)
                                .join("\n")}
                        >
                            {text.verdicts[row.verdict]}
                        </InfoTip>
                    </Box>
                    <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                        <Dotted
                            items={[
                                row.due == null ? (
                                    text.noDate
                                ) : row.dueFrom === "sprint" ? (
                                    <InfoTip title={tips.sprintEnds} underline={false}>
                                        {fmt(text.sprintEnds, { date: date(row.due) })}
                                    </InfoTip>
                                ) : (
                                    fmt(text.due, { date: date(row.due) })
                                ),
                                ...why,
                                row.total > 0 ? (
                                    <InfoTip title={tips.progress} underline={false}>
                                        {fmt(text.progress, {
                                            closed: row.closed,
                                            total: row.total,
                                        })}
                                    </InfoTip>
                                ) : (
                                    text.noTasks
                                ),
                            ]}
                        />
                    </Box>
                </Box>
                <Box
                    sx={{
                        gridArea: "bar",
                        minWidth: 0,
                        alignSelf: { md: "stretch" },
                        mt: { md: "-9px" },
                        mb: { md: -1 },
                        display: hasLine ? "block" : { xs: "none", md: "block" },
                    }}
                >
                    {/* The column name explains the line to the keyboard: no stop per row. */}
                    {hasLine && spare != null && (
                        <InfoTip
                            tabIndex={-1}
                            title={`${tips.bar} ${t.tasks.diagram.tips.barDashed}`}
                            underline={false}
                            sx={{
                                display: "grid",
                                gridTemplateColumns: SPARE_GRID,
                                alignItems: "center",
                                columnGap: 1,
                                height: "100%",
                            }}
                        >
                            {/* The finish is Genos's estimate ("~"), so the bar is dashed, as in a
                                milestone's own Runway. */}
                            <SpareBar spare={spare} estimated />
                            <Box
                                component="span"
                                sx={{
                                    ...type("body-xs"),
                                    color: spareColor(spare),
                                    fontWeight: spare < 0 ? 600 : 500,
                                }}
                            >
                                {spareText}
                            </Box>
                        </InfoTip>
                    )}
                    {hasLine && spare == null && (
                        <Box
                            sx={{
                                display: "grid",
                                gridTemplateColumns: SPARE_GRID,
                                columnGap: 1,
                                height: "100%",
                            }}
                        >
                            <SpareBar spare={null} />
                        </Box>
                    )}
                </Box>
            </Box>
        );
    };

    return (
        <Box
            data-testid="project-runway"
            sx={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}
        >
            <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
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
                {rows.length === 0 && done.length === 0 ? (
                    <EmptyState body={text.emptyHint} size="sm" title={text.noMilestones} />
                ) : (
                    <>
                        {rows.length > 0 && (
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
                                <Box
                                    sx={{ ...type("body-xs"), color: g.text.secondary, mt: 0.75 }}
                                >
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
                                                      <InfoTip
                                                          placement="bottom"
                                                          title={tips.nextDue}
                                                      >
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
                        )}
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
                                    {open && inGroup.some((r) => spareDaysOf(r) != null) && (
                                        <Box
                                            data-testid="project-spare-column"
                                            sx={{
                                                display: { xs: "none", md: "grid" },
                                                gridTemplateColumns: ROW_GRID,
                                                columnGap: 2,
                                                px: 2,
                                                pb: 0.5,
                                                borderInlineStart: "3px solid transparent",
                                                ...type("body-xs"),
                                                color: g.text.secondary,
                                            }}
                                        >
                                            <Box
                                                sx={{
                                                    gridColumn: 3,
                                                    display: "grid",
                                                    gridTemplateColumns: SPARE_GRID,
                                                    alignItems: "end",
                                                    columnGap: 1,
                                                }}
                                            >
                                                {/* Stretched to the rows, so the flag's line runs on. */}
                                                <Box
                                                    sx={{
                                                        alignSelf: "stretch",
                                                        display: "grid",
                                                        mb: -0.5,
                                                    }}
                                                >
                                                    <SpareBar
                                                        cap={group.id === flagOn}
                                                        rtl={rtl}
                                                        spare={null}
                                                    />
                                                </Box>
                                                <Box>
                                                    <InfoTip title={tips.bar}>
                                                        {t.tasks.diagram.runway.colSpare}
                                                    </InfoTip>
                                                </Box>
                                            </Box>
                                        </Box>
                                    )}
                                    {open && (
                                        <Box aria-label={text.listLabel} role="list">
                                            {inGroup.map(renderRow)}
                                        </Box>
                                    )}
                                </Box>
                            );
                        })}
                        <ProjectDoneList rows={done} onOpen={onOpenMilestone} />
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
            {marks.length > 0 && (
                <SpareKey
                    line={{ label: t.tasks.diagram.runway.keyDue, tip: tips.bar }}
                    marks={marks}
                    overTip={tips.keyOver}
                    rtl={rtl}
                    spareTip={tips.keySpare}
                />
            )}
        </Box>
    );
};

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default ProjectRunwayView;
