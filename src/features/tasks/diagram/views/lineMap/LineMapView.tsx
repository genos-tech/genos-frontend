import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Alert, Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { EmptyState } from "../../../../../components/ui/feedback/EmptyState";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { localeDirection } from "../../../../../i18n/types";
import { g, type } from "../../../../../theme/tokens";
import { useArchiveState } from "../../../../archive/archiveState";
import { useProjectReadOnly } from "../../../../archive/useProjectReadOnly";
import { isoOfDay } from "../../utils/lineMapGeometry";
import { previewSchedule } from "../../utils/previewSchedule";
import type { TaskGraphViewProps } from "../taskGraphViews";
import { ViewHint } from "../ViewHint";
import { useLineMapModel } from "./lineMapModel";
import { LineMapPanel } from "./LineMapPanel";
import { LineMapRows } from "./LineMapRows";
import { LineMapSummary, LineMapSure } from "./LineMapSummary";
import { LineMapSvg } from "./LineMapSvg";
import { FinishFlag, StatusDot, StatusKey } from "./StatusDot";
import { useDotMove } from "./useDotMove";
import { useLinks } from "./useLinks";
import { useWidth } from "./useWidth";
import { WaitPicker } from "./WaitPicker";

/** Under this width the map turns upright (a phone, or a narrow dialog). */
const UPRIGHT_BELOW = 640;
const PANEL_W = 280;

/**
 * The Line map (MIP-3116, plan MIP-2961): each line is a chain of tasks that wait on each other,
 * each stop a task on the day it should finish, its status shown by colour and shape (MIP-3159).
 * The thick line sets the end date. Picking a stop fades everything outside its chain and fills the
 * side panel.
 */
