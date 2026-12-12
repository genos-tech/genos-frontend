import { forwardRef, useCallback, useMemo, useRef, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Alert, Box, Button, IconButton, Typography } from "@mui/joy";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";

import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g, type } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { AssigneeAvatar } from "../../components/card";
import { NodeDateEditor } from "../components/nodeParts";
import { useDiagramZIndex } from "../diagramZIndex";
import {
    buildRunwayRows,
    runwayItems,
    type RunwayGroup,
    type RunwayItem,
    type RunwayRow,
} from "./runwayRows";
import type { TaskGraphViewProps } from "./taskGraphViews";

type Tone = "danger" | "warning" | "ok";
const toneOf = (spare: number | null): Tone | null =>
    spare == null ? null : spare <= 0 ? "danger" : spare === 1 ? "warning" : "ok";
const toneColor = (tone: Tone | null) =>
    tone === "danger"
        ? g.danger.text
        : tone === "warning"
          ? g.warning.text
          : tone === "ok"
            ? g.accent.text
            : g.text.secondary;
const toneFill = (tone: Tone | null) =>
    tone === "danger" ? g.danger.solid : tone === "warning" ? g.warning.solid : g.accent.solid;

/** The scroller's list element: a real list, so a screen reader counts the rows. */
const RunwayList = forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<"div">>(
    (props, ref) => <div {...props} ref={ref} role="list" />
);
RunwayList.displayName = "RunwayList";

/**
 * Runway (MIP-3114, plan MIP-2961): the open tasks of the graph, ranked by how far each can
 * slip. Three groups (Start now, Waiting, Done), least spare days first inside a group. Picking
 * a row marks what it waits on and what it holds up and fills the side panel (under the list on a
 * phone). Start sets the task to WIP; a worked-out "~" date opens the date picker the graph's
 * cards use, and only what the person picks is saved.
 */
