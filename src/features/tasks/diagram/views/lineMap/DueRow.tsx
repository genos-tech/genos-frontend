import { useState } from "react";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, type } from "../../../../../theme/tokens";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import { isoOfDay, type Ruler } from "../../utils/lineMapGeometry";
import type { WorkingDays } from "../../utils/workingDays";
import { RowRuler } from "./RowRuler";
import { rulerTrack } from "./rulerTrack";
import { DATE_ARROWS, type DotMoveApi } from "./useDotMove";

const ROW_H = 44;

/**
 * The due date on the narrow map, which has no date line (MIP-3178): one row that moves as a task
 * row does, by a held finger or Shift with an arrow.
 */
export const DueRow = ({
    taskId,
    day,
    rtl,
    mover,
    hintId,
    workingDays,
}: {
    /** The milestone's backing task, or the task at the root of the graph. */
    taskId: number;
    day: number;
    rtl: boolean;
    mover: DotMoveApi;
    hintId: string;
    /** The project's working days: the others are shaded on the ruler. */
    workingDays?: WorkingDays;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const [ruler, setRuler] = useState<Ruler | null>(null);
    const { move } = mover;
    const shown = isoOfDay(move?.day ?? day);
    const label = fmt(text.dueMark, { date: formatMonthDay(shown, locale) ?? shown });
    return (
        <Box ref={mover.keepStill} sx={{ position: "relative" }}>
            <Box
                aria-describedby={hintId}
                aria-keyshortcuts={DATE_ARROWS}
                component="button"
                title={text.dueDrag}
                type="button"
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    width: "100%",
                    height: ROW_H,
                    px: 2,
                    border: 0,
                    borderBottom: `1px solid ${g.border.subtle}`,
                    background: move ? g.accent.subtle : "transparent",
                    color: g.text.primary,
                    font: "inherit",
                    ...type("body-sm"),
                    fontWeight: 600,
                    textAlign: "start",
                    cursor: "ew-resize",
                    touchAction: "pan-y",
                    userSelect: "none",
                    WebkitTouchCallout: "none",
                    "&:focus-visible": { outline: `2px solid ${g.focus}`, outlineOffset: -2 },
                }}
                data-due-row
                onBlur={mover.onBlur}
                onKeyDown={(e: React.KeyboardEvent) => void mover.onKey(e, taskId, rtl)}
                onPointerDown={(e: React.PointerEvent) => {
                    const surface = e.currentTarget.parentElement;
                    if (surface)
                        mover.press(e, taskId, rulerTrack(surface, day, e.clientX, rtl, setRuler));
                }}
            >
                {/* The date line of the wide map, stood up. */}
                <Box
                    aria-hidden="true"
                    component="span"
                    sx={{ height: 20, borderInlineStart: `2px dashed ${g.text.primary}` }}
                />
                {label}
            </Box>
            {move && move.by !== "keys" && ruler && (
                <RowRuler
                    color={g.text.primary}
                    height={ROW_H}
                    move={move}
                    mover={mover}
                    rtl={rtl}
                    ruler={ruler}
                    text={label}
                    top={0}
                    workingDays={workingDays}
                />
            )}
        </Box>
    );
};

/** The start date of the same milestone or task on the narrow map: a tap opens the date picker. */
export const StartRow = ({ iso, onOpen }: { iso: string | null; onOpen: () => void }) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    return (
        <Box
            component="button"
            type="button"
            data-start-row
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                width: "100%",
                height: ROW_H,
                px: 2,
                border: 0,
                borderBottom: `1px solid ${g.border.subtle}`,
                background: "transparent",
                color: g.text.primary,
                font: "inherit",
                ...type("body-sm"),
                fontWeight: 600,
                textAlign: "start",
                cursor: "pointer",
                "&:focus-visible": { outline: `2px solid ${g.focus}`, outlineOffset: -2 },
            }}
            onClick={onOpen}
        >
            <Box
                aria-hidden="true"
                component="span"
                sx={{
                    width: 8,
                    height: 8,
                    flexShrink: 0,
                    borderRadius: "50%",
                    boxSizing: "border-box",
                    background: iso ? g.text.primary : "transparent",
                    border: iso ? 0 : `1.5px solid ${g.text.secondary}`,
                }}
            />
            {iso
                ? fmt(text.startMark, { date: formatMonthDay(iso, locale) ?? iso })
                : text.setStart}
        </Box>
    );
};