const LineMapView = ({ data, schedule, hideClosed }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const doneText = t.tasks.diagram.runway.groupDone;
    const rtl = localeDirection(locale) === "rtl";
    const [showAll, setShowAll] = useState(false);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const model = useLineMapModel(schedule, data.graph, showAll, hideClosed);
    const { el: box, ref, width } = useWidth();
    const { ref: scrollRef, width: mapWidth } = useWidth();
    const upright = width > 0 && width < UPRIGHT_BELOW;
    const hidden = model.map.lines.length - model.firstCount;
    const selected = selectedId != null ? (model.info.get(selectedId) ?? null) : null;
    const chain = selected ? model.chainOf(selected.taskId) : null;
    const panelW = upright ? width : PANEL_W;

    // Moving a dot to change its due date (MIP-3147). An archived project is read-only, and a
    // closed task is history.
    const readOnly = useProjectReadOnly();
    const archived = useArchiveState().archivedProjects;
    const canLink = (id: number) =>
        !readOnly &&
        !model.info.get(id)?.done &&
        !archived.some((p) => String(p.projectId) === model.info.get(id)?.projectId);
    const canMove = (id: number) => model.map.axis === "epochDay" && canLink(id);
    // Linking tasks (MIP-3148): `waitFor` is the task whose picker is open.
    const links = useLinks({ data, schedule, info: model.info, canLink });
    const [waitFor, setWaitFor] = useState<number | null>(null);
    const [focusId, setFocusId] = useState<number | null>(null);
    const mover = useDotMove({
        dayOf: (id) => model.map.stopByTaskId.get(id)?.day ?? null,
        dueOf: (id) => model.info.get(id)?.dueDate ?? null,
        canMove,
        onChange: (id, patch) => {
            // The reason of an earlier refusal must not stand beside this save.
            data.setError?.(null);
            return data.changeTask(id, patch);
        },
        minDay:
            Math.min(
                dayNumber(model.todayIso),
                // Closed tasks reach back: they do not open the past to a drag.
                ...model.map.lines
                    .slice(0, model.visibleCount)
                    .filter((l) => !l.taskIds.some((id) => model.info.get(id)?.done))
                    .map((l) => l.startDay)
            ) - 1,
        // The stop may be drawn on another line now: focus it again, unless the person left it.
        onKeysSaved: (id) => {
            const at = document.activeElement;
            const own = at?.getAttribute("data-stop") ?? at?.getAttribute("data-row");
            if (at === document.body || own === String(id)) setFocusId(id);
        },
    });
    const { move } = mover;
    // While a dot moves, the chain around it is drawn as it would be. Nothing is saved.
    const moving = move?.taskId ?? null;
    const movingDay = move?.day ?? null;
    const { shown, finishIso } = useMemo(() => {
        if (moving == null || movingDay == null || !data.graph)
            return { shown: model, finishIso: null };
        const next = previewSchedule(data.graph, schedule, moving, isoOfDay(movingDay));
        const info = new Map(model.info);
        // Where it would really finish, when that is another day than the one it is held on.
        const held = isoOfDay(movingDay);
        const real = next.byId.get(moving)?.end ?? null;
        for (const [id, task] of model.info) {
            const scheduled = next.byId.get(id) ?? task.scheduled;
            if (id !== moving) {
                info.set(id, { ...task, scheduled });
                continue;
            }
            // The moved dot is where the person holds it, also before what it waits on.
            const end = isoOfDay(movingDay);
            const start = scheduled.start && scheduled.start < end ? scheduled.start : end;
            info.set(id, { ...task, scheduled: { ...scheduled, start, end, estimated: false } });
        }
        return { shown: { ...model, info }, finishIso: real === held ? null : real };
    }, [model, moving, movingDay, data.graph, schedule]);
    // What the chip over a moving dot says.
    const moveText = move
        ? [
              fmt(text.dueMark, { date: mover.dateText(isoOfDay(move.day)) }),
              finishIso && `${text.finishes} ${mover.dateText(finishIso)}`,
          ]
              .filter(Boolean)
              .join(" · ")
        : "";
    const hintId = useId();
    const { cancel } = mover;
    useEffect(() => {
        if (move && !model.info.has(move.taskId)) cancel();
    }, [move, model.info, cancel]);
    // Turned upright or back mid-move: the dot under the pointer is another one now.
    useEffect(() => cancel, [upright, cancel]);

    // A pick that left the schedule (closed, deleted) clears itself.
    useEffect(() => {
        if (selectedId != null && !model.info.has(selectedId)) setSelectedId(null);
    }, [selectedId, model.info]);

    // The control that had focus (a panel link, Clear) is gone after these: move focus to the
    // task's stop or row, so a keyboard user keeps their place.
    useEffect(() => {
        if (focusId == null) return;
        box?.querySelector<HTMLElement>(
            `[data-stop="${focusId}"], [data-row="${focusId}"]`
        )?.focus({ preventScroll: true });
        setFocusId(null);
    }, [focusId, box]);

    // On a phone the panel sticks over the bottom of the list: scroll a picked row above it.
    const panelRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        const panelEl = panelRef.current;
        if (!upright || selectedId == null || !box || !panelEl) return;
        const row = box.querySelector(`[data-row="${selectedId}"]`);
        if (!row) return;
        const over = row.getBoundingClientRect().bottom - panelEl.getBoundingClientRect().top;
        if (over > 0) box.scrollTop += over + 8;
    }, [upright, selectedId, box]);

    if (model.map.lines.length === 0) {
        return (
            <Box sx={{ flex: 1, display: "grid", placeItems: "center", p: 3 }}>
                <EmptyState size="sm" title={text.empty} />
            </Box>
        );
    }

    // One or two words each, and only what is on the map; what each means is in its tooltip.
    const tasks = [...model.info.values()];
    const anyOutside = tasks.some((o) => o.outsideWaits.length > 0);
    const legend = [
        { label: text.legendTodo, tip: text.tips.todo, node: <StatusKey look="todo" rtl={rtl} /> },
        {
            label: text.inProgress,
            tip: text.tips.doing,
            node: <StatusKey look="doing" rtl={rtl} />,
        },
        {
            label: text.legendWait,
            tip: text.tips.wait,
            node: <StatusKey look="waiting" rtl={rtl} />,
        },
        ...(tasks.some((o) => o.done)
            ? [
                  {
                      label: doneText,
                      tip: t.tasks.diagram.tips.doneDate,
                      node: <StatusKey look="done" rtl={rtl} />,
                  },
              ]
            : []),
        {
            label: text.legendLate,
            tip: text.tips.late,
            node: <StatusKey look="todo" rtl={rtl} late />,
        },
        ...(model.facts.chain.length > 0
            ? [
                  {
                      label: text.legendCritical,
                      tip: text.tips.critical,
                      node: <ThickFlag rtl={rtl} />,
                  },
              ]
            : []),
        ...(tasks.some((o) => o.scheduled.estimated)
            ? [
                  {
                      label: text.legendWorkedOut,
                      tip: text.tips.estimatedDate,
                      node: <DashedRing />,
                  },
              ]
            : []),
        ...(upright ? [] : [{ label: text.legendSlack, tip: text.tips.slack, node: <Tail /> }]),
        ...(model.map.links.length > 0
            ? [
                  {
                      label: t.tasks.dependencies.blockingLabel,
                      tip: text.tips.link,
                      node: <Arrow rtl={rtl} />,
                  },
              ]
            : []),
        ...(anyOutside && !upright
            ? [
                  {
                      label: model.isMilestone
                          ? text.legendOutsideMilestone
                          : text.legendOutsideTask,
                      tip: text.tips.outside,
                      node: <Diamond />,
                  },
              ]
            : []),
    ];

    const more =
        hidden > 0 || showAll ? (
            <Box sx={{ p: 1.5 }}>
                <AppTooltip
                    maxWidth={300}
                    title={
                        showAll
                            ? fmt(text.tips.showFewer, { count: model.firstCount })
                            : fmt(text.tips.showRest, { count: hidden })
                    }
                    describeChild
                >
                    <Button
                        color="neutral"
                        size="sm"
                        variant="outlined"
                        onClick={() => setShowAll((v) => !v)}
                    >
                        {showAll ? text.showFewer : fmt(text.showRest, { count: hidden })}
                    </Button>
                </AppTooltip>
            </Box>
        ) : null;

    // A task on a line that is not shown yet: show the rest, so the pick is on screen.
    const pickFromPanel = (id: number) => {
        const line = model.map.stopByTaskId.get(id)?.line;
        if (line != null && line >= model.visibleCount) setShowAll(true);
        setSelectedId(id);
        setFocusId(id);
    };
    const clear = () => {
        setFocusId(selectedId);
        setSelectedId(null);
    };

    const panel = selected && (
        <Box
            ref={panelRef}
            sx={{
                flexShrink: 0,
                width: panelW,
                maxWidth: "100%",
                background: g.surface.default,
                ...(upright
                    ? {
                          position: "sticky",
                          bottom: 0,
                          borderTop: `1px solid ${g.border.default}`,
                          boxShadow: g.shadow.md,
                          maxHeight: "55%",
                          overflowY: "auto",
                      }
                    : { borderInlineStart: `1px solid ${g.border.subtle}`, overflowY: "auto" }),
            }}
        >
            <LineMapPanel
                info={model.info}
                isMilestone={model.isMilestone}
                links={links}
                targetSource={model.targetSource}
                task={selected}
                onChange={data.changeTask}
                onClear={clear}
                onOpenTask={data.openPreview}
                onPick={pickFromPanel}
                onAddWait={
                    canLink(selected.taskId) ? () => setWaitFor(selected.taskId) : undefined
                }
            />
        </Box>
    );

    return (
        <Box
            ref={ref}
            sx={{
                flex: 1,
                minWidth: 0,
                minHeight: 0,
                display: "flex",
                flexDirection: upright ? "column" : "row",
                overflow: upright ? "auto" : "hidden",
            }}
        >
            <Box
                sx={{
                    flex: upright ? "none" : 1,
                    minWidth: 0,
                    minHeight: upright ? undefined : 0,
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                <Box component="span" id={hintId} sx={visuallyHidden}>
                    {text.moveHint}
                </Box>
                <Box component="span" role="status" sx={visuallyHidden}>
                    {move?.by === "keys"
                        ? fmt(text.moving, { date: mover.dateText(isoOfDay(move.day)) })
                        : ""}
                </Box>
                {/* Why a save was refused. */}
                {data.error && (
                    <Alert color="danger" sx={{ m: 1 }} variant="soft">
                        {data.error}
                    </Alert>
                )}
                <LineMapSummary model={model} schedule={schedule} />
                <Box
                    ref={scrollRef}
                    sx={{
                        flex: upright ? "none" : 1,
                        minHeight: 0,
                        overflow: upright ? "visible" : "auto",
                    }}
                    data-linemap-scroll
                >
                    {upright ? (
                        <LineMapRows
                            canLink={canLink}
                            canMove={canMove}
                            chain={chain}
                            hintId={hintId}
                            model={shown}
                            mover={mover}
                            moveText={moveText}
                            rtl={rtl}
                            selectedId={selectedId}
                            onAddWait={setWaitFor}
                            onPick={setSelectedId}
                        />
                    ) : (
                        <LineMapSvg
                            canLink={canLink}
                            canMove={canMove}
                            chain={chain}
                            hintId={hintId}
                            links={links}
                            model={shown}
                            mover={mover}
                            moveText={moveText}
                            rtl={rtl}
                            selectedId={selectedId}
                            width={mapWidth}
                            onAddWait={setWaitFor}
                            onPick={setSelectedId}
                        />
                    )}
                    {more}
                </Box>
                <Box
                    data-testid="line-map-key"
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 0.75,
                        columnGap: 2,
                        px: 2,
                        py: 1,
                        color: g.text.secondary,
                        ...type("body-xs"),
                        flexShrink: 0,
                        borderTop: `1px solid ${g.border.subtle}`,
                    }}
                >
                    {legend.map((l) => (
                        <ViewHint
                            key={l.label}
                            hint={l.tip}
                            sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                            underline
                        >
                            <Box aria-hidden="true" component="span" sx={{ display: "flex" }}>
                                {l.node}
                            </Box>
                            {l.label}
                        </ViewHint>
                    ))}
                </Box>
                <LineMapSure model={model} />
            </Box>
            {panel}
            {waitFor != null && model.info.has(waitFor) && (
                <WaitPicker
                    links={links}
                    model={model}
                    taskId={waitFor}
                    onClose={() => setWaitFor(null)}
                />
            )}
        </Box>
    );
};

