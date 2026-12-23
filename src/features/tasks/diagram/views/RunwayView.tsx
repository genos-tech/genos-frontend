import { forwardRef, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { Alert, Box, Button, IconButton, Typography } from "@mui/joy";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { localeDirection } from "../../../../i18n/types";
import { g, type } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { AssigneeAvatar } from "../../components/card";
import { StatusLabel } from "../../components/meta/StatusLabel";
import { NodeDateEditor } from "../components/nodeParts";
import { useDiagramZIndex } from "../diagramZIndex";
import { sharedPersonCount } from "../utils/lineMapFacts";
import {
    buildRunwayRows,
    runwayItems,
    type RunwayGroup,
    type RunwayItem,
    type RunwayRow,
} from "./runwayRows";
import { SharedPersonNote } from "./SharedPersonNote";
import { SpareBar } from "./SpareBar";
import { SpareKey } from "./SpareKey";
import { SPARE_GRID, spareColor } from "./spareStyle";
import type { TaskGraphViewProps } from "./taskGraphViews";

/** One grid for a row and for the column names over the rows. */
const ROW_GRID = "minmax(0,1fr) 28px 96px minmax(200px,36%) 84px";

/** The scroller's list element: a named list. */
const RunwayList = forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<"div">>(
    (props, ref) => {
        const { t } = useTranslation(withTasks);
        return (
            <div {...props} ref={ref} aria-label={t.tasks.diagram.runway.listLabel} role="list" />
        );
    }
);
RunwayList.displayName = "RunwayList";

/**
 * Runway (MIP-3114, plan MIP-2961): the open tasks of the graph, ranked by how far each can
 * slip. Three groups (Start now, Waiting, Done), least spare days first inside a group. Picking
 * a row marks what it waits on and what it holds up and opens the side panel (under the list on a
 * phone). Start sets the task to WIP; a worked-out "~" date opens the date picker the graph's
 * cards use, and only what the person picks is saved.
 */
const RunwayView = ({ data, schedule, hideClosed }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.runway;
    const tips = t.tasks.diagram.tips;
    const zIndex = useDiagramZIndex();
    const { graph, changeTask, openPreview, error, setError } = data;

    const rows = useMemo(
        () => (graph ? buildRunwayRows(graph, schedule, hideClosed) : []),
        [graph, schedule, hideClosed]
    );
    const items = useMemo(() => runwayItems(rows), [rows]);
    const shared = useMemo(() => sharedPersonCount(schedule), [schedule]);
    const rowById = useMemo(() => new Map(rows.map((r) => [r.taskId, r])), [rows]);
    const rowIds = useMemo(() => rows.map((r) => r.taskId), [rows]);

    const [pickedId, setPickedId] = useState<number | null>(null);
    const [focusId, setFocusId] = useState<number | null>(null);
    const [dateFor, setDateFor] = useState<number | null>(null);
    const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
    const virtuoso = useRef<VirtuosoHandle>(null);
    // Which items are on screen: the list's one Tab stop must be a row that is drawn.
    const [range, setRange] = useState<{ startIndex: number; endIndex: number } | null>(null);
    // A saved change can move its row: scroll to it and focus it once the new order is drawn.
    const [refocus, setRefocus] = useState<{ id: number } | null>(null);
    // Only a refused save of this view is called "Not saved"; a load warning is not one.
    const [refused, setRefused] = useState(false);
    // The dates of a refused save, so reopening the picker does not lose them.
    const refusedDates = useRef(
        new Map<number, { startDate: string | null; dueDate: string | null }>()
    );

    // A row that is gone (closed, deleted) cannot stay picked or focused.
    const picked = pickedId != null ? (rowById.get(pickedId) ?? null) : null;
    const focusTarget = focusId != null && rowById.has(focusId) ? focusId : (rowIds[0] ?? null);
    const focused = useMemo(() => {
        if (!range) return focusTarget;
        const drawn = items
            .slice(range.startIndex, range.endIndex + 1)
            .flatMap((it) => (it.kind === "row" ? [it.row.taskId] : []));
        if (focusTarget != null && drawn.includes(focusTarget)) return focusTarget;
        return drawn[0] ?? focusTarget;
    }, [range, items, focusTarget]);

    const waitsOn = useMemo(() => new Set(picked?.waitsOn ?? []), [picked]);
    const unlocks = useMemo(() => new Set(picked?.unlocks ?? []), [picked]);

    const rtl = localeDirection(locale) === "rtl";

    // The key names the marks of the bars in the list; the line is the date they are measured to.
    const marks = rows.flatMap((r) =>
        r.group === "done" || r.spareDays == null
            ? []
            : [{ spare: r.spareDays, estimated: r.estimated }]
    );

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

    const scrollToRow = useCallback(
        (id: number, done?: () => void) => {
            const index = items.findIndex((it) => it.kind === "row" && it.row.taskId === id);
            if (index >= 0) virtuoso.current?.scrollIntoView({ index, behavior: "auto", done });
        },
        [items]
    );

    // Closed tasks are listed last: showing them goes there, or nothing on screen would change.
    const doneAt = items.findIndex((it) => it.kind === "header" && it.group === "done");
    const wasHidden = useRef(hideClosed);
    useEffect(() => {
        const shown = wasHidden.current && !hideClosed;
        wasHidden.current = hideClosed;
        if (shown && doneAt >= 0)
            virtuoso.current?.scrollToIndex({ index: doneAt, align: "center" });
        // Only when the choice changes, not when a task is closed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hideClosed]);

    const moveFocus = (id: number) => {
        setFocusId(id);
        // Focus at once, so a held arrow key never stalls; again once the list has scrolled,
        // so the whole row is in view.
        scrollToRow(id, () => focusRow(id));
        focusRow(id);
    };

    useEffect(() => {
        if (!refocus) return;
        scrollToRow(refocus.id, () => focusRow(refocus.id));
        focusRow(refocus.id);
        // Once per saved change, not on every re-rank.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refocus]);

    const onRowKey = (e: React.KeyboardEvent<HTMLElement>, row: RunwayRow) => {
        // A mouse click on an explained word leaves the focus on it: the arrows still move rows.
        const fromTip =
            (e.target as HTMLElement).hasAttribute("data-infotip") &&
            ["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key);
        if (e.target !== e.currentTarget && !fromTip) return;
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

    // A change reorders the rows: the focus goes back to the row it was made on.
    const run = async (row: RunwayRow, save: () => Promise<boolean>, fromDialog = false) => {
        const hadFocus =
            fromDialog ||
            document.activeElement?.closest(`[data-runway-row="${row.taskId}"]`) != null;
        setBusy((s) => new Set(s).add(row.taskId));
        if (refused) setError(null);
        setRefused(false);
        const ok = await save();
        setBusy((s) => {
            const next = new Set(s);
            next.delete(row.taskId);
            return next;
        });
        setRefused(!ok);
        if (hadFocus) {
            setFocusId(row.taskId);
            setRefocus({ id: row.taskId });
        }
        return ok;
    };

    const start = (row: RunwayRow) => run(row, () => changeTask(row.taskId, { status: "WIP" }));

    const pick = (id: number) => {
        setPickedId(id);
        setFocusId(id);
    };

    // A picked row that is gone is forgotten, so the panel does not reopen if it comes back.
    if (pickedId != null && picked == null && graph) setPickedId(null);

    // The panel takes room from the list, so the picked row may need to be scrolled back into view.
    const panelOpen = picked != null;
    const hadPanel = useRef(false);
    useEffect(() => {
        const closed = hadPanel.current && !panelOpen;
        hadPanel.current = panelOpen;
        // The panel went away with the focus in it: give the focus back to the list.
        if (closed && document.activeElement === document.body && focusTarget != null)
            focusRow(focusTarget);
        if (!panelOpen || pickedId == null) return;
        // After the list has its new height, or the row still counts as visible.
        const frame = requestAnimationFrame(() =>
            document
                .querySelector(`[data-runway-row="${pickedId}"]`)
                ?.scrollIntoView?.({ block: "nearest" })
        );
        return () => cancelAnimationFrame(frame);
        // Once when the panel opens, not on every pick.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [panelOpen]);

    const closePanel = () => {
        const id = pickedId;
        setPickedId(null);
        if (id != null) {
            setFocusId(id);
            setRefocus({ id });
        }
    };

    // ---- the pieces of a row ----

    const names = (ids: readonly number[]) =>
        ids.map((id) => rowById.get(id)?.displayId ?? String(id)).join(", ");

    // With no date to meet, the last tasks are measured against themselves: they set the finish,
    // and nothing is wrong.
    const noDate = schedule.targetSource === "latestDate";
    const noSpareText = noDate ? t.tasks.diagram.lineMap.legendCritical : text.noSpare;
    const spareTone = (spare: number | null) => spareColor(noDate && spare === 0 ? null : spare);

    const spareLabel = (row: RunwayRow): string | null =>
        row.spareDays == null
            ? null
            : row.spareDays < 0
              ? fmt(text.over, { count: -row.spareDays })
              : row.spareDays === 0
                ? noSpareText
                : fmt(text.spare, { count: row.spareDays });

    // The panel has room for the whole words: the days counted are working days.
    const spareLong = (spare: number): string =>
        spare < 0
            ? fmt(text.overLong, { count: -spare })
            : spare === 0
              ? noSpareText
              : fmt(text.spareLong, { count: spare });

    // Where a shown date comes from: set by someone, moved by a blocker, or past due.
    const dateTip = (row: RunwayRow): string => {
        if (row.group === "done") return tips.doneDate;
        if (row.estimated) return tips.estimatedDate;
        const due = dateText(row.dueDate);
        const map = t.tasks.diagram.lineMap.tips;
        if (row.startsAfterDue) return fmt(map.startAfterDue, { due: due ?? "" });
        if (row.pushed && !row.overdue) return fmt(tips.pushedDate, { due: due ?? "" });
        if (row.late) return fmt(tips.lateDate, { due: due ?? "" });
        if (due != null && due !== dateText(row.end)) return fmt(tips.pushedDate, { due });
        return tips.dueDate;
    };

    const spareTip =
        schedule.targetSource === "rootDue"
            ? tips.spareDue
            : schedule.targetSource === "sprintEnd"
              ? tips.spareSprint
              : tips.spareLatest;

    // A row is one Tab stop: its explanations join the Tab order only on that row.
    const tabIn = (row: RunwayRow) => (row.taskId === focused ? 0 : -1);

    const dateCell = (row: RunwayRow) => {
        const d = dateText(row.end);
        if (d == null) return <Box component="span" />;
        if (row.estimated && row.group !== "done") {
            return (
                <InfoTip
                    pressOpens={false}
                    title={tips.estimatedDate}
                    control={
                        <Button
                            aria-label={fmt(text.workedOutAria, { date: d })}
                            disabled={busy.has(row.taskId)}
                            size="sm"
                            variant="plain"
                            sx={{
                                minHeight: 32,
                                // The date starts where a date without a button does.
                                px: 0.5,
                                mx: -0.5,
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
                    }
                />
            );
        }
        return (
            <InfoTip
                sx={{ whiteSpace: "nowrap", color: row.late ? g.danger.text : g.text.secondary }}
                tabIndex={tabIn(row)}
                title={dateTip(row)}
                underline={false}
            >
                {d}
                {row.late ? ` · ${text.late}` : ""}
            </InfoTip>
        );
    };

    const spareBar = (row: RunwayRow) => {
        const label = spareLabel(row);
        if (label == null || row.group === "done") return <Box component="span" />;
        const over = (row.spareDays ?? 0) < 0;
        const explain = [
            over ? tips.over : spareTip,
            row.estimated ? `${tips.bar} ${tips.barDashed}` : tips.bar,
        ].join("\n");
        return (
            <InfoTip
                tabIndex={tabIn(row)}
                title={explain}
                underline={false}
                sx={{
                    display: "grid",
                    gridTemplateColumns: SPARE_GRID,
                    alignItems: "center",
                    columnGap: 1,
                    height: "100%",
                    minWidth: 0,
                }}
            >
                <SpareBar estimated={row.estimated} spare={row.spareDays} />
                <Box
                    component="span"
                    sx={{
                        ...type("body-xs"),
                        color: spareTone(row.spareDays),
                        fontWeight: over ? 600 : 500,
                    }}
                >
                    {label}
                </Box>
            </InfoTip>
        );
    };

    const startCell = (row: RunwayRow) => {
        if (row.group === "done") return <Box component="span" />;
        // A started task, and one set to Pending: the row has nothing else that says why it waits.
        if (row.inProgress || (row.status ?? "").toLowerCase() === "pending")
            return (
                <StatusLabel
                    customStatusId={row.customStatusId}
                    projectId={row.projectId}
                    status={row.status}
                />
            );
        if (row.group !== "now") return <Box component="span" />;
        return (
            <InfoTip
                pressOpens={false}
                title={tips.start}
                control={
                    <Button
                        color="neutral"
                        disabled={busy.has(row.taskId)}
                        loading={busy.has(row.taskId)}
                        size="sm"
                        sx={{ minHeight: 32 }}
                        variant="outlined"
                        aria-label={fmt(text.startLabel, {
                            task: row.displayId ?? row.title ?? "",
                        })}
                        onClick={(e) => {
                            e.stopPropagation();
                            void start(row);
                        }}
                    >
                        {text.start}
                    </Button>
                }
            />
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
        const meta: Array<{ key: string; label: string; tip: string; color?: string }> = [];
        if (row.waitsOn.length > 0)
            meta.push({
                key: "waitsOn",
                label: fmt(text.waitsOn, { tasks: names(row.waitsOn) }),
                tip: tips.waitsOn,
            });
        if (row.outsideBlockers > 0)
            meta.push({
                key: "outside",
                label: fmt(text.waitsOutside, { count: row.outsideBlockers }),
                tip: tips.waitsOutside,
            });
        if (row.unlocks.length > 0)
            meta.push({
                key: "unlocks",
                label: fmt(text.unlocks, { tasks: names(row.unlocks) }),
                tip: tips.unlocks,
            });
        if (row.shouldHaveStarted)
            meta.unshift({
                key: "shouldStart",
                label: text.shouldStart,
                tip: tips.shouldStart,
                color: g.warning.text,
            });
        const mark = blocksPicked ? text.markBlocks : heldUp ? text.markHeldUp : null;
        return (
            <Box
                aria-current={isPicked ? "true" : undefined}
                aria-posinset={rowIds.indexOf(row.taskId) + 1}
                aria-setsize={rowIds.length}
                data-runway-row={row.taskId}
                role="listitem"
                tabIndex={row.taskId === focused ? 0 : -1}
                sx={{
                    display: "grid",
                    gridTemplateColumns: {
                        xs: "76px minmax(0,1fr) auto",
                        md: ROW_GRID,
                    },
                    gridTemplateAreas: {
                        xs: `"main main act" "date bar bar"`,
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
                onKeyDown={(e) => onRowKey(e, row)}
                onClick={(e) => {
                    // A tooltip is a portal: its clicks bubble here, though it is not in the row.
                    if (e.currentTarget.contains(e.target as Node)) pick(row.taskId);
                }}
                onFocus={(e) => {
                    if (e.target === e.currentTarget) setFocusId(row.taskId);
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
                                    <InfoTip
                                        tabIndex={tabIn(row)}
                                        title={blocksPicked ? tips.markBlocks : tips.markHeldUp}
                                        underline={false}
                                    >
                                        {mark}
                                    </InfoTip>
                                    {meta.length > 0 ? " · " : ""}
                                </Box>
                            )}
                            {meta.map((part, i) => (
                                <Fragment key={part.key}>
                                    {i > 0 ? " · " : ""}
                                    <InfoTip
                                        tabIndex={tabIn(row)}
                                        title={part.tip}
                                        underline={false}
                                        sx={
                                            part.color
                                                ? { color: part.color, fontWeight: 600 }
                                                : undefined
                                        }
                                    >
                                        {part.color && (
                                            <ScheduleRoundedIcon
                                                aria-hidden="true"
                                                sx={{
                                                    fontSize: 13,
                                                    verticalAlign: "-2px",
                                                    marginInlineEnd: 0.5,
                                                }}
                                            />
                                        )}
                                        {part.label}
                                    </InfoTip>
                                </Fragment>
                            ))}
                        </Box>
                    )}
                </Box>
                <Box sx={{ gridArea: "av", display: { xs: "none", md: "flex" } }}>
                    <AssigneeAvatar name={row.assigneeName} size="xs" userId={row.assigneeId} />
                </Box>
                <Box sx={{ gridArea: "date", ...type("body-xs"), color: g.text.secondary }}>
                    {dateCell(row)}
                </Box>
                {/* Stretched over the row's padding, so the line runs unbroken down the list. */}
                <Box
                    sx={{
                        gridArea: "bar",
                        minWidth: 0,
                        alignSelf: { md: "stretch" },
                        mt: { md: "-9px" },
                        mb: { md: -1 },
                    }}
                >
                    {spareBar(row)}
                </Box>
                <Box sx={{ gridArea: "act", justifySelf: "end" }}>{startCell(row)}</Box>
            </Box>
        );
    };

    const groupName = (group: RunwayGroup) =>
        group === "now" ? text.groupNow : group === "waiting" ? text.groupWaiting : text.groupDone;

    // The column names sit on the first group header that has both columns.
    const columnsOn = items.find((it) => it.kind === "header" && it.group !== "done");

    const renderItem = (_index: number, item: RunwayItem) =>
        item.kind === "header" ? (
            // A list may hold only list items, so a group's heading row is one too. The rows
            // carry their own position and count, which leave the headings out.
            <Box
                role="listitem"
                sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "minmax(0,1fr)", md: ROW_GRID },
                    alignItems: "end",
                    columnGap: 1.5,
                    px: 2,
                    pt: 2,
                    pb: 0.75,
                    // As wide as a row's edge mark, so the names line up with their columns.
                    borderInlineStart: "3px solid transparent",
                }}
            >
                <Typography
                    component="h3"
                    level="body-xs"
                    sx={{ color: g.text.secondary, fontWeight: 600 }}
                >
                    <InfoTip
                        title={
                            item.group === "now"
                                ? tips.groupNow
                                : item.group === "waiting"
                                  ? tips.groupWaiting
                                  : tips.groupDone
                        }
                    >
                        {groupName(item.group)}
                    </InfoTip>
                    <Box component="span" sx={{ fontWeight: 400, marginInlineStart: 0.75 }}>
                        {item.count}
                    </Box>
                </Typography>
                {item === columnsOn && (
                    <Box
                        data-testid="runway-columns"
                        sx={{
                            display: { xs: "none", md: "contents" },
                            ...type("body-xs"),
                            color: g.text.secondary,
                        }}
                    >
                        <Box component="span" sx={{ gridColumn: 3 }}>
                            {text.finish}
                        </Box>
                    </Box>
                )}
                {item.group !== "done" && (
                    <Box
                        sx={{
                            display: { xs: "none", md: "grid" },
                            gridColumn: 4,
                            gridRow: 1,
                            gridTemplateColumns: SPARE_GRID,
                            columnGap: 1,
                            alignSelf: "stretch",
                            alignItems: "end",
                            // Over the header's padding, so the line runs on between the groups.
                            mt: item === columnsOn ? -1 : -2,
                            mb: "-6px",
                        }}
                    >
                        <SpareBar cap={item === columnsOn} rtl={rtl} spare={null} />
                        {item === columnsOn && (
                            <Box
                                data-testid="runway-spare-column"
                                sx={{ ...type("body-xs"), color: g.text.secondary, pb: "6px" }}
                            >
                                <InfoTip title={tips.bar}>{text.colSpare}</InfoTip>
                            </Box>
                        )}
                    </Box>
                )}
            </Box>
        ) : (
            renderRow(item.row)
        );

    // ---- the side panel ----

    const sideList = (ids: readonly number[]) =>
        ids.length === 0 ? (
            <Box component="span" sx={{ color: g.text.secondary }}>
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
                                onClick={() => {
                                    pick(id);
                                    scrollToRow(id);
                                }}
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
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                    {picked.displayId}
                </Typography>
                <IconButton
                    aria-label={t.common.actions.close}
                    color="neutral"
                    size="sm"
                    variant="plain"
                    onClick={closePanel}
                >
                    <CloseRoundedIcon />
                </IconButton>
            </Box>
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
                {picked.dueDate && (
                    <>
                        <Box component="dt" sx={dtSx}>
                            {t.tasks.fields.dueDate}
                        </Box>
                        <dd>{dateText(picked.dueDate)}</dd>
                    </>
                )}
                <Box component="dt" sx={dtSx}>
                    <InfoTip title={tips.finish}>{text.finish}</InfoTip>
                </Box>
                <dd>
                    {picked.end == null ? (
                        text.nothing
                    ) : (
                        <InfoTip title={dateTip(picked)}>
                            {picked.estimated && picked.group !== "done" ? "~" : ""}
                            {dateText(picked.end)}
                            {picked.late ? ` · ${text.late}` : ""}
                        </InfoTip>
                    )}
                </dd>
                {picked.group !== "done" && (
                    <>
                        <Box component="dt" sx={dtSx}>
                            <InfoTip title={spareTip}>{text.canSlip}</InfoTip>
                        </Box>
                        <Box
                            component="dd"
                            sx={{ color: spareTone(picked.spareDays), fontWeight: 600 }}
                        >
                            {picked.spareDays == null ? (
                                text.nothing
                            ) : (
                                <InfoTip
                                    title={(picked.spareDays ?? 0) < 0 ? tips.over : spareTip}
                                >
                                    {spareLong(picked.spareDays)}
                                </InfoTip>
                            )}
                        </Box>
                    </>
                )}
                <Box component="dt" sx={dtSx}>
                    <InfoTip title={tips.waitsOn}>{t.tasks.dependencies.blockedByLabel}</InfoTip>
                </Box>
                <dd>
                    {sideList(picked.waitsOn)}
                    {picked.outsideBlockers > 0 && (
                        <Box sx={{ color: g.text.secondary }}>
                            <InfoTip title={tips.waitsOutside}>
                                {fmt(text.waitsOutside, { count: picked.outsideBlockers })}
                            </InfoTip>
                        </Box>
                    )}
                </dd>
                <Box component="dt" sx={dtSx}>
                    <InfoTip title={tips.unlocks}>{t.tasks.dependencies.blockingLabel}</InfoTip>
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
                    <InfoTip
                        pressOpens={false}
                        title={tips.start}
                        control={
                            <Button
                                disabled={busy.has(picked.taskId)}
                                loading={busy.has(picked.taskId)}
                                size="sm"
                                onClick={() => void start(picked)}
                            >
                                {text.start}
                            </Button>
                        }
                    />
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
    ) : null;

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
            <EmptyState size="sm" title={hasAnyTask ? text.allDone : text.noTasks} />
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
                        {refused ? `${text.saveFailed} ` : ""}
                        {error}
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
                        <InfoTip
                            title={
                                schedule.targetSource === "sprintEnd"
                                    ? tips.noDueSprint
                                    : tips.noDueLatest
                            }
                        >
                            {noTarget}
                        </InfoTip>
                    </Box>
                )}
                {empty ?? (
                    <Box sx={{ flex: 1, minHeight: 0 }}>
                        <Virtuoso
                            ref={virtuoso}
                            components={{ List: RunwayList }}
                            data={items}
                            defaultItemHeight={60}
                            itemContent={renderItem}
                            rangeChanged={setRange}
                            style={{ height: "100%" }}
                            computeItemKey={(_i, item) =>
                                item.kind === "header" ? `h-${item.group}` : `r-${item.row.taskId}`
                            }
                        />
                    </Box>
                )}
                {/* The line is drawn only over open work, and only when there is a date. */}
                {rows.some((r) => r.group !== "done") && schedule.targetSource !== "none" && (
                    <SpareKey
                        marks={marks}
                        overTip={tips.over}
                        rtl={rtl}
                        spareTip={spareTip}
                        line={{
                            label:
                                schedule.targetSource === "rootDue"
                                    ? text.keyDue
                                    : schedule.targetSource === "sprintEnd"
                                      ? text.keySprintEnd
                                      : text.keyLatest,
                            tip: tips.bar,
                        }}
                    />
                )}
                {!empty && shared > 0 && (
                    <Box
                        data-testid="runway-sure"
                        sx={{
                            px: 2,
                            py: 1,
                            flexShrink: 0,
                            display: "flex",
                            flexWrap: "wrap",
                            columnGap: 2,
                            rowGap: 0.5,
                            ...type("body-xs"),
                            color: g.text.secondary,
                            background: g.bg.subtle,
                            borderTop: `1px solid ${g.border.default}`,
                        }}
                    >
                        <InfoTip title={t.tasks.diagram.lineMap.sure.hint}>
                            <Box component="b" sx={{ color: g.text.primary, fontWeight: 600 }}>
                                {t.tasks.diagram.lineMap.sure.title}
                            </Box>
                        </InfoTip>
                        <SharedPersonNote count={shared} />
                    </Box>
                )}
            </Box>
            <Box
                aria-live="polite"
                sx={
                    side
                        ? {
                              flexShrink: 0,
                              width: { md: 300 },
                              maxHeight: { xs: "42%", md: "none" },
                              overflowY: "auto",
                              borderTop: { xs: `1px solid ${g.border.default}`, md: "none" },
                              borderInlineStart: { md: `1px solid ${g.border.default}` },
                              background: g.surface.default,
                          }
                        : undefined
                }
            >
                {side}
            </Box>
            {dateRow && (
                <NodeDateEditor
                    // A tap on a "~" date opens this, so the explanation is here too.
                    note={dateRow.estimated ? tips.estimatedDate : undefined}
                    // A worked-out date opens already filled in, so Save alone accepts it.
                    zIndex={zIndex + 1}
                    dueDate={
                        refusedDates.current.get(dateRow.taskId)?.dueDate ??
                        dateRow.dueDate ??
                        (dateRow.estimated ? dateRow.end : null)
                    }
                    startDate={
                        refusedDates.current.get(dateRow.taskId)?.startDate ?? dateRow.startDate
                    }
                    onClose={() => setDateFor(null)}
                    onSave={(patch) => {
                        const row = dateRow;
                        setDateFor(null);
                        void run(row, () => changeTask(row.taskId, patch), true).then((ok) => {
                            if (ok) refusedDates.current.delete(row.taskId);
                            else
                                refusedDates.current.set(row.taskId, {
                                    startDate: patch.startDate,
                                    dueDate: patch.dueDate,
                                });
                        });
                    }}
                />
            )}
        </Box>
    );
};

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default RunwayView;
