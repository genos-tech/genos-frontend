import { Suspense, useMemo, useState } from "react";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Chip, IconButton, LinearProgress, Stack, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { Spinner } from "../../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useCloseOnBack } from "../../../../hooks/common/useCloseOnBack";
import { useHideClosedPreference } from "../../../../hooks/common/useHideClosedPreference";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { useTaskDiagramViewPreference } from "../../../../hooks/common/useTaskDiagramViewPreference";
import { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation, type Locale } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { formatMonthDay, todayCalendarIso } from "../../../../utils/calendarDate";
import { ToneLabel } from "../../components/meta/ToneLabel";
import { DIAGRAM_DEFAULT_Z_INDEX, DIAGRAM_LIFT, DiagramZIndexProvider } from "../diagramZIndex";
import { useTaskGraphData } from "../hooks/useTaskGraphData";
import { TaskGraphKind, TaskGraphScope } from "../types";
import { computeSchedule } from "../utils/computeSchedule";
import { finishedTasks } from "../utils/finishedTasks";
import { closedMilestones } from "../utils/milestoneVerdict";
import { HEALTH_TONE } from "../utils/scheduleStatus";
import { RootBlockersLine } from "../views/RootBlockersLine";
import { ScheduleHeadlineLine } from "../views/ScheduleHeadlineLine";
import { PROJECT_SCHEDULE_VIEWS, SCHEDULE_VIEWS } from "../views/scheduleViews";
import { TaskGraphViewFrame, type ViewOption } from "../views/TaskGraphViewFrame";
import { initialTaskGraphView, type TaskGraphViewId } from "../views/taskGraphViews";
import { HEALTH_COLOR } from "./nodeTone";
import { TaskFlowCanvasView } from "./TaskFlowCanvas";
import { buildSprintLookup } from "./taskFlowCanvasHelpers";
import { WorkingDaysChip } from "./WorkingDaysChip";

// Exported so LazyTaskDiagram can mirror this signature without a value
// import (a value import there would defeat the whole point).
export type ModalTaskDiagramProps = {
    open: boolean;
    onClose: () => void;
    myself: UserProps;
    /**
     * Any task in the tree to be drawn — the graph loader walks up
     * `parentTaskId` from here to find the chain top and draws that whole
     * hierarchy. Callers opening the diagram from a task preview can pass
     * the previewed task even when it's a leaf sub-task; they do NOT need
     * to resolve the root themselves (and shouldn't use the stored
     * `rootTaskId` column for it, which can lag a milestone move).
     */
    rootTaskId: number;
    /** "tree" (default): the whole hierarchy the task sits in, from its milestone down.
     *  "task": only this task and its subtasks (MIP-1094). */
    scope?: TaskGraphScope;
    /** `milestones`: every milestone of the project with the dependencies between them, and no
     *  task to start from (`rootTaskId` is then ignored; pass `NO_ROOT_TASK_ID`) (MIP-3035). */
    graphKind?: TaskGraphKind;
    /** Required so we can fetch project tasks in one call. */
    projectId: number;
    /** Header title — typically "<displayId> · <title>". */
    rootLabel: string;
    useTM: TaskManagementState;
    /** Needed so a click on an external ghost can switch the current
     *  project before opening that task's preview. */
    usePM: ProjectManagementState;
    /** Optional. When present, the canvas shows sprint info on
     *  milestone nodes + in the header overview pill. */
    useSM?: SprintMilestoneManagementState;
    /** Stacking override for modal-hosted openers — see
     *  `diagramZIndex.ts`. Defaults to DIAGRAM_DEFAULT_Z_INDEX (9999),
     *  the page-hosted layer. */
    zIndex?: number;
    /** Optional. When set, task nodes assigned to this user get a distinct
     *  focus color so the viewer can spot their own tasks/subtasks in the
     *  tree. Opt-in — only the dashboard's "Assigned Milestones" section
     *  passes it; every other opener leaves the graph un-highlighted. */
    highlightAssigneeId?: number | string | null;
    /** The view to open with, over the person's "Open this first" (MIP-3136: going down from a
     *  project view lands on the milestone's same view). */
    initialView?: TaskGraphViewId;
};

// Full-screen diagram modal. Substantially larger than every other
// modal in the codebase (the largest, SettingsModal, tops out at
// ~700px). Graphs need real estate; we go to 94vw × 90vh so the
// graph has room to breathe. The chrome (header + close) is
// kept minimal so the canvas dominates.
const fmtDateLabel = (iso: string | null, locale: Locale): string | null => {
    if (!iso) return null;
    return formatMonthDay(iso, locale) ?? iso;
};

