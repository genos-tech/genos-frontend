/**
 * "Move to a day…": a small month calendar for one to-do (MIP-3411).
 *
 * A dialog, like the "Remind me" picker next to it in the same menu: a calendar inside a
 * hover menu is unusable on touch, and a dialog sits above the to-do modal too
 * (`useTodoDialogLayer`). It reuses the month grid and the date-grid keyboard of the Calendar
 * (`buildMonthGrid`, `monthMove`, `useRovingNav`), so no new library and one behaviour for
 * both: arrows move by day and week, Home / End the week, PageUp / PageDown the month,
 * Enter picks, Esc closes.
 *
 * Picking a day moves at once and closes: there is nothing to confirm. Any day may be
 * picked, past days too (a leftover is often re-dated back), except the day the to-do is
 * already on: that cell is marked and cannot be picked. Today wears a ring. The picker
 * opens on the to-do's own day with the focus there, so the first arrow key leaves it.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { Box, IconButton } from "@mui/joy";
import dayjs, { Dayjs } from "dayjs";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../components/ui/Clickable";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import {
    monthMove,
    ROVING_DEFAULT_ATTR,
    ROVING_GROUP_ATTR,
    ROVING_ITEM_ATTR,
    useRovingNav,
    type RovingConfig,
} from "../../../../hooks/common/roving";
import { useTranslation } from "../../../../i18n";
import { focusRing, g, type } from "../../../../theme/tokens";
import { getLocalCurrentDate } from "../../../../utils/dateUtils";
import {
    buildMonthGrid,
    formatCalendarDate,
    weekdayLabels,
} from "../../../calendar/utils/monthGrid";
import { useTodoDialogLayer } from "./todoHostLayerHooks";

const DAY_FORMAT = "YYYY-MM-DD";
const GROUP = "day";
/** Seven equal columns: the same on the weekday row and on every week. */
const COLUMNS = "repeat(7, minmax(0, 1fr))";

type Props = {
    open: boolean;
    /** The day the to-do is on now (YYYY-MM-DD): marked, not pickable, where the month opens. */
    currentDay: string;
    /** A day was picked (YYYY-MM-DD). The dialog has asked to close already. */
    onPick: (localDate: string) => void;
    onClose: () => void;
};

