import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { EmptyState } from "../../../../../components/ui/feedback/EmptyState";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { localeDirection } from "../../../../../i18n/types";
import { g, type } from "../../../../../theme/tokens";
import type { TaskGraphViewProps } from "../taskGraphViews";
import { ViewHint } from "../ViewHint";
import { useLineMapModel } from "./lineMapModel";
import { LineMapPanel } from "./LineMapPanel";
import { LineMapRows } from "./LineMapRows";
import { LineMapSummary, LineMapSure } from "./LineMapSummary";
import { LineMapSvg } from "./LineMapSvg";

/** Under this width the map turns upright (a phone, or a narrow dialog). */
const UPRIGHT_BELOW = 640;
const PANEL_W = 280;

/** The width inside an element (without its scrollbar), followed as it changes. A callback ref,
 *  so a box that is replaced (the empty state and back) is followed too. */
const useWidth = () => {
    const [el, ref] = useState<HTMLDivElement | null>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        if (!el) return;
        setWidth(el.clientWidth);
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, [el]);
    return { el, ref, width };
};

/**
 * The Line map (MIP-3116, plan MIP-2961): each line is a chain of tasks that wait on each other,
 * each stop a task on the day it should finish. The red chain sets the end date. Picking a stop fades
 * everything outside its chain and fills the side panel.
 */
const LineMapView = ({ data, schedule }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const rtl = localeDirection(locale) === "rtl";
    const [showAll, setShowAll] = useState(false);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const model = useLineMapModel(schedule, data.graph, showAll);
    const { el: box, ref, width } = useWidth();
    const { ref: scrollRef, width: mapWidth } = useWidth();
    const upright = width > 0 && width < UPRIGHT_BELOW;
    const hidden = model.map.lines.length - model.firstCount;
    const selected = selectedId != null ? (model.info.get(selectedId) ?? null) : null;
    const chain = selected ? model.chainOf(selected.taskId) : null;
    const panelW = upright ? width : PANEL_W;

    // A pick that left the schedule (closed, deleted) clears itself.
    useEffect(() => {
        if (selectedId != null && !model.info.has(selectedId)) setSelectedId(null);
    }, [selectedId, model.info]);

    // The control that had focus (a panel link, Clear) is gone after these: move focus to the
    // task's stop or row, so a keyboard user keeps their place.
    const [focusId, setFocusId] = useState<number | null>(null);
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

    const anyOutside = [...model.info.values()].some((o) => o.outsideWaits.length > 0);
    // Short names; what each means is in its tooltip.
    const legend = [
        { label: text.legendCritical, tip: text.tips.critical, node: <Swatch /> },
        ...(upright
            ? []
            : [
                  {
                      label: text.legendWork,
                      tip: text.tips.work,
                      node: <Swatch color={g.text.tertiary} />,
                  },
                  {
                      label: text.legendWait,
                      tip: text.tips.wait,
                      node: <Swatch color={g.text.tertiary} dashed />,
                  },
                  {
                      label: text.legendSlack,
                      tip: text.tips.slack,
                      node: <Swatch color={g.text.tertiary} faint />,
                  },
              ]),
        { label: text.legendWorkedOut, tip: text.tips.estimatedDate, node: <Ring dashed /> },
        { label: text.legendLate, tip: text.tips.late, node: <Ring late /> },
        ...(model.map.links.length > 0
            ? [{ label: text.legendLink, tip: text.tips.link, node: <Arrow /> }]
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
                targetSource={model.targetSource}
                task={selected}
                onChange={data.changeTask}
                onClear={clear}
                onOpenTask={data.openPreview}
                onPick={pickFromPanel}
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
                <LineMapSummary model={model} schedule={schedule} />
                <Box
                    ref={scrollRef}
                    sx={{
                        flex: upright ? "none" : 1,
                        minHeight: 0,
                        overflow: upright ? "visible" : "auto",
                    }}
                >
                    {upright ? (
                        <LineMapRows
                            chain={chain}
                            model={model}
                            rtl={rtl}
                            selectedId={selectedId}
                            onPick={setSelectedId}
                        />
                    ) : (
                        <LineMapSvg
                            chain={chain}
                            model={model}
                            rtl={rtl}
                            selectedId={selectedId}
                            width={mapWidth}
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
                            sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
                            underline
                        >
                            {l.node && <span aria-hidden="true">{l.node}</span>}
                            {l.label}
                        </ViewHint>
                    ))}
                </Box>
                <LineMapSure model={model} />
            </Box>
            {panel}
        </Box>
    );
};

const Swatch = ({
    dashed,
    faint,
    color = g.danger.solid,
}: {
    dashed?: boolean;
    faint?: boolean;
    color?: string;
}) => (
    <Box
        component="span"
        sx={{
            display: "inline-block",
            width: 22,
            height: 0,
            borderTop: `${dashed ? 3 : 5}px ${dashed ? "dotted" : "solid"} ${color}`,
            borderRadius: dashed ? 0 : 3,
            opacity: faint ? 0.3 : 1,
        }}
    />
);

const Arrow = () => (
    <svg height="10" viewBox="0 0 20 10" width="20">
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

const Ring = ({ dashed, late }: { dashed?: boolean; late?: boolean }) => (
    <Box
        component="span"
        sx={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 14,
            height: 14,
            borderRadius: "50%",
            border: `2px ${dashed ? "dashed" : "solid"} ${late ? g.danger.solid : g.text.tertiary}`,
            color: g.danger.text,
            fontSize: 9,
            fontWeight: 600,
        }}
    >
        {late ? "!" : null}
    </Box>
);

export default LineMapView;