/** The canvas's box, over the whole view area whether shown or not, so its size stays put. */
const canvasLayerSx = (hidden: boolean) => ({
    position: "absolute" as const,
    inset: 0,
    display: "flex",
    ...(hidden && {
        zIndex: -1,
        contentVisibility: "hidden",
        // Safari before 18 has no `content-visibility`. Every descendant, because React Flow
        // writes `visibility: visible` on its cards.
        "@supports not (content-visibility: hidden)": {
            visibility: "hidden",
            "& *": { visibility: "hidden !important" },
        },
    }),
});

export const ModalTaskDiagram = ({
    open,
    onClose,
    myself,
    rootTaskId,
    scope,
    graphKind,
    projectId,
    rootLabel,
    useTM,
    usePM,
    useSM,
    zIndex,
    highlightAssigneeId,
    initialView,
}: ModalTaskDiagramProps) => {
    const { t, locale } = useTranslation(withTasks);
    const effectiveZIndex = zIndex ?? DIAGRAM_DEFAULT_Z_INDEX;
    // Back closes the graph, not the page under it (MIP-3176).
    useCloseOnBack(open, onClose);

    // The graph's data (loading, edits, refresh) lives here, so another view can draw the same
    // graph; the schedule rollup for the header comes with it. Null while the first load is in
    // flight. The hook sits above the dialog's z-index provider, so it gets the z-index directly.
    const data = useTaskGraphData({
        myself,
        projectId,
        rootTaskId,
        scope,
        graphKind,
        useTM,
        usePM,
        useSM,
        onCloseModal: onClose,
        diagramZIndex: effectiveZIndex,
        enabled: open,
    });
    const overview = data.overview;

    // When on, closed work is left out: the graph collapses every Closed branch (a Closed
    // task and its WHOLE subtree) and the schedule views draw open work only. On until the
    // person asks to see it; the choice is one for every view and is remembered (MIP-3150).
    // The canvas works its overview out from the full graph, so `overview.closed > 0` still
    // offers the button while closed tasks are hidden.
    const [hideClosed, setHideClosed] = useHideClosedPreference();

    // The views (MIP-3113); the project milestone graph has its own (MIP-3136). The
    // view a person opens first is their own choice ("Open this first"); a view that is not
    // built falls back to Graph. Switching only changes what is drawn from the data above:
    // no new request, and the hide-closed choice stays.
    const [preferredView, setPreferredView] = useTaskDiagramViewPreference();
    const isProject = graphKind === "milestones";
    const scheduleViews = isProject ? PROJECT_SCHEDULE_VIEWS : SCHEDULE_VIEWS;
    const [chosenView, setChosenView] = useState<TaskGraphViewId | null>(initialView ?? null);
    // The milestone opened from a project view, one level down, over this dialog.
    const [openMilestone, setOpenMilestone] = useState<number | null>(null);
    const registered: TaskGraphViewId[] = ["graph", ...scheduleViews.map((v) => v.id)];
    const view =
        chosenView != null && registered.includes(chosenView)
            ? chosenView
            : initialTaskGraphView(preferredView, registered);
    const activeScheduleView = scheduleViews.find((v) => v.id === view) ?? null;
    // Once Graph has been on screen its canvas stays mounted under the other views (MIP-3164):
    // building its cards again takes over a second on a large milestone.
    const [graphOpened, setGraphOpened] = useState(false);
    if (graphOpened !== (open && (graphOpened || activeScheduleView == null))) {
        setGraphOpened(!graphOpened);
    }
    const viewOptions: ViewOption[] = [
        { id: "graph", label: t.tasks.diagram.views.graph },
        ...scheduleViews.map((v) => ({ id: v.id, label: t.tasks.diagram.views[v.id] })),
    ];
    const sprintEndByTaskId = useMemo(() => {
        if (!isProject || !data.graph) return undefined;
        const lookup = buildSprintLookup(data.graph, useSM, projectId);
        return new Map([...lookup].map(([id, sprint]) => [id, sprint.endDate]));
    }, [isProject, data.graph, useSM, projectId]);
    const milestoneRow =
        openMilestone == null
            ? null
            : (data.graph?.tasks.find((r) => Number(r.id) === openMilestone) ?? null);
    const openMilestoneLabel = [milestoneRow?.displayId, milestoneRow?.title]
        .filter(Boolean)
        .join(" · ");
    // Worked out only while a schedule view is on screen.
    const sprintEnd = overview?.sprint?.endDate ?? null;
    const schedule = useMemo(
        () =>
            activeScheduleView && data.graph
                ? computeSchedule(data.graph, todayCalendarIso(), { sprintEnd })
                : null,
        [activeScheduleView, data.graph, sprintEnd]
    );
    // The On track / At risk chip and the overdue and due-soon counts belong to Graph; the
    // schedule views have the headline, so two verdicts never disagree. A project's milestones
    // are judged one by one (MIP-3136), so its header gives no verdict of its own either.
    const graphVerdicts = activeScheduleView == null;
    const headerHealth = isProject ? null : overview?.health;
    const scheduleOnScreen = activeScheduleView != null && schedule != null;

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

    // The graph dialog keeps the layer its opener gave it (see diagramZIndex.ts): 9999 on
    // a page, host + DIAGRAM_LIFT inside a modal-hosted preview. The task-preview
    // BlockNote floating UI is pinned at 1400, so the dialog has to clear that; it
    // owns no listbox (the node popups pin themselves from the same context).
    // Hide or show closed tasks, in every view (MIP-3150). Only with a closed task to hide: on a tree
    // with none the button would change nothing.
    const closedToggleName = hideClosed
        ? t.tasks.diagram.tooltips.showClosed
        : t.tasks.diagram.tooltips.hideClosed;
    // The overview's count leaves Rejected out, and the views list those too.
    const hasClosed = useMemo(() => {
        if (!data.graph) return false;
        return isProject
            ? closedMilestones(data.graph).length > 0
            : finishedTasks(data.graph).length > 0;
    }, [data.graph, isProject]);
    const closedToggle = (hasClosed || (overview?.closed ?? 0) > 0) && (
        <AppTooltip placement="bottom" title={closedToggleName}>
            <IconButton
                aria-label={closedToggleName}
                color="neutral"
                size="sm"
                variant="plain"
                sx={{
                    flexShrink: 0,
                    color: hideClosed ? g.accent.text : g.text.secondary,
                    "&:hover": { color: g.text.primary },
                }}
                onClick={() => setHideClosed(!hideClosed)}
            >
                {hideClosed ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
            </IconButton>
        </AppTooltip>
    );

    const accessoryItems = (
        <>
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
                    <Box component="span" sx={{ display: "inline-flex", cursor: "help" }}>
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
                        px: 1.5,
                        py: 0.75,
                        borderRadius: "10px",
                        background: g.bg.subtle,
                        border: `1px solid ${g.border.default}`,
                        flex: { xs: "1 1 0", sm: "0 1 auto" },
                        minWidth: 0,
                        flexWrap: "wrap",
                        rowGap: 0.5,
                    }}
                >
                    {overview?.sprint && (
                        <Stack alignItems="center" direction="row" spacing={0.6}>
                            <BoltRoundedIcon sx={{ fontSize: 16, color: g.accent.text }} />
                            <Typography
                                level="body-sm"
                                sx={{ color: g.text.primary, fontWeight: 600 }}
                            >
                                {overview.sprint.name}
                            </Typography>
                            {sprintLabel && (
                                <Typography
                                    level="body-xs"
                                    sx={{ color: g.text.secondary, fontWeight: 500 }}
                                >
                                    {sprintLabel}
                                </Typography>
                            )}
                        </Stack>
                    )}
                    {spanLabel && (
                        <Stack alignItems="center" direction="row" spacing={0.6}>
                            <CalendarMonthRoundedIcon
                                sx={{
                                    fontSize: 16,
                                    color: g.text.secondary,
                                    opacity: 0.85,
                                }}
                            />
                            <Typography
                                level="body-sm"
                                sx={{ color: g.text.primary, fontWeight: 600 }}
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
                            sx={{ minWidth: 140 }}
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

            {/* The two view controls stay side by side when the facts wrap. */}
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, flexShrink: 0 }}>
                {closedToggle}
                <WorkingDaysChip
                    hostZIndex={effectiveZIndex}
                    projectId={projectId}
                    workingDays={
                        usePM.teamProjects?.find((p) => p.projectId === projectId)?.workingDays
                    }
                />
            </Box>
        </>
    );
    // The row of schedule facts sits in the header from `sm` up. On a phone it would squeeze
    // the title to nothing, so it is a row of its own under the header there.
    const accessorySx = {
        alignItems: "center",
        flexWrap: "wrap",
        justifyContent: "flex-end",
        gap: 1.25,
    } as const;

    return (
        <>
            <ModalFrame
                closeLabel={t.tasks.diagram.tooltips.close}
                description={rootLabel}
                icon={<AccountTreeRoundedIcon sx={{ color: g.accent.text }} />}
                open={open}
                size="canvas"
                zIndex={effectiveZIndex}
                headerAccessory={
                    <Box
                        sx={{
                            ...accessorySx,
                            display: { xs: "none", sm: "flex" },
                            maxWidth: "min(760px, 62vw)",
                        }}
                    >
                        {accessoryItems}
                    </Box>
                }
                title={
                    graphKind === "milestones"
                        ? t.tasks.diagram.milestoneTitle
                        : t.tasks.diagram.title
                }
                fillBody
                flush
                headerDivider
                onClose={onClose}
            >
                {/* Everything inside re-derives its own stacking layer
                (node-card popups, canvas-node preview opens) from
                the dialog's effective z, see diagramZIndex.ts. */}
                <DiagramZIndexProvider value={effectiveZIndex}>
                    <Box
                        sx={{
                            ...accessorySx,
                            display: { xs: "flex", sm: "none" },
                            // One row: the overview card takes what is left of it.
                            flexWrap: "nowrap",
                            justifyContent: "flex-start",
                            flexShrink: 0,
                            px: 2.5,
                            py: 1,
                            borderBottom: `1px solid ${g.border.subtle}`,
                        }}
                    >
                        {accessoryItems}
                    </Box>
                    {/* Canvas fills the rest of the dialog */}
                    <Box sx={{ flex: 1, display: "flex", minHeight: 0 }}>
                        {open && (
                            <TaskGraphViewFrame
                                active={view}
                                defaultView={preferredView}
                                views={viewOptions}
                                headline={
                                    schedule && (
                                        <>
                                            {data.graph && (
                                                <RootBlockersLine
                                                    graph={data.graph}
                                                    ids={schedule.rootBlockerIds ?? []}
                                                    onOpen={data.openPreview}
                                                />
                                            )}
                                            {!activeScheduleView?.ownSummary && (
                                                <ScheduleHeadlineLine schedule={schedule} />
                                            )}
                                        </>
                                    )
                                }
                                onSelect={setChosenView}
                                onSetDefault={setPreferredView}
                            >
                                <Box
                                    sx={{
                                        flex: 1,
                                        display: "flex",
                                        minHeight: 0,
                                        minWidth: 0,
                                        position: "relative",
                                        isolation: "isolate",
                                    }}
                                >
                                    {(graphOpened || !scheduleOnScreen) && (
                                        // `content-visibility` skips painting it, takes it out of
                                        // the Tab order, the accessibility tree and the pointer's
                                        // way, and keeps what React Flow measured (`display: none`
                                        // would not). Showing it again is cheap; `inert` or
                                        // restyling every card costs more than the target.
                                        <Box
                                            data-hidden={scheduleOnScreen || undefined}
                                            data-testid="task-graph-canvas"
                                            sx={canvasLayerSx(scheduleOnScreen)}
                                        >
                                            <TaskFlowCanvasView
                                                active={!scheduleOnScreen}
                                                data={data}
                                                graphKind={graphKind}
                                                hideClosed={hideClosed}
                                                highlightAssigneeId={highlightAssigneeId}
                                                projectId={projectId}
                                                usePM={usePM}
                                                useSM={useSM}
                                                useTM={useTM}
                                            />
                                        </Box>
                                    )}
                                    {activeScheduleView && schedule && (
                                        <Suspense fallback={<Spinner />}>
                                            <activeScheduleView.Component
                                                data={data}
                                                hideClosed={hideClosed}
                                                myUserId={myself.userId}
                                                schedule={schedule}
                                                sprintEndByTaskId={sprintEndByTaskId}
                                                onOpenMilestone={setOpenMilestone}
                                            />
                                        </Suspense>
                                    )}
                                </Box>
                            </TaskGraphViewFrame>
                        )}
                    </Box>
                </DiagramZIndexProvider>
            </ModalFrame>
            {/* Beside the dialog, not in it: its keys and clicks must not reach this one. */}
            {openMilestone != null && (
                <ModalTaskDiagram
                    // One level down, on the same view as the project's.
                    initialView={view}
                    myself={myself}
                    projectId={projectId}
                    rootLabel={openMilestoneLabel}
                    rootTaskId={openMilestone}
                    usePM={usePM}
                    useSM={useSM}
                    useTM={useTM}
                    zIndex={effectiveZIndex + DIAGRAM_LIFT}
                    open
                    onClose={() => {
                        setOpenMilestone(null);
                        // What was changed down there changes the verdicts up here.
                        void data.refresh({ layout: false });
                    }}
                />
            )}
        </>
    );
};