export const ModalTodoMoveToDay = ({ open, currentDay, onPick, onClose }: Props) => {
    const { t, locale } = useTranslation();
    const m = t.chat.todoPane.moveToDay;
    const layer = useTodoDialogLayer(10010);

    const [month, setMonth] = useState<Dayjs>(() => dayjs(currentDay).startOf("month"));
    // Every opening starts on the to-do's own month.
    useEffect(() => {
        if (open) setMonth(dayjs(currentDay).startOf("month"));
    }, [open, currentDay]);

    const grid = useMemo(() => buildMonthGrid(month, 0), [month]);
    const labels = useMemo(() => weekdayLabels(0, locale), [locale]);
    const today = getLocalCurrentDate();
    const monthLabel = formatCalendarDate(month, locale, { month: "long", year: "numeric" });

    // ONE Tab stop in the grid: the to-do's own day while its month shows, else today, else the 1st.
    const inShown = (key: string) => dayjs(key).isSame(month, "month");
    const stopDay = inShown(currentDay)
        ? currentDay
        : inShown(today)
          ? today
          : month.format(DAY_FORMAT);

    const pick = (key: string) => {
        if (key === currentDay) return;
        onClose();
        onPick(key);
    };

    const navConfig: RovingConfig = {
        move: monthMove,
        groupOrder: "dom",
        activate: ({ item }) => pick(item),
        onOutside: ({ item }) => setMonth(dayjs(item).startOf("month")),
    };
    const { ref: gridRef } = useRovingNav(navConfig);

    // The focus starts on the stop (the current day): the dialog's own first focus lands on
    // its frame, so this runs a tick later.
    const gridEl = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (!open) return;
        const id = window.setTimeout(() => {
            gridEl.current?.querySelector<HTMLElement>(`[${ROVING_DEFAULT_ATTR}]`)?.focus();
        }, 50);
        return () => window.clearTimeout(id);
    }, [open]);

    const flip = { '[dir="rtl"] &': { transform: "scaleX(-1)" } } as const;
    const navButton = {
        color: "neutral",
        size: "sm",
        variant: "plain",
        sx: { borderRadius: g.radius.full, minWidth: 36, minHeight: 36 },
    } as const;

    return (
        <ModalFrame
            icon={<CalendarMonthRoundedIcon sx={{ color: g.accent.text }} />}
            open={open}
            size="sm"
            title={m.title}
            zIndex={layer}
            onClose={onClose}
        >
            <Box sx={{ alignItems: "center", display: "flex", mb: 1 }}>
                <IconButton
                    aria-label={m.previousMonth}
                    {...navButton}
                    onClick={() => setMonth((prev) => prev.subtract(1, "month"))}
                >
                    <ChevronLeftRoundedIcon sx={flip} />
                </IconButton>
                <Box
                    aria-live="polite"
                    sx={{
                        ...type("title-md"),
                        color: g.text.primary,
                        flex: 1,
                        textAlign: "center",
                    }}
                >
                    {monthLabel}
                </Box>
                <IconButton
                    aria-label={m.nextMonth}
                    {...navButton}
                    onClick={() => setMonth((prev) => prev.add(1, "month"))}
                >
                    <ChevronRightRoundedIcon sx={flip} />
                </IconButton>
            </Box>

            <Box
                ref={(el: HTMLDivElement | null) => {
                    gridEl.current = el;
                    gridRef(el);
                }}
                aria-label={monthLabel}
                role="grid"
            >
                <Box
                    sx={{
                        ...type("caption"),
                        color: g.text.tertiary,
                        display: "grid",
                        gridTemplateColumns: COLUMNS,
                        mb: 0.5,
                        textAlign: "center",
                    }}
                    aria-hidden
                >
                    {labels.map((label, i) => (
                        <Box key={i}>{label}</Box>
                    ))}
                </Box>
                {grid.map((week) => (
                    <Box
                        key={week[0].format(DAY_FORMAT)}
                        role="row"
                        sx={{ display: "grid", gridTemplateColumns: COLUMNS }}
                    >
                        {week.map((day) => {
                            const key = day.format(DAY_FORMAT);
                            const isCurrent = key === currentDay;
                            const isToday = key === today;
                            const inMonth = day.isSame(month, "month");
                            const name = formatCalendarDate(day, locale, {
                                weekday: "long",
                                month: "long",
                                day: "numeric",
                                year: "numeric",
                            });
                            const cell = (
                                <Clickable
                                    key={key}
                                    aria-current={isToday ? "date" : undefined}
                                    aria-label={isCurrent ? `${name}, ${m.currentDay}` : name}
                                    // Enter is the grid's (roving nav); Space is the cell's own.
                                    disabled={isCurrent}
                                    keys={[" "]}
                                    role="gridcell"
                                    tabIndex={-1}
                                    {...{
                                        [ROVING_GROUP_ATTR]: GROUP,
                                        [ROVING_ITEM_ATTR]: key,
                                        ...(key === stopDay ? { [ROVING_DEFAULT_ATTR]: "" } : {}),
                                    }}
                                    sx={{
                                        ...type("body-md"),
                                        alignItems: "center",
                                        // The whole column is the target; the mark is the circle.
                                        aspectRatio: "1",
                                        background: isCurrent ? g.accent.subtle : "transparent",
                                        border: "1.5px solid",
                                        borderColor: isToday
                                            ? g.accent.solid
                                            : isCurrent
                                              ? g.accent.border
                                              : "transparent",
                                        borderRadius: g.radius.full,
                                        borderStyle: isCurrent && !isToday ? "dashed" : "solid",
                                        color: isCurrent
                                            ? g.accent.text
                                            : inMonth
                                              ? g.text.primary
                                              : g.text.tertiary,
                                        cursor: isCurrent ? "default" : "pointer",
                                        display: "flex",
                                        fontWeight: isToday || isCurrent ? 600 : 400,
                                        justifyContent: "center",
                                        m: "1px",
                                        maxHeight: 44,
                                        maxWidth: 44,
                                        justifySelf: "center",
                                        width: "calc(100% - 2px)",
                                        touchAction: "manipulation",
                                        transition: `background-color ${g.motion.fast} ${g.ease}`,
                                        "&:hover": isCurrent ? undefined : { background: g.hover },
                                        "&:active": isCurrent
                                            ? undefined
                                            : { background: g.active },
                                        "&:focus": { outline: "none" },
                                        "&:focus-visible": focusRing,
                                    }}
                                    onActivate={() => pick(key)}
                                >
                                    {day.date()}
                                </Clickable>
                            );
                            return isCurrent || isToday ? (
                                <AppTooltip key={key} title={isCurrent ? m.currentDay : m.today}>
                                    {cell}
                                </AppTooltip>
                            ) : (
                                cell
                            );
                        })}
                    </Box>
                ))}
            </Box>
        </ModalFrame>
    );
};
