import { ReactNode } from "react";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Chip, LinearProgress, Stack, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { fmt, useTranslation, type Locale } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { ToneLabel } from "../../components/meta/ToneLabel";
import { ScheduleOverview } from "../types";
import { HEALTH_TONE } from "../utils/scheduleStatus";
import { HEALTH_COLOR } from "./nodeTone";
import { WorkingDaysChip } from "./WorkingDaysChip";

const fmtDateLabel = (iso: string | null, locale: Locale): string | null => {
    if (!iso) return null;
    return formatMonthDay(iso, locale) ?? iso;
};

/** The height of the view controls: the first line everything in the row lines up on. */
const LINE_HEIGHT = 32;

// One line that never wraps, top-aligned: the two view controls stay at the same spot in every
// view, however many facts a view shows (MIP-3205). Only the facts card gives way.
const rowSx = {
    display: "flex",
    flexWrap: "nowrap",
    alignItems: "flex-start",
    gap: { xs: 0.75, sm: 1.25 },
    minWidth: 0,
} as const;

/** `header`: beside the dialog's title, from `sm` up. `phone`: a row of its own under the header,
 *  where the facts would squeeze the title to nothing. */
const placementSx = {
    header: {
        display: { xs: "none", sm: "flex" },
        justifyContent: "flex-end",
        maxWidth: { sm: "62vw", lg: "min(880px, 66vw)" },
    },
    // Two columns: the facts card takes the width, the verdict goes under the controls.
    phone: {
        display: { xs: "grid", sm: "none" },
        gridTemplateColumns: "minmax(0, 1fr) auto",
        gridTemplateRows: `${LINE_HEIGHT}px 1fr`,
        flexShrink: 0,
        px: 1.5,
        py: 1,
        borderBottom: `1px solid ${g.border.subtle}`,
    },
} as const;

type GraphHeaderFactsProps = {
    placement: keyof typeof placementSx;
    /** Null while the first load is in flight. */
    overview: ScheduleOverview | null;
    /** The verdict on the whole tree; none for a project's milestones. */
    headerHealth: ScheduleOverview["health"] | undefined;
    /** Graph only: the schedule views have their own headline. */
    graphVerdicts: boolean;
    /** The hide / show closed button, when there is closed work. */
    closedToggle: ReactNode;
    hostZIndex: number;
    projectId: number;
    workingDays: number[] | undefined;
};