const RunwayView = ({ data, schedule, hideClosed }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.runway;
    const zIndex = useDiagramZIndex();
    const { graph, changeTask, openPreview, error, setError } = data;

    const rows = useMemo(
        () => (graph ? buildRunwayRows(graph, schedule, hideClosed) : []),
        [graph, schedule, hideClosed]
    );
    const items = useMemo(() => runwayItems(rows), [rows]);
    const rowById = useMemo(() => new Map(rows.map((r) => [r.taskId, r])), [rows]);
    const rowIds = useMemo(() => rows.map((r) => r.taskId), [rows]);

    const [pickedId, setPickedId] = useState<number | null>(null);
    const [focusId, setFocusId] = useState<number | null>(null);
    const [dateFor, setDateFor] = useState<number | null>(null);
    const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
    const virtuoso = useRef<VirtuosoHandle>(null);

    // A row that is gone (closed, deleted) cannot stay picked or focused.
    const picked = pickedId != null ? (rowById.get(pickedId) ?? null) : null;
    const focused = focusId != null && rowById.has(focusId) ? focusId : (rowIds[0] ?? null);

    const waitsOn = useMemo(() => new Set(picked?.waitsOn ?? []), [picked]);
    const unlocks = useMemo(() => new Set(picked?.unlocks ?? []), [picked]);

    const dateText = useCallback(
        (iso: string | null) => (iso == null ? null : (formatMonthDay(iso, locale) ?? iso)),
        [locale]
    );

    // Put the keyboard focus on a row once it is drawn: a virtual list may not have it yet.
    const focusRow = useCallback((id: number, tries = 12) => {
        const el = document.querySelector<HTMLElement>(`[data-runway-row="${id}"]`);
        if (el) {
            el.focus({ preventScroll: true });
            // The virtual list may stop a few pixels short of the whole row.
            el.scrollIntoView?.({ block: "nearest" });
        } else if (tries > 0) requestAnimationFrame(() => focusRow(id, tries - 1));
    }, []);

    const moveFocus = (id: number) => {
        setFocusId(id);
        const index = items.findIndex((it) => it.kind === "row" && it.row.taskId === id);
        // Focus at once, so a held arrow key never stalls; again once the list has scrolled,
        // so the whole row is in view.
        if (index >= 0)
            virtuoso.current?.scrollIntoView({
                index,
                behavior: "auto",
                done: () => focusRow(id),
            });
        focusRow(id);
    };

    const onRowKey = (e: React.KeyboardEvent<HTMLElement>, row: RunwayRow) => {
        if (e.target !== e.currentTarget) return;
        const at = rowIds.indexOf(row.taskId);
        const to = (i: number) => {
            e.preventDefault();
            const id = rowIds[Math.max(0, Math.min(rowIds.length - 1, i))];
            if (id != null) moveFocus(id);
        };
        if (e.key === "ArrowDown") to(at + 1);
        else if (e.key === "ArrowUp") to(at - 1);
        else if (e.key === "Home") to(0);
        else if (e.key === "End") to(rowIds.length - 1);
        else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setPickedId((cur) => (cur === row.taskId ? null : row.taskId));
            setFocusId(row.taskId);
        }
    };

    // A change reorders the rows: the focus goes back to the row it was in.
    const run = async (row: RunwayRow, save: () => Promise<boolean>) => {
        const hadFocus = document.activeElement?.closest(`[data-runway-row="${row.taskId}"]`);
        setBusy((s) => new Set(s).add(row.taskId));
        setError(null);
        const ok = await save();
        setBusy((s) => {
            const next = new Set(s);
            next.delete(row.taskId);
            return next;
        });
        if (hadFocus || document.activeElement === document.body) {
            setFocusId(row.taskId);
            focusRow(row.taskId);
        }
        return ok;
    };

    const start = (row: RunwayRow) => run(row, () => changeTask(row.taskId, { status: "WIP" }));

    const pick = (id: number) => {
        setPickedId(id);
        setFocusId(id);
    };

    // ---- the pieces of a row ----

    const names = (ids: readonly number[]) =>
        ids.map((id) => rowById.get(id)?.displayId ?? String(id)).join(", ");

    const spareLabel = (row: RunwayRow): string | null =>
        row.spareDays == null
            ? null
            : row.spareDays < 0
              ? fmt(text.over, { count: -row.spareDays })
              : fmt(text.spare, { count: row.spareDays });

    const dateCell = (row: RunwayRow) => {
        const d = dateText(row.end);
        if (d == null) return <Box component="span" />;
        if (row.estimated && row.group !== "done") {
            return (
                <Button
                    aria-label={fmt(text.workedOutAria, { date: d })}
                    disabled={busy.has(row.taskId)}
                    size="sm"
                    title={text.workedOut}
                    variant="plain"
                    sx={{
                        minHeight: 32,
                        px: 0.5,
                        fontWeight: 400,
                        color: g.text.secondary,
                        textDecoration: "underline dashed",
                        textUnderlineOffset: 3,
                        whiteSpace: "nowrap",
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        setDateFor(row.taskId);
                    }}
                >
                    ~{d}
                </Button>
            );
        }
        return (
            <Box
                component="span"
                sx={{ whiteSpace: "nowrap", color: row.late ? g.danger.text : g.text.secondary }}
            >
                {d}
                {row.late ? ` · ${text.late}` : ""}
            </Box>
        );
    };

    const spareBar = (row: RunwayRow) => {
        const label = spareLabel(row);
        if (label == null || row.group === "done") return <Box component="span" />;
        const tone = toneOf(row.spareDays);
        const share = Math.min(Math.abs(row.spareDays ?? 0), 10) / 10;
        return (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <Box
                    aria-hidden="true"
                    sx={{
                        flex: 1,
                        minWidth: 40,
                        height: 8,
                        borderRadius: g.radius.full,
                        background: g.border.subtle,
                        overflow: "hidden",
                    }}
                >
                    <Box
                        sx={{
                            height: "100%",
                            width: `${Math.max(share * 100, 6)}%`,
                            borderRadius: g.radius.full,
                            background: toneFill(tone),
                            // Dashed look for a worked-out date, as in the drawing.
                            ...(row.estimated
                                ? {
                                      background: `repeating-linear-gradient(135deg, ${toneFill(tone)} 0 4px, transparent 4px 7px)`,
                                  }
                                : {}),
                        }}
                    />
                </Box>
                <Box
                    component="span"
                    sx={{
                        ...type("body-xs"),
                        color: toneColor(tone),
                        fontWeight: tone === "danger" ? 600 : 500,
                        whiteSpace: "nowrap",
                    }}
                >
                    {label}
                </Box>
            </Box>
        );
    };

    const startCell = (row: RunwayRow) => {
        if (row.group === "done") return <Box component="span" />;
        if (row.inProgress)
            return (
                <Box
                    component="span"
                    sx={{ ...type("body-xs"), color: g.success.text, whiteSpace: "nowrap" }}
                >
                    {text.inProgress}
                </Box>
            );
        if (row.group !== "now") return <Box component="span" />;
        return (
            <Button
                aria-label={fmt(text.startLabel, { task: row.displayId ?? row.title ?? "" })}
                color="neutral"
                disabled={busy.has(row.taskId)}
                loading={busy.has(row.taskId)}
                size="sm"
                sx={{ minHeight: 32 }}
                variant="outlined"
                onClick={(e) => {
                    e.stopPropagation();
                    void start(row);
                }}
            >
                {text.start}
            </Button>
        );
    };

    const renderRow = (row: RunwayRow) => {
        const isPicked = row.taskId === pickedId;
        const blocksPicked = waitsOn.has(row.taskId);
        const heldUp = unlocks.has(row.taskId);
        const edge = isPicked
            ? g.accent.solid
            : blocksPicked
              ? g.warning.solid
              : heldUp
                ? g.accent.border
                : "transparent";
        const meta: string[] = [];
        if (row.waitsOn.length > 0) meta.push(fmt(text.waitsOn, { tasks: names(row.waitsOn) }));
        if (row.outsideBlockers > 0)
            meta.push(fmt(text.waitsOutside, { count: row.outsideBlockers }));
        if (row.unlocks.length > 0) meta.push(fmt(text.unlocks, { tasks: names(row.unlocks) }));
        const mark = blocksPicked ? text.markBlocks : heldUp ? text.markHeldUp : null;
        return (
            <Box
                aria-current={isPicked ? "true" : undefined}
                data-runway-row={row.taskId}
                role="listitem"
                tabIndex={row.taskId === focused ? 0 : -1}
                sx={{
                    display: "grid",
                    gridTemplateColumns: {
                        xs: "minmax(0,1fr) auto",
                        md: "minmax(0,1fr) 28px 96px minmax(150px,34%) 84px",
                    },
                    gridTemplateAreas: {
                        xs: `"main act" "bar bar" "date date"`,
                        md: `"main av date bar act"`,
                    },
                    alignItems: "center",
                    columnGap: 1.5,
                    rowGap: 0.5,
                    px: 2,
                    py: 1,
                    minHeight: 56,
                    borderTop: `1px solid ${g.border.subtle}`,
                    borderInlineStart: `3px solid ${edge}`,
                    background: isPicked ? g.accent.subtle : "transparent",
                    cursor: "pointer",
                    "&:hover": { background: isPicked ? g.accent.subtle : g.hover },
                    "&:focus-visible": {
                        outline: `2px solid ${g.focus}`,
                        outlineOffset: -2,
                    },
                }}
                onClick={() => pick(row.taskId)}
                onKeyDown={(e) => onRowKey(e, row)}
                onFocus={(e) => {
                    if (e.target === e.currentTarget) setFocusId(row.taskId);
                }}
            >
                <Box sx={{ gridArea: "main", minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0 }}>
                        <Box
                            component="span"
                            sx={{ ...type("body-xs"), color: g.text.tertiary, flexShrink: 0 }}
                        >
                            {row.displayId}
                        </Box>
                        <Box
                            component="button"
                            title={text.openTask}
                            type="button"
                            sx={{
                                all: "unset",
                                cursor: "pointer",
                                ...type("body-sm"),
                                fontWeight: 500,
                                color: g.text.primary,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                minWidth: 0,
                                "&:hover": { textDecoration: "underline" },
                                "&:focus-visible": { outline: `2px solid ${g.focus}` },
                            }}
                            onClick={(e) => {
                                e.stopPropagation();
                                openPreview(row.taskId);
                            }}
                        >
                            {row.title || t.tasks.diagram.untitled}
                        </Box>
                    </Box>
                    {(meta.length > 0 || mark) && (
                        <Box
                            sx={{
                                ...type("body-xs"),
                                color: g.text.secondary,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            }}
                        >
                            {mark && (
                                <Box
                                    component="span"
                                    sx={{
                                        color: blocksPicked ? g.warning.text : g.accent.text,
                                        fontWeight: 600,
                                    }}
                                >
                                    {mark}
                                    {meta.length > 0 ? " · " : ""}
                                </Box>
                            )}
                            {meta.join(" · ")}
                        </Box>
                    )}
                </Box>
                <Box sx={{ gridArea: "av", display: { xs: "none", md: "flex" } }}>
                    <AssigneeAvatar name={row.assigneeName} size="xs" userId={row.assigneeId} />
                </Box>
                <Box sx={{ gridArea: "date", ...type("body-xs"), color: g.text.secondary }}>
                    {dateCell(row)}
                </Box>
                <Box sx={{ gridArea: "bar", minWidth: 0 }}>{spareBar(row)}</Box>
                <Box sx={{ gridArea: "act", justifySelf: "end" }}>{startCell(row)}</Box>
            </Box>
        );
    };

    const groupName = (group: RunwayGroup) =>
        group === "now" ? text.groupNow : group === "waiting" ? text.groupWaiting : text.groupDone;

    const renderItem = (_index: number, item: RunwayItem) =>
        item.kind === "header" ? (
            <Box role="listitem" sx={{ px: 2, pt: 2, pb: 0.75 }}>
                <Typography
                    component="h3"
                    level="body-xs"
                    sx={{ color: g.text.secondary, fontWeight: 600 }}
                >
                    {groupName(item.group)}
                    <Box component="span" sx={{ fontWeight: 400, marginInlineStart: 0.75 }}>
                        {item.count}
                    </Box>
                </Typography>
            </Box>
        ) : (
            renderRow(item.row)
        );

    // ---- the side panel ----

    const sideList = (ids: readonly number[]) =>
        ids.length === 0 ? (
            <Box component="span" sx={{ color: g.text.tertiary }}>
                {text.nothing}
            </Box>
        ) : (
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
                {ids.map((id) => {
                    const r = rowById.get(id);
                    return (
                        <li key={id}>
                            <Box
                                component="button"
                                type="button"
                                sx={{
                                    all: "unset",
                                    cursor: "pointer",
                                    display: "block",
                                    maxWidth: "100%",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    color: g.accent.text,
                                    "&:hover": { textDecoration: "underline" },
                                    "&:focus-visible": { outline: `2px solid ${g.focus}` },
                                }}
                                onClick={() => pick(id)}
                            >
                                {r?.displayId ?? id} {r?.title ?? ""}
                            </Box>
                        </li>
                    );
                })}
            </Box>
        );

    const dtSx = { color: g.text.secondary };
    const side = picked ? (
        <Box data-testid="runway-side" sx={{ p: 2, color: g.text.primary, ...type("body-sm") }}>
            <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                {picked.displayId}
            </Typography>
            <Typography level="title-sm" sx={{ mb: 1.5, wordBreak: "break-word" }}>
                {picked.title || t.tasks.diagram.untitled}
            </Typography>
            <Box
                component="dl"
                sx={{
                    display: "grid",
                    gridTemplateColumns: "88px minmax(0,1fr)",
                    gap: 1,
                    m: 0,
                    mb: 1.5,
                    "& dd": { m: 0, minWidth: 0 },
                }}
            >
                <Box component="dt" sx={dtSx}>
                    {text.person}
                </Box>
                <dd>
                    {picked.assigneeId ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <AssigneeAvatar
                                name={picked.assigneeName}
                                size="xs"
                                userId={picked.assigneeId}
                            />
                            {picked.assigneeName}
                        </Box>
                    ) : (
                        text.unassigned
                    )}
                </dd>
                <Box component="dt" sx={dtSx}>
                    {text.finish}
                </Box>
                <dd>
                    {picked.end == null ? (
                        text.nothing
                    ) : (
                        <>
                            {picked.estimated && picked.group !== "done" ? "~" : ""}
                            {dateText(picked.end)}
                            {picked.late ? ` · ${text.late}` : ""}
                        </>
                    )}
                </dd>
                {picked.group !== "done" && (
                    <>
                        <Box component="dt" sx={dtSx}>
                            {text.canSlip}
                        </Box>
                        <Box
                            component="dd"
                            sx={{ color: toneColor(toneOf(picked.spareDays)), fontWeight: 600 }}
                        >
                            {spareLabel(picked) ?? text.nothing}
                        </Box>
                    </>
                )}
                <Box component="dt" sx={dtSx}>
                    {text.waitsOnHeading}
                </Box>
                <dd>
                    {sideList(picked.waitsOn)}
                    {picked.outsideBlockers > 0 && (
                        <Box sx={{ color: g.text.secondary }}>
                            {fmt(text.waitsOutside, { count: picked.outsideBlockers })}
                        </Box>
                    )}
                </dd>
                <Box component="dt" sx={dtSx}>
                    {text.unlocksHeading}
                </Box>
                <dd>{sideList(picked.unlocks)}</dd>
            </Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                <Button
                    color="neutral"
                    size="sm"
                    variant="outlined"
                    onClick={() => openPreview(picked.taskId)}
                >
                    {text.openTask}
                </Button>
                {picked.group === "now" && !picked.inProgress && (
                    <Button
                        disabled={busy.has(picked.taskId)}
                        loading={busy.has(picked.taskId)}
                        size="sm"
                        onClick={() => void start(picked)}
                    >
                        {text.start}
                    </Button>
                )}
                {picked.estimated && picked.group !== "done" && (
                    <Button
                        color="neutral"
                        size="sm"
                        variant="plain"
                        onClick={() => setDateFor(picked.taskId)}
                    >
                        {text.setDate}
                    </Button>
                )}
            </Box>
        </Box>
    ) : (
        <Box sx={{ p: 2, color: g.text.secondary, ...type("body-sm") }}>{text.pickPrompt}</Box>
    );

    // ---- empty cases ----

    const noTarget =
        schedule.targetSource === "latestDate"
            ? text.noDueLatest
            : schedule.targetSource === "sprintEnd"
              ? text.noDueSprint
              : null;

    const hasAnyTask = (graph?.tasks.length ?? 0) > 1;
    const empty =
        rows.length === 0 ? (
            <Box sx={{ p: 4, textAlign: "center", color: g.text.secondary }}>
                <Typography level="title-sm">
                    {hasAnyTask ? text.allDone : text.noTasks}
                </Typography>
            </Box>
        ) : null;

    const dateRow = dateFor != null ? (rowById.get(dateFor) ?? null) : null;

    return (
        <Box
            sx={{
                flex: 1,
                display: "flex",
                flexDirection: { xs: "column", md: "row" },
                minHeight: 0,
                minWidth: 0,
            }}
        >
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    minHeight: 0,
                    minWidth: 0,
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
                        {text.saveFailed} {error}
                    </Alert>
                )}
                {noTarget && (
                    <Box
                        sx={{
                            px: 2,
                            py: 0.75,
                            flexShrink: 0,
                            color: g.text.secondary,
                            ...type("body-xs"),
                        }}
                    >
                        {noTarget}
                    </Box>
                )}
                {empty ?? (
                    <Box aria-label={text.listLabel} sx={{ flex: 1, minHeight: 0 }}>
                        <Virtuoso
                            ref={virtuoso}
                            components={{ List: RunwayList }}
                            data={items}
                            defaultItemHeight={60}
                            itemContent={renderItem}
                            style={{ height: "100%" }}
                            computeItemKey={(_i, item) =>
                                item.kind === "header" ? `h-${item.group}` : `r-${item.row.taskId}`
                            }
                        />
                    </Box>
                )}
            </Box>
            <Box
                sx={{
                    flexShrink: 0,
                    width: { md: 300 },
                    maxHeight: { xs: "42%", md: "none" },
                    overflowY: "auto",
                    borderTop: { xs: `1px solid ${g.border.default}`, md: "none" },
                    borderInlineStart: { md: `1px solid ${g.border.default}` },
                    background: g.surface.default,
                }}
            >
                {side}
            </Box>
            {dateRow && (
                <NodeDateEditor
                    dueDate={dateRow.dueDate}
                    startDate={dateRow.startDate}
                    zIndex={zIndex + 1}
                    onClose={() => setDateFor(null)}
                    onSave={(patch) => {
                        const row = dateRow;
                        setDateFor(null);
                        void run(row, () => changeTask(row.taskId, patch));
                    }}
                />
            )}
        </Box>
    );
};

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default RunwayView;
