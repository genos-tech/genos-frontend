import { useEffect, useId, useMemo, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Alert, Box, IconButton } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { localeDirection } from "../../../../i18n/types";
import { g, textScale, type } from "../../../../theme/tokens";
import { todayCalendarIso } from "../../../../utils/calendarDate";
import { useArchiveState } from "../../../archive/archiveState";
import { useProjectReadOnly } from "../../../archive/useProjectReadOnly";
import { useDiagramZIndex } from "../diagramZIndex";
import { isoOfDay, startDayOfRow } from "../utils/lineMapGeometry";
import { closedMilestones, projectStandings, VERDICT_ORDER } from "../utils/milestoneVerdict";
import { projectLineMap } from "../utils/projectLineMap";
import { DateEditorFor } from "./lineMap/DateEditorFor";
import { useDotMove } from "./lineMap/useDotMove";
import { useStopCard } from "./lineMap/useStopCard";
import { useWidth } from "./lineMap/useWidth";
import { ProjectDoneList } from "./ProjectDoneList";
import { ProjectLineMapList } from "./projectLineMap/ProjectLineMapList";
import { ProjectLineMapRows } from "./projectLineMap/ProjectLineMapRows";
import { ProjectLineMapSvg } from "./projectLineMap/ProjectLineMapSvg";
import { useProjectMapText, type ProjectMapShared } from "./projectLineMap/projectMapText";
import { VerdictDot } from "./projectLineMap/VerdictDot";
import type { TaskGraphViewProps } from "./taskGraphViews";

const dayOfIso = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** Under this width the map turns upright (a phone, or a narrow dialog). */
const UPRIGHT_BELOW = 640;

/**
 * The Line map one level up (MIP-3138, drawings in MIP-3135): the open milestones that wait on
 * each other, each on its due date, and under the map a plain list of the ones with no link, so
 * a project with few links is not shown as an almost empty map. Pressing a milestone goes down
 * to its own task graph. It reads what the milestone graph already loaded.
 */
