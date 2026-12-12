import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EventRepeatRoundedIcon from "@mui/icons-material/EventRepeatRounded";
import { Alert, Box, Button, IconButton, Typography } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g, type } from "../../../../theme/tokens";
import {
    formatMonthDay,
    parseCalendarDate,
    todayCalendarIso,
} from "../../../../utils/calendarDate";
import { AssigneeAvatar } from "../../components/card";
import { NodeDateEditor } from "../components/nodeParts";
import { useDiagramZIndex } from "../diagramZIndex";
import { usePendingTaskEdits } from "../services/pendingTaskEdits";
import { NO_ASSIGNEE, type ScheduledTask } from "../utils/computeSchedule";
import type { TaskGraphViewProps } from "./taskGraphViews";
import {
    buildWorkloadGrid,
    FAR_OVER,
    workloadTone,
    type WorkloadCell,
    type WorkloadColumn,
    type WorkloadPerson,
    type WorkloadTone,
} from "./workloadGrid";
import { suggestWorkloadFixes, type WorkloadSuggestion } from "./workloadSuggestions";

/** Task ids written in a tile before "+n". */
const IDS_PER_TILE = 3;
const PHONE_QUERY = "(max-width: 599.95px)";
const NAME_COLUMN = 180;
const DAY_COLUMN = 84;
const PHONE_DAY_COLUMN = 72;
const PHONE_PERSON_COLUMN = 140;
const HEADER_ROW = 64;

const matches = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(PHONE_QUERY).matches;
const subscribe = (onChange: () => void) => {
    if (typeof window.matchMedia !== "function") return () => {};
    const media = window.matchMedia(PHONE_QUERY);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
};

const TONE: Record<WorkloadTone, { bg: string; border: string; text: string }> = {
    free: { bg: "transparent", border: g.border.subtle, text: g.text.tertiary },
    ok: { bg: g.accent.subtle, border: g.accent.border, text: g.text.primary },
    warning: { bg: g.warning.subtle, border: g.warning.border, text: g.warning.text },
    danger: { bg: g.danger.subtle, border: g.danger.border, text: g.danger.text },
};

/** One decimal, and a share that rounds to nothing is still some work: never written as 0. */
const written = (amount: number) => (amount > 0 ? Math.max(Math.round(amount * 10), 1) / 10 : 0);

type Picked = { personId: string; columnKey: string };

/**
 * Workload (MIP-3115, plan MIP-2961): people by days, each tile showing the days of work that
 * fall on it. Past 30 working days a tile is a week. Picking a tile lists what fills it; there
 * a task can be started and a worked-out date set. An over-full tile also offers to free itself
 * (MIP-3117): a due date one day later, or the task given to someone with room, each written
 * only when its Undo toast is gone. On a phone the days run down and the people across.
 */