export const GraphHeaderFacts = ({
    placement,
    overview,
    headerHealth,
    graphVerdicts,
    closedToggle,
    hostZIndex,
    projectId,
    workingDays,
}: GraphHeaderFactsProps) => {
    const { t, locale } = useTranslation(withTasks);
    const rawSpanLabel = (() => {
        if (!overview) return null;
        const start = fmtDateLabel(overview.spanStart, locale);
        const end = fmtDateLabel(overview.spanEnd, locale);
        if (start && end) return `${start} – ${end}`;
        return start ?? end ?? null;
    })();
    const sprintLabel = overview?.sprint
        ? `${fmtDateLabel(overview.sprint.startDate, locale)} – ${fmtDateLabel(overview.sprint.endDate, locale)}`
        : null;
    // Suppress the span row when it duplicates the sprint row — the
    // sprint chip already carries that period, and showing the same
    // dates twice in the header reads as a UI bug. Span still renders
    // when no sprint is set or the task span actually differs from the
    // sprint window.
    const spanLabel = sprintLabel && rawSpanLabel === sprintLabel ? null : rawSpanLabel;
    const progressPct =
        overview && overview.total > 0
            ? Math.round((overview.closed / overview.total) * 100)
            : null;
    const showOverview =
        overview != null && (spanLabel != null || overview.total > 0 || overview.sprint != null);
    const healthLabel = overview?.health
        ? overview.health.tone === "on-track"
            ? t.tasks.diagram.schedule.onTrack
            : overview.health.tone === "at-risk"
              ? t.tasks.diagram.schedule.atRisk
              : t.tasks.diagram.schedule.behind
        : null;

    return (
        <Box sx={{ ...rowSx, ...placementSx[placement] }}>
            {/* Schedule-health chip — the headline verdict for
                        the whole tree. Tooltip explains the maths so a
                        "Behind" verdict isn't mysterious. Hidden when
                        no window is available. */}
            {graphVerdicts && headerHealth && (
                <AppTooltip
                    placement="bottom"
                    title={fmt(t.tasks.diagram.tooltips.healthSummary, {
                        actualPct: Math.round(headerHealth.actualPct),
                        expectedPct: Math.round(headerHealth.expectedPct),
                    })}
                >
                    {/* A plain element for the tooltip to anchor on: ToneLabel is not a ref target. */}
                    <Box
                        component="span"
                        sx={{
                            display: "inline-flex",
                            alignItems: "center",
                            flexShrink: 0,
                            height: LINE_HEIGHT,
                            gridColumn: 2,
                            gridRow: 2,
                            justifySelf: "end",
                            whiteSpace: "nowrap",
                            cursor: "help",
                        }}
                    >
                        <ToneLabel size="sm" tone={HEALTH_TONE[headerHealth.tone]} dot>
                            {healthLabel}
                        </ToneLabel>
                    </Box>
                </AppTooltip>
            )}

            {/* Schedule overview pill — only renders when at
                        least one of (span, progress) is computable.
                        Tries to read as a quick at-a-glance summary
                        for the milestone or sub-tree. */}
            {showOverview && (
                <Stack
                    alignItems="center"
                    direction="row"
                    spacing={1.5}
                    sx={{
                        boxSizing: "border-box",
                        minHeight: LINE_HEIGHT,
                        px: { xs: 1, sm: 1.5 },
                        py: 0.5,
                        borderRadius: "10px",
                        background: g.bg.subtle,
                        border: `1px solid ${g.border.default}`,
                        flex: "0 1 auto",
                        gridColumn: 1,
                        gridRow: "1 / span 2",
                        minWidth: 0,
                        flexWrap: "wrap",
                        rowGap: 0.5,
                    }}
                >
                    {overview?.sprint && (
                        <Stack
                            alignItems="center"
                            direction="row"
                            sx={{ flexWrap: "wrap", columnGap: 0.6, minWidth: 0 }}
                        >
                            <BoltRoundedIcon sx={{ fontSize: 16, color: g.accent.text }} />
                            {/* A long name is cut short, never the dates. */}
                            <Typography
                                level="body-sm"
                                dir="auto"
                                title={overview.sprint.name}
                                sx={{
                                    color: g.text.primary,
                                    fontWeight: 600,
                                    minWidth: 0,
                                    // Beside its icon when the card is narrow.
                                    maxWidth: { xs: "calc(100% - 22px)", sm: 220 },
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                }}
                            >
                                {overview.sprint.name}
                            </Typography>
                            {sprintLabel && (
                                <Typography
                                    level="body-xs"
                                    sx={{
                                        color: g.text.secondary,
                                        fontWeight: 500,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {sprintLabel}
                                </Typography>
                            )}
                        </Stack>
                    )}
                    {spanLabel && (
                        <Stack
                            alignItems="center"
                            direction="row"
                            sx={{ flexWrap: "wrap", columnGap: 0.6 }}
                        >
                            <CalendarMonthRoundedIcon
                                sx={{
                                    fontSize: 16,
                                    color: g.text.secondary,
                                    opacity: 0.85,
                                }}
                            />
                            <Typography
                                level="body-sm"
                                sx={{
                                    color: g.text.primary,
                                    fontWeight: 600,
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {spanLabel}
                            </Typography>
                            {overview?.spanDays != null && (
                                <Chip
                                    size="sm"
                                    variant="outlined"
                                    sx={{
                                        fontSize: "0.65rem",
                                        fontWeight: 600,
                                        borderRadius: "5px",
                                        color: g.text.secondary,
                                    }}
                                >
                                    {fmt(t.tasks.diagram.durationDays, {
                                        count: overview.spanDays,
                                    })}
                                </Chip>
                            )}
                        </Stack>
                    )}
                    {overview &&
                        ((graphVerdicts &&
                            (overview.overdueCount > 0 || overview.dueSoonCount > 0)) ||
                            overview.blockedCount > 0) && (
                            <Stack
                                alignItems="center"
                                direction="row"
                                spacing={0.5}
                                sx={{ flexWrap: "wrap", rowGap: 0.5 }}
                            >
                                {graphVerdicts && overview.overdueCount > 0 && (
                                    <ToneLabel
                                        icon={<WarningAmberRoundedIcon sx={{ fontSize: 12 }} />}
                                        tone="danger"
                                    >
                                        {fmt(t.tasks.diagram.overdueCount, {
                                            count: overview.overdueCount,
                                        })}
                                    </ToneLabel>
                                )}
                                {graphVerdicts && overview.dueSoonCount > 0 && (
                                    <ToneLabel
                                        icon={<ScheduleRoundedIcon sx={{ fontSize: 12 }} />}
                                        tone="warning"
                                    >
                                        {fmt(t.tasks.diagram.dueSoonCount, {
                                            count: overview.dueSoonCount,
                                        })}
                                    </ToneLabel>
                                )}
                                {overview.blockedCount > 0 && (
                                    <ToneLabel
                                        icon={<BlockRoundedIcon sx={{ fontSize: 12 }} />}
                                        tone="danger"
                                    >
                                        {fmt(t.tasks.diagram.blockedCount, {
                                            count: overview.blockedCount,
                                        })}
                                    </ToneLabel>
                                )}
                            </Stack>
                        )}
                    {progressPct != null && overview && (
                        <Stack
                            alignItems="center"
                            direction="row"
                            spacing={0.75}
                            sx={{ minWidth: { xs: 100, sm: 140 } }}
                        >
                            {/* Progress bar with an absolutely-positioned
                                        "expected by now" marker. The marker sits
                                        at `expectedPct%`; visible gap between the
                                        marker and the bar's filled edge IS the
                                        schedule-health story. */}
                            <Box sx={{ flex: 1, minWidth: 60, position: "relative" }}>
                                <LinearProgress
                                    color={progressPct === 100 ? "success" : "primary"}
                                    size="sm"
                                    value={progressPct}
                                    aria-label={fmt(t.tasks.diagram.tooltips.tasksRemaining, {
                                        remaining: overview.total - overview.closed,
                                        total: overview.total,
                                    })}
                                    sx={{
                                        "--LinearProgress-thickness": "6px",
                                        // The track: on this box its own grey cannot be seen.
                                        backgroundColor: g.border.strong,
                                    }}
                                    determinate
                                />
                                {headerHealth && overview.total > 0 && (
                                    <AppTooltip
                                        title={fmt(t.tasks.diagram.tooltips.expectedByToday, {
                                            expectedPct: Math.round(headerHealth.expectedPct),
                                        })}
                                    >
                                        <Box
                                            role="img"
                                            sx={{
                                                position: "absolute",
                                                top: -2,
                                                bottom: -2,
                                                left: `${headerHealth.expectedPct}%`,
                                                width: "2px",
                                                background: HEALTH_COLOR[headerHealth.tone],
                                                borderRadius: "1px",
                                                boxShadow: `0 0 0 1px ${g.surface.raised}`,
                                                cursor: "help",
                                            }}
                                        />
                                    </AppTooltip>
                                )}
                            </Box>
                            <Typography
                                level="body-xs"
                                sx={{
                                    color: g.text.secondary,
                                    fontWeight: 600,
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {overview.closed}/{overview.total}
                            </Typography>
                        </Stack>
                    )}
                    {/* {overview?.burndown &&
                                overview.burndown.length > 0 &&
                                overview.health &&
                                overview.total > 0 && (
                                    <BurndownSparkline
                                        data={overview.burndown}
                                        total={overview.total}
                                        tone={overview.health.tone}
                                    />
                                )} */}
                </Stack>
            )}

            {/* The two view controls, always on the first line. */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.25,
                    flexShrink: 0,
                    height: LINE_HEIGHT,
                    gridColumn: 2,
                    gridRow: 1,
                    justifySelf: "end",
                }}
            >
                {closedToggle}
                <WorkingDaysChip
                    hostZIndex={hostZIndex}
                    projectId={projectId}
                    workingDays={workingDays}
                />
            </Box>
        </Box>
    );
};