const ProjectLineMapView = ({
    data,
    sprintEndByTaskId,
    onOpenMilestone,
    hideClosed,
}: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.projectLineMap;
    const runway = t.tasks.diagram.projectRunway;
    const { graph, error, setError } = data;
    const today = todayCalendarIso();
    const { ref, width } = useWidth();
    const upright = width > 0 && width < UPRIGHT_BELOW * textScale();
    const rtl = localeDirection(locale) === "rtl";

    const model = useMemo(() => {
        if (!graph) return null;
        const { rows } = projectStandings(graph, today, sprintEndByTaskId ?? new Map());
        const projectIds = new Map(graph.tasks.map((r) => [Number(r.id), String(r.projectId)]));
        return {
            rows,
            ...projectLineMap(rows),
            rowById: new Map(rows.map((r) => [r.taskId, r])),
            projectIds,
        };
    }, [graph, today, sprintEndByTaskId]);
    const words = useProjectMapText();

    // The one hover card of the view: of a stop on the map or of a title in the lists.
    const card = useStopCard();

    // Moving a milestone's dot changes its due date (MIP-3178), as a task's dot does. Not for
    // an archived project, and a closed milestone is not on the map.
    const readOnly = useProjectReadOnly();
    const archived = useArchiveState().archivedProjects;
    const canMove = (id: number) =>
        !readOnly &&
        model?.map.axis === "epochDay" &&
        model.map.stopByTaskId.has(id) &&
        !archived.some((p) => String(p.projectId) === model.projectIds.get(id));
    // A saved key move can draw the dots in another order: the moved one gets the focus back.
    const [focusId, setFocusId] = useState<number | null>(null);
    const mover = useDotMove({
        dayOf: (id) => model?.map.stopByTaskId.get(id)?.day ?? null,
        // A dot on its sprint's end has no date of its own yet: Undo takes the new one away.
        savedOf: (id) => {
            const row = model?.rowById.get(id);
            return row?.dueFrom === "due" ? row.due : null;
        },
        boundsOf: (id) => {
            const start = model?.rowById.get(id)?.savedStart;
            return { min: start ? dayOfIso(start) : null };
        },
        canMove,
        onChange: (id, patch) => {
            data.setError?.(null);
            return data.changeTask(id, patch);
        },
        minDay: Math.round(Date.parse(`${today}T00:00:00Z`) / 86_400_000) - 1,
        onKeysSaved: (id) => {
            const at = document.activeElement;
            if (at === document.body || at?.getAttribute("data-stop") === String(id))
                setFocusId(id);
        },
    });
    // A milestone's start handle (MIP-3227). Moving it moves no task.
    const [focusStartId, setFocusStartId] = useState<number | null>(null);
    const startMover = useDotMove({
        field: "startDate",
        dayOf: (id) => {
            const row = model?.rowById.get(id);
            return row ? startDayOfRow(row) : null;
        },
        savedOf: (id) => model?.rowById.get(id)?.savedStart ?? null,
        boundsOf: (id) => {
            const due = model?.rowById.get(id)?.due;
            return { max: due ? dayOfIso(due) : null };
        },
        canMove,
        onChange: (id, patch) => {
            data.setError?.(null);
            return data.changeTask(id, patch);
        },
        minDay: dayOfIso(today) - 1,
        onKeysSaved: (id) => {
            const at = document.activeElement;
            if (at === document.body || at?.getAttribute("data-start-handle") === String(id))
                setFocusStartId(id);
        },
    });
    useEffect(() => {
        if (focusStartId == null) return;
        document
            .querySelector<SVGGElement>(
                `[data-project-map-scroll] [data-start-handle="${focusStartId}"]`
            )
            ?.focus({ preventScroll: true });
        setFocusStartId(null);
    }, [focusStartId]);
    const [dateFor, setDateFor] = useState<number | null>(null);
    const zIndex = useDiagramZIndex();
    useEffect(() => {
        if (focusId == null) return;
        document
            .querySelector<SVGGElement>(`[data-project-map-scroll] [data-stop="${focusId}"]`)
            ?.focus({ preventScroll: true });
        setFocusId(null);
    }, [focusId]);
    const hintId = useId();
    const { cancel } = mover;
    useEffect(() => cancel, [upright, cancel]);
    const cancelStart = startMover.cancel;
    useEffect(() => cancelStart, [upright, cancelStart]);
    const movingStartId = startMover.move?.taskId ?? null;
    useEffect(() => {
        if (movingStartId != null && model && !model.map.stopByTaskId.has(movingStartId))
            cancelStart();
    }, [movingStartId, model, cancelStart]);
    // Closed or unlinked under the pointer: there is nothing left to move.
    const movingId = mover.move?.taskId ?? null;
    useEffect(() => {
        if (movingId != null && model && !model.map.stopByTaskId.has(movingId)) cancel();
    }, [movingId, model, cancel]);

    const done = useMemo(
        () => (graph && !hideClosed ? closedMilestones(graph) : []),
        [graph, hideClosed]
    );

    if (!model) return null;
    const { rows, onMap, noDate, unlinked, linked, early, rowById, projectIds } = model;

    const shared: ProjectMapShared = {
        card,
        words,
        open: (taskId) => {
            card.hide();
            onOpenMilestone?.(taskId);
        },
        cardOf: (row) => ({
            taskId: row.taskId,
            displayId: row.displayId ?? `#${row.taskId}`,
            title: row.title ?? "",
            projectId: projectIds.get(row.taskId) ?? "",
        }),
    };

    const anySprint = onMap.some((r) => r.dueFrom === "sprint");
    const verdicts = VERDICT_ORDER.filter((v) => onMap.some((r) => r.verdict === v));

    const legend = onMap.length > 0 && (
        <Box
            data-testid="project-line-map-key"
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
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
            <InfoTip sx={KEY} title={text.tips.link}>
                <Arrow color={g.text.tertiary} />
                {text.legendLink}
            </InfoTip>
            {early.length > 0 && (
                <InfoTip sx={KEY} title={text.tips.early}>
                    <Arrow color={g.danger.solid} />
                    {text.legendEarly}
                </InfoTip>
            )}
            {!upright && (
                <InfoTip sx={KEY} title={t.tasks.diagram.lineMap.tips.start}>
                    <svg aria-hidden="true" height="12" viewBox="0 0 24 12" width="24">
                        <circle cx={6} cy={6} fill={g.text.primary} r={4} />
                        <circle
                            cx={18}
                            cy={6}
                            fill={g.surface.default}
                            r={3.5}
                            stroke={g.text.secondary}
                            strokeWidth={1.5}
                        />
                    </svg>
                    {t.tasks.diagram.lineMap.legendStart}
                </InfoTip>
            )}
            {!upright && (
                <InfoTip sx={KEY} title={text.tips.today}>
                    <Box
                        aria-hidden="true"
                        component="span"
                        sx={{ height: 14, borderInlineStart: `2px dashed ${g.accent.solid}` }}
                    />
                    {t.tasks.diagram.lineMap.today}
                </InfoTip>
            )}
            {anySprint && (
                <InfoTip sx={KEY} title={runway.tips.sprintEnds}>
                    <DashedRing />
                    {text.legendSprint}
                </InfoTip>
            )}
            {verdicts.map((v) => (
                <InfoTip key={v} sx={KEY} title={runway.tips[v]}>
                    <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16">
                        <VerdictDot cx={8} cy={8} r={6.5} verdict={v} />
                    </svg>
                    {runway.verdicts[v]}
                </InfoTip>
            ))}
        </Box>
    );

    return (
        <Box
            ref={ref}
            data-testid="project-line-map"
            sx={{
                flex: 1,
                minWidth: 0,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                overflow: upright ? "auto" : "hidden",
            }}
        >
            {error && (
                <Alert
                    color="danger"
                    role="alert"
                    size="sm"
                    sx={{ m: 1, flexShrink: 0 }}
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
            <Box component="span" id={hintId} sx={visuallyHidden}>
                {t.tasks.diagram.lineMap.moveHint}
            </Box>
            <Box component="span" role="status" sx={visuallyHidden}>
                {mover.move?.by === "keys"
                    ? fmt(t.tasks.diagram.lineMap.moving, {
                          date: mover.dateText(isoOfDay(mover.move.day)),
                      })
                    : startMover.move?.by === "keys"
                      ? fmt(t.tasks.diagram.lineMap.movingStart, {
                            date: startMover.dateText(isoOfDay(startMover.move.day)),
                        })
                      : ""}
            </Box>
            <Box component="span" id={`${hintId}-start`} sx={visuallyHidden}>
                {t.tasks.diagram.lineMap.startHint}
            </Box>
            {rows.length === 0 && done.length === 0 ? (
                <EmptyState body={runway.emptyHint} size="sm" title={runway.noMilestones} />
            ) : (
                <>
                    <Box
                        sx={{
                            flex: upright ? "none" : 1,
                            minHeight: 0,
                            overflowY: upright ? "visible" : "auto",
                        }}
                    >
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
                                    data-testid="project-line-map-headline"
                                    sx={{ ...type("title-sm"), color: g.text.primary, m: 0 }}
                                >
                                    <InfoTip placement="bottom" title={text.tips.head}>
                                        {linked === 0
                                            ? text.headlineNone
                                            : fmt(text.headline, { linked, total: rows.length })}
                                    </InfoTip>
                                </Box>
                                <Box sx={{ ...type("body-xs"), color: g.text.secondary, mt: 0.5 }}>
                                    {linked === 0 ? text.explainNone : text.explain}
                                </Box>
                                {early.map((link) => {
                                    const to = rowById.get(link.to)!;
                                    const from = rowById.get(link.from)!;
                                    return (
                                        <Box
                                            key={`${link.from}-${link.to}`}
                                            data-testid="project-line-map-early"
                                            sx={{
                                                ...type("body-xs"),
                                                color: g.danger.text,
                                                mt: 0.5,
                                            }}
                                        >
                                            <InfoTip placement="bottom" title={text.tips.early}>
                                                {fmt(text.early, {
                                                    waiter: words.name(to),
                                                    date: words.date(to.due!),
                                                    blocker: words.name(from),
                                                    blockerDate: words.date(from.due!),
                                                })}
                                            </InfoTip>
                                        </Box>
                                    );
                                })}
                                {graph?.dependenciesIncomplete && (
                                    <Box
                                        sx={{ ...type("body-xs"), color: g.warning.text, mt: 0.5 }}
                                    >
                                        {t.tasks.diagram.errors.dependenciesPartial}
                                    </Box>
                                )}
                            </Box>
                        )}
                        {onMap.length > 0 &&
                            (upright ? (
                                <ProjectLineMapRows
                                    canMove={canMove}
                                    model={model}
                                    rtl={rtl}
                                    shared={shared}
                                    onDates={setDateFor}
                                />
                            ) : (
                                <ProjectLineMapSvg
                                    canMove={canMove}
                                    hintId={hintId}
                                    model={model}
                                    mover={mover}
                                    rtl={rtl}
                                    shared={shared}
                                    startMover={startMover}
                                    todayIso={today}
                                    width={width}
                                />
                            ))}
                        {noDate.length > 0 && (
                            <ProjectLineMapList
                                rows={noDate}
                                shared={shared}
                                testId="project-line-map-no-date"
                                tip={text.tips.noDate}
                                title={text.noDateTitle}
                            />
                        )}
                        {unlinked.length > 0 && (
                            <ProjectLineMapList
                                rows={unlinked}
                                shared={shared}
                                testId="project-line-map-unlinked"
                                tip={text.tips.unlinked}
                                title={text.unlinkedTitle}
                            />
                        )}
                        <ProjectDoneList rows={done} onOpen={shared.open} />
                        <Box
                            sx={{
                                px: 2,
                                py: 1.25,
                                borderTop: `1px solid ${g.border.subtle}`,
                                ...type("body-xs"),
                                color: g.text.secondary,
                            }}
                        >
                            {hideClosed ? text.footer : text.footerAll}
                        </Box>
                    </Box>
                    {legend}
                </>
            )}
            {dateFor != null && (
                <DateEditorFor
                    row={graph?.tasks.find((r) => Number(r.id) === dateFor)}
                    taskId={dateFor}
                    zIndex={zIndex + 1}
                    save={(id, patch) => {
                        data.setError?.(null);
                        return data.changeTask(id, patch);
                    }}
                    onClose={() => setDateFor(null)}
                />
            )}
        </Box>
    );
};

const visuallyHidden = {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

const KEY = { display: "inline-flex", alignItems: "center", gap: 0.75 } as const;

const Arrow = ({ color }: { color: string }) => (
    <svg aria-hidden="true" height="10" viewBox="0 0 24 10" width="24">
        <path d="M1,5 H16" fill="none" stroke={color} strokeLinecap="round" strokeWidth="3" />
        <path d="M23,5 L15,1 L15,9 Z" fill={color} />
    </svg>
);

const DashedRing = () => (
    <Box
        aria-hidden="true"
        component="span"
        sx={{
            width: 12,
            height: 12,
            flexShrink: 0,
            borderRadius: "50%",
            border: `2px dashed ${g.text.secondary}`,
            boxSizing: "border-box",
        }}
    />
);

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default ProjectLineMapView;