const WorkloadView = ({ data, schedule, myUserId }: TaskGraphViewProps) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.workload;
    const zIndex = useDiagramZIndex();
    const phone = useSyncExternalStore(subscribe, matches, () => false);
    const { graph, changeTask, changeTaskLater, openPreview, error, setError } = data;
    // The day the schedule was worked out for, so the columns and its numbers never disagree
    // (a dialog left open past midnight).
    const today = schedule.today ?? todayCalendarIso();

    const grid = useMemo(
        () => (graph ? buildWorkloadGrid(graph, schedule, today, myUserId) : null),
        [graph, schedule, today, myUserId]
    );
    const rowById = useMemo(
        () => new Map((graph?.tasks ?? []).map((row) => [Number(row.id), row])),
        [graph]
    );

    const [picked, setPicked] = useState<Picked | null>(null);
    const [focus, setFocus] = useState<[number, number]>([0, 0]);
    const [dateFor, setDateFor] = useState<number | null>(null);
    const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
    const scroller = useRef<HTMLDivElement>(null);

    const number = useMemo(
        () => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
        [locale]
    );
    const days = useCallback((amount: number) => number.format(written(amount)), [number]);
    const monthDay = useCallback((iso: string) => formatMonthDay(iso, locale) ?? iso, [locale]);
    const weekday = useCallback(
        (iso: string) =>
            parseCalendarDate(iso)?.toLocaleDateString(locale, { weekday: "short" }) ?? "",
        [locale]
    );
    const columnName = useCallback(
        (column: WorkloadColumn) =>
            grid?.unit === "week"
                ? fmt(text.weekOf, { date: monthDay(column.key) })
                : `${weekday(column.key)} ${monthDay(column.key)}`,
        [grid?.unit, text.weekOf, monthDay, weekday]
    );
    const personName = useCallback(
        (person: WorkloadPerson) =>
            person.id === NO_ASSIGNEE ? text.noOne : (person.name ?? t.tasks.diagram.untitled),
        [text.noOne, t.tasks.diagram.untitled]
    );

    const hasRows = grid != null && grid.people.length > 0;
    const pickedPerson = grid?.people.find((p) => p.id === picked?.personId) ?? null;
    const pickedColumn = grid?.columns.find((c) => c.key === picked?.columnKey) ?? null;
    const pickedCell =
        pickedPerson && pickedColumn ? (pickedPerson.cells.get(pickedColumn.key) ?? null) : null;

    // ---- what would free the picked tile ----

    const pendingEdits = usePendingTaskEdits();
    const suggestions = useMemo(
        () =>
            graph && grid && picked
                ? suggestWorkloadFixes({
                      graph,
                      schedule,
                      grid,
                      ...picked,
                      skipTaskIds: new Set(pendingEdits.keys()),
                  })
                : [],
        [graph, schedule, grid, picked, pendingEdits]
    );

    // ---- the grid ----

    const rowCount = grid == null ? 0 : phone ? grid.columns.length : grid.people.length;
    const colCount = grid == null ? 0 : phone ? grid.people.length : grid.columns.length;
    // The one tile in the tab order; kept inside the grid when it changes shape.
    const at: [number, number] = [
        Math.min(focus[0], Math.max(rowCount - 1, 0)),
        Math.min(focus[1], Math.max(colCount - 1, 0)),
    ];

    // Read after a save, when the grid may have changed shape.
    const atRef = useRef(at);
    atRef.current = at;
    const gridRef = useRef(grid);
    gridRef.current = grid;

    const tileElement = (row: number, col: number) =>
        scroller.current?.querySelector<HTMLElement>(`[data-tile="${row}-${col}"]`) ?? null;

    const onGridKey = (e: React.KeyboardEvent<HTMLElement>) => {
        const tile = (e.target as HTMLElement).dataset?.tile;
        if (!tile) return;
        const [row, col] = tile.split("-").map(Number);
        // Arrows follow what is seen: in a right-to-left language the first column is on the right.
        const forward =
            getComputedStyle(e.currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
        const back = forward === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
        let next: [number, number];
        if (e.key === forward) next = [row, col + 1];
        else if (e.key === back) next = [row, col - 1];
        else if (e.key === "ArrowDown") next = [row + 1, col];
        else if (e.key === "ArrowUp") next = [row - 1, col];
        else if (e.key === "Home") next = [e.ctrlKey ? 0 : row, 0];
        else if (e.key === "End") next = [e.ctrlKey ? rowCount - 1 : row, colCount - 1];
        else return;
        e.preventDefault();
        next = [
            Math.max(0, Math.min(rowCount - 1, next[0])),
            Math.max(0, Math.min(colCount - 1, next[1])),
        ];
        setFocus(next);
        tileElement(...next)?.focus();
    };

    const renderTile = (
        person: WorkloadPerson,
        column: WorkloadColumn,
        row: number,
        col: number
    ) => {
        const cell: WorkloadCell | undefined = person.cells.get(column.key);
        const amount = cell?.amount ?? 0;
        const tone = TONE[workloadTone(amount, column.capacity)];
        const isPicked = picked?.personId === person.id && picked.columnKey === column.key;
        const values = { person: personName(person), day: columnName(column) };
        const parts = cell?.parts ?? [];
        return (
            <Box
                aria-pressed={isPicked}
                component="button"
                data-tile={`${row}-${col}`}
                tabIndex={row === at[0] && col === at[1] ? 0 : -1}
                type="button"
                aria-label={
                    cell
                        ? fmt(text.tileLabel, { ...values, count: written(amount) })
                        : fmt(text.tileFree, values)
                }
                sx={{
                    display: "flex",
                    flexDirection: { xs: "row", sm: "column" },
                    flexWrap: "wrap",
                    alignItems: { xs: "center", sm: "flex-start" },
                    alignContent: { xs: "center", sm: "flex-start" },
                    gap: 0.5,
                    width: "100%",
                    height: "100%",
                    minHeight: { xs: 48, sm: 74 },
                    p: 0.75,
                    border: `1px solid ${tone.border}`,
                    borderRadius: g.radius.sm,
                    background: tone.bg,
                    color: tone.text,
                    font: "inherit",
                    textAlign: "start",
                    cursor: "pointer",
                    boxShadow: isPicked ? `0 0 0 2px ${g.accent.solid}` : "none",
                    "&:hover": { borderColor: g.border.strong },
                    "&:focus-visible": { outline: `2px solid ${g.focus}`, outlineOffset: 1 },
                }}
                onFocus={() => setFocus([row, col])}
                onClick={() => {
                    setFocus([row, col]);
                    setPicked(isPicked ? null : { personId: person.id, columnKey: column.key });
                }}
            >
                {cell ? (
                    <>
                        <Box component="span" sx={{ ...type("body-sm"), fontWeight: 600 }}>
                            {fmt(text.amount, { count: days(amount) })}
                        </Box>
                        <Box
                            component="span"
                            sx={{ display: "flex", flexWrap: "wrap", gap: 0.375, minWidth: 0 }}
                        >
                            {parts.slice(0, IDS_PER_TILE).map(({ task }) => (
                                <TaskChip key={task.taskId} task={task} />
                            ))}
                            {parts.length > IDS_PER_TILE && (
                                <Box
                                    component="span"
                                    dir="ltr"
                                    sx={{ ...type("body-xs"), color: g.text.secondary }}
                                >
                                    +{parts.length - IDS_PER_TILE}
                                </Box>
                            )}
                        </Box>
                    </>
                ) : (
                    <Box component="span" sx={type("body-xs")}>
                        {text.free}
                    </Box>
                )}
            </Box>
        );
    };

    const personHead = (person: WorkloadPerson) => {
        const work = days(person.totalDays);
        return (
            <Box sx={{ display: "flex", gap: 1, alignItems: "center", minWidth: 0 }}>
                <AssigneeAvatar
                    name={person.id === NO_ASSIGNEE ? null : person.name}
                    size="xs"
                    userId={person.id || null}
                />
                <Box sx={{ minWidth: 0, textAlign: "start" }}>
                    <Box
                        title={personName(person)}
                        sx={{
                            ...type("body-sm"),
                            fontWeight: 500,
                            color: g.text.primary,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {personName(person)}
                    </Box>
                    <Box sx={{ ...type("body-xs"), fontWeight: 400, color: g.text.secondary }}>
                        {grid?.daysLeft == null
                            ? fmt(text.total, { work })
                            : fmt(text.totalOfDays, { work, count: grid.daysLeft })}
                    </Box>
                </Box>
            </Box>
        );
    };

    const columnHead = (column: WorkloadColumn) => (
        <Box
            sx={{
                ...type("body-xs"),
                color: column.containsToday ? g.accent.text : g.text.secondary,
                fontWeight: column.containsToday ? 600 : 400,
            }}
        >
            <Box>
                {column.containsToday
                    ? text.today
                    : grid?.unit === "week"
                      ? text.week
                      : weekday(column.key)}
            </Box>
            <Box sx={{ whiteSpace: "nowrap" }}>{monthDay(column.key)}</Box>
        </Box>
    );

    const headCell = {
        position: "sticky",
        background: g.surface.raised,
        p: 0.25,
    } as const;
    const firstColumn = phone ? PHONE_DAY_COLUMN : NAME_COLUMN;
    const otherColumn = phone ? PHONE_PERSON_COLUMN : DAY_COLUMN;

    const table = grid && (
        <Box
            aria-label={grid.unit === "week" ? text.gridLabelWeek : text.gridLabel}
            component="table"
            role="grid"
            sx={{
                borderCollapse: "separate",
                borderSpacing: 0,
                tableLayout: "fixed",
                fontVariantNumeric: "tabular-nums",
                width: firstColumn + colCount * otherColumn,
                // Few columns still fill the width.
                minWidth: "100%",
                "& td": { p: 0.25, height: "1px", verticalAlign: "stretch" },
            }}
            onKeyDown={onGridKey}
        >
            <colgroup>
                <col style={{ width: firstColumn }} />
                {Array.from({ length: colCount }, (_, i) => (
                    <col key={i} />
                ))}
            </colgroup>
            <thead>
                <tr>
                    <Box
                        component="th"
                        scope="col"
                        sx={{ ...headCell, top: 0, zIndex: 3, insetInlineStart: 0 }}
                    >
                        <Box component="span" sx={srOnly}>
                            {phone ? (grid.unit === "week" ? text.week : text.day) : text.person}
                        </Box>
                    </Box>
                    {(phone ? grid.people : grid.columns).map((item) => (
                        <Box
                            key={"cells" in item ? item.id : item.key}
                            component="th"
                            scope="col"
                            sx={{ ...headCell, top: 0, zIndex: 2, height: HEADER_ROW }}
                        >
                            {"cells" in item ? personHead(item) : columnHead(item)}
                        </Box>
                    ))}
                </tr>
            </thead>
            <tbody>
                {(phone ? grid.columns : grid.people).map((item, row) => (
                    <tr key={"cells" in item ? item.id : item.key}>
                        <Box
                            component="th"
                            scope="row"
                            sx={{
                                ...headCell,
                                zIndex: 1,
                                insetInlineStart: 0,
                                paddingInlineStart: 1,
                            }}
                        >
                            {"cells" in item ? personHead(item) : columnHead(item)}
                        </Box>
                        {"cells" in item
                            ? grid.columns.map((column, col) => (
                                  <td key={column.key}>{renderTile(item, column, row, col)}</td>
                              ))
                            : grid.people.map((person, col) => (
                                  <td key={person.id}>{renderTile(person, item, row, col)}</td>
                              ))}
                    </tr>
                ))}
            </tbody>
        </Box>
    );

    // ---- the legend ----

    const capacity = grid?.unit === "week" ? 5 : 1;
    const swatch = (tone: WorkloadTone, label: string) => (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            <Box
                aria-hidden="true"
                component="span"
                sx={{
                    width: 14,
                    height: 10,
                    borderRadius: 3,
                    background: TONE[tone].bg,
                    border: `1px solid ${TONE[tone].border}`,
                }}
            />
            {label}
        </Box>
    );

    const legend = grid && (
        <Box
            sx={{
                display: "flex",
                flexWrap: "wrap",
                columnGap: 1.5,
                rowGap: 0.5,
                px: 2,
                py: 1,
                flexShrink: 0,
                color: g.text.secondary,
                borderBottom: `1px solid ${g.border.subtle}`,
                ...type("body-xs"),
            }}
        >
            <span>{grid.unit === "week" ? text.legendWeek : text.legendDay}</span>
            {swatch("ok", fmt(text.upTo, { count: number.format(capacity) }))}
            {swatch("warning", fmt(text.over, { count: number.format(capacity) }))}
            {swatch("danger", fmt(text.over, { count: number.format(capacity * FAR_OVER) }))}
            <span>{text.legendEstimated}</span>
        </Box>
    );

    // ---- what fills the picked tile ----

    // A change redraws the grid and can remove the button just pressed: focus returns to the tile.
    const run = async (taskId: number, save: () => Promise<boolean>) => {
        setBusy((s) => new Set(s).add(taskId));
        setError(null);
        await save();
        setBusy((s) => {
            const next = new Set(s);
            next.delete(taskId);
            return next;
        });
        requestAnimationFrame(() => {
            if (document.activeElement === document.body) tileElement(...atRef.current)?.focus();
        });
    };

    const suggestionRow = (suggestion: WorkloadSuggestion) => {
        const task = schedule.byId.get(suggestion.taskId);
        const id = task?.displayId ?? task?.title ?? t.tasks.diagram.untitled;
        const isLater = suggestion.kind === "later";
        // Every placeholder of either sentence; the one not named is empty.
        const values: Record<string, string> = {
            task: id,
            date: isLater ? `${weekday(suggestion.dueDate)} ${monthDay(suggestion.dueDate)}` : "",
            person: isLater ? "" : (suggestion.to.name ?? t.tasks.diagram.untitled),
        };
        const apply = () => {
            changeTaskLater(
                suggestion.taskId,
                suggestion.kind === "later"
                    ? { dueDate: suggestion.dueDate }
                    : { assignee: suggestion.to },
                {
                    message: fmt(isLater ? text.movedToast : text.givenToast, values),
                    label: id,
                }
            );
            // The button goes with the change: focus returns to the tile, found again by
            // person and day, as a person given work for the first time adds a row above.
            const at = picked;
            requestAnimationFrame(() => {
                const person =
                    gridRef.current?.people.findIndex((p) => p.id === at?.personId) ?? -1;
                const column =
                    gridRef.current?.columns.findIndex((c) => c.key === at?.columnKey) ?? -1;
                const next: [number, number] =
                    person < 0 || column < 0
                        ? atRef.current
                        : phone
                          ? [column, person]
                          : [person, column];
                setFocus(next);
                tileElement(...next)?.focus();
            });
        };
        return (
            <Box key={`${suggestion.kind}-${suggestion.taskId}`} component="li">
                <Button
                    color="neutral"
                    size="sm"
                    title={task?.title ?? undefined}
                    variant="outlined"
                    startDecorator={
                        suggestion.kind === "later" ? (
                            <EventRepeatRoundedIcon sx={{ fontSize: 18 }} />
                        ) : (
                            // The name is in the label: the initials are not read with it.
                            <Box aria-hidden="true" component="span" sx={{ display: "flex" }}>
                                <AssigneeAvatar
                                    name={suggestion.to.name}
                                    size="xs"
                                    userId={suggestion.to.userId}
                                />
                            </Box>
                        )
                    }
                    sx={{
                        minHeight: 40,
                        justifyContent: "flex-start",
                        textAlign: "start",
                        fontWeight: 500,
                        overflowWrap: "anywhere",
                    }}
                    fullWidth
                    onClick={apply}
                >
                    {fmt(isLater ? text.later : text.reassign, values)}
                </Button>
            </Box>
        );
    };

    const partRow = ({ task, amount }: { task: ScheduledTask; amount: number }) => {
        const inProgress = (rowById.get(task.taskId)?.status ?? "").toLowerCase() === "wip";
        const spare = task.spareDays;
        const spareText =
            spare == null
                ? null
                : spare < 0
                  ? fmt(text.spareOver, { count: -spare })
                  : fmt(text.spare, { count: spare });
        const end = task.end == null ? null : monthDay(task.end);
        return (
            <Box
                key={task.taskId}
                component="li"
                sx={{ py: 1, borderTop: `1px solid ${g.border.subtle}` }}
            >
                <Box sx={{ ...type("body-xs"), color: g.text.tertiary }}>{task.displayId}</Box>
                <Box
                    component="button"
                    type="button"
                    sx={{
                        all: "unset",
                        cursor: "pointer",
                        ...type("body-sm"),
                        fontWeight: 500,
                        color: g.text.primary,
                        overflowWrap: "anywhere",
                        "&:hover": { textDecoration: "underline" },
                        "&:focus-visible": { outline: `2px solid ${g.focus}` },
                    }}
                    onClick={() => openPreview(task.taskId)}
                >
                    {task.title || t.tasks.diagram.untitled}
                </Box>
                <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    {fmt(text.part, {
                        part: days(amount),
                        total: number.format(task.late ? 1 : task.effortDays),
                    })}
                    {spareText && (
                        <Box
                            component="span"
                            sx={{
                                color:
                                    spare != null && spare <= 0
                                        ? g.danger.text
                                        : spare === 1
                                          ? g.warning.text
                                          : "inherit",
                            }}
                        >
                            {" · "}
                            {spareText}
                        </Box>
                    )}
                </Box>
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 1,
                        mt: 0.5,
                        ...type("body-xs"),
                    }}
                >
                    {end != null &&
                        (task.estimated ? (
                            <Button
                                aria-label={fmt(text.workedOutAria, { date: end })}
                                disabled={busy.has(task.taskId)}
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
                                }}
                                onClick={() => setDateFor(task.taskId)}
                            >
                                ~{end}
                            </Button>
                        ) : (
                            <Box
                                component="span"
                                sx={{ color: task.late ? g.danger.text : g.text.secondary }}
                            >
                                {end}
                                {task.late ? ` · ${text.late}` : ""}
                            </Box>
                        ))}
                    {inProgress ? (
                        <Box component="span" sx={{ color: g.success.text }}>
                            {text.inProgress}
                        </Box>
                    ) : (
                        task.group === "now" && (
                            <Button
                                color="neutral"
                                loading={busy.has(task.taskId)}
                                size="sm"
                                sx={{ minHeight: 32 }}
                                variant="outlined"
                                aria-label={fmt(text.startLabel, {
                                    task: task.displayId ?? task.title ?? "",
                                })}
                                onClick={() =>
                                    void run(task.taskId, () =>
                                        changeTask(task.taskId, { status: "WIP" })
                                    )
                                }
                            >
                                {text.start}
                            </Button>
                        )
                    )}
                </Box>
            </Box>
        );
    };

    const panel =
        pickedPerson && pickedColumn ? (
            <Box sx={{ p: 2 }}>
                <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography component="h3" level="title-sm">
                            {personName(pickedPerson)}
                        </Typography>
                        <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                            {columnName(pickedColumn)} ·{" "}
                            {fmt(text.amount, { count: days(pickedCell?.amount ?? 0) })}
                        </Typography>
                    </Box>
                    <IconButton
                        aria-label={t.common.actions.close}
                        color="neutral"
                        size="sm"
                        variant="plain"
                        onClick={() => {
                            setPicked(null);
                            tileElement(...at)?.focus();
                        }}
                    >
                        <CloseRoundedIcon />
                    </IconButton>
                </Box>
                {suggestions.length > 0 && (
                    <Box sx={{ mt: 1.5 }}>
                        <Typography
                            component="h4"
                            level="body-xs"
                            sx={{ color: g.text.secondary }}
                        >
                            {text.suggestions}
                        </Typography>
                        <Box
                            component="ul"
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 0.75,
                                m: 0,
                                mt: 0.5,
                                p: 0,
                                listStyle: "none",
                            }}
                        >
                            {suggestions.map(suggestionRow)}
                        </Box>
                    </Box>
                )}
                {pickedCell ? (
                    <Box component="ul" sx={{ m: 0, mt: 1, p: 0, listStyle: "none" }}>
                        {pickedCell.parts.map(partRow)}
                    </Box>
                ) : (
                    <EmptyState body={text.nothing} size="xs" />
                )}
            </Box>
        ) : (
            <Box sx={{ p: 2, color: g.text.secondary, ...type("body-sm") }}>{text.pickPrompt}</Box>
        );

    const noTarget =
        schedule.targetSource === "latestDate"
            ? text.noDueLatest
            : schedule.targetSource === "sprintEnd"
              ? text.noDueSprint
              : null;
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
                {noTarget && hasRows && (
                    <Box
                        sx={{
                            px: 2,
                            pt: 0.75,
                            flexShrink: 0,
                            color: g.text.secondary,
                            ...type("body-xs"),
                        }}
                    >
                        {noTarget}
                    </Box>
                )}
                {hasRows ? (
                    <>
                        {legend}
                        <Box
                            ref={scroller}
                            sx={{
                                flex: 1,
                                minHeight: 0,
                                overflow: "auto",
                                // No side padding: scrolled content would show through it beside
                                // the fixed column, which carries the space itself.
                                pb: 1,
                                overscrollBehavior: "contain",
                                // A tile focused by keyboard stops clear of the fixed row and column.
                                scrollPaddingTop: HEADER_ROW,
                                scrollPaddingInlineStart: firstColumn,
                            }}
                        >
                            {table}
                        </Box>
                    </>
                ) : (
                    <EmptyState
                        title={(graph?.tasks.length ?? 0) > 1 ? text.allDone : text.noTasks}
                        fill
                    />
                )}
            </Box>
            {hasRows && (
                <Box
                    aria-label={text.panelLabel}
                    component="section"
                    sx={{
                        flexShrink: 0,
                        width: { md: 300 },
                        maxHeight: { xs: "48%", md: "none" },
                        // Below `md` the panel is there only once a tile is picked.
                        display: {
                            xs: pickedPerson && pickedColumn ? "block" : "none",
                            md: "block",
                        },
                        overflowY: "auto",
                        overscrollBehavior: "contain",
                        borderTop: { xs: `1px solid ${g.border.default}`, md: "none" },
                        borderInlineStart: { md: `1px solid ${g.border.default}` },
                        background: g.surface.default,
                        color: g.text.primary,
                    }}
                >
                    {panel}
                </Box>
            )}
            {dateRow && (
                <NodeDateEditor
                    // A worked-out date opens filled in: saving sets the date that was shown.
                    dueDate={dateRow.dueDate ?? schedule.byId.get(Number(dateRow.id))?.end ?? null}
                    startDate={dateRow.startDate}
                    zIndex={zIndex + 1}
                    onClose={() => setDateFor(null)}
                    onSave={(patch) => {
                        const id = Number(dateRow.id);
                        setDateFor(null);
                        void run(id, () => changeTask(id, patch));
                    }}
                />
            )}
        </Box>
    );
};

const srOnly = {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
} as const;

/** A task id inside a tile. Dashed: its date was worked out. */
const TaskChip = ({ task }: { task: ScheduledTask }) => (
    <Box
        component="span"
        translate="no"
        sx={{
            fontFamily: "monospace",
            fontSize: 10.5,
            lineHeight: "14px",
            px: 0.375,
            borderRadius: 4,
            border: `1px ${task.estimated ? "dashed" : "solid"} ${g.border.strong}`,
            background: g.surface.raised,
            color: task.estimated ? g.text.secondary : g.text.primary,
            whiteSpace: "nowrap",
        }}
    >
        {task.displayId ?? task.taskId}
    </Box>
);

// Fetched by `lazyScreen` in `scheduleViews.ts`.
export default WorkloadView;