const dayNumber = (iso: string): number => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

const visuallyHidden = {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

/** Mirrors a drawing whose direction is the way time runs. */
const mirror = (rtl: boolean) => (rtl ? { transform: "scaleX(-1)" } : undefined);

const ThickFlag = ({ rtl }: { rtl: boolean }) => (
    <svg height="16" style={mirror(rtl)} viewBox="0 0 36 16" width="36">
        <line
            stroke={g.text.tertiary}
            strokeLinecap="round"
            strokeWidth="8"
            x1="5"
            x2="16"
            y1="8"
            y2="8"
        />
        <FinishFlag x={25} y={5} />
    </svg>
);

const Tail = () => (
    <svg height="8" viewBox="0 0 24 8" width="24">
        <line
            opacity="0.3"
            stroke={g.text.tertiary}
            strokeLinecap="round"
            strokeWidth="5"
            x1="3"
            x2="21"
            y1="4"
            y2="4"
        />
    </svg>
);

const DashedRing = () => (
    <svg height="16" viewBox="0 0 16 16" width="16">
        <StatusDot cx={8} cy={8} look="todo" r={6.5} dashed />
    </svg>
);

const Arrow = ({ rtl }: { rtl: boolean }) => (
    <svg height="10" style={mirror(rtl)} viewBox="0 0 20 10" width="20">
        <path d="M0,5 H13" fill="none" stroke={g.text.secondary} strokeWidth="1.5" />
        <path d="M19,5 L12,1.5 L12,8.5 Z" fill={g.text.secondary} />
    </svg>
);

const Diamond = () => (
    <svg height="12" viewBox="0 0 12 12" width="12">
        <path
            d="M6,1 L11,6 L6,11 L1,6 Z"
            fill="none"
            stroke={g.text.secondary}
            strokeWidth="1.5"
        />
    </svg>
);

export default LineMapView;
