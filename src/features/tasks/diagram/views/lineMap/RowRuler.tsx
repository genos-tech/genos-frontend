import { Box } from "@mui/joy";

import { g, textScale, type } from "../../../../../theme/tokens";
import {
    labelWidth,
    RULER_DAY_PX,
    rulerDay,
    rulerX,
    type Ruler,
} from "../../utils/lineMapGeometry";
import { isWorkingDay, type WorkingDays } from "../../utils/workingDays";
import { useDotAt, type DotMove, type DotMoveApi } from "./useDotMove";

const R = 9;
const CHIP_H = 26;

type Props = {
    ruler: Ruler;
    move: DotMove;
    mover: DotMoveApi;
    rtl: boolean;
    top: number;
    height: number;
    /** The colour of the task's dot. */
    color: string;
    /** The new date, over the finger. */
    text: string;
    /** The project's working days: the others are shaded. */
    workingDays?: WorkingDays;
};

/**
 * The phone list has no time axis, so a held row turns into a ruler of days: the dot travels
 * along it under the finger and the ring marks the day it lands on. The date stands above the
 * row, clear of the finger.
 */
export const RowRuler = ({
    ruler,
    move,
    mover,
    rtl,
    top,
    height,
    color,
    text,
    workingDays,
}: Props) => {
    const at = useDotAt(mover);
    const chipH = CHIP_H * textScale();
    // The days stand `RULER_DAY_PX` apart at any text size, so their numbers stop growing where two
    // digits would meet the next ones.
    const dayFont = Math.min(11 * textScale(), 17);
    const x = (day: number) => rulerX(ruler, day, rtl);
    const y = height - 22;
    const ends = [rulerDay(ruler, 0, rtl), rulerDay(ruler, ruler.width, rtl)];
    const first = Math.floor(Math.min(...ends));
    const days = Array.from(
        { length: Math.ceil(Math.max(...ends)) - first + 1 },
        (_, i) => first + i
    );
    const dotX = x(at ?? move.day);
    const half = (labelWidth(text) * textScale()) / 2 + 12;
    const chipX = Math.max(half, Math.min(dotX, ruler.width - half));
    return (
        <>
            <Box
                aria-hidden="true"
                component="svg"
                data-testid="line-map-ruler"
                style={{ top, width: ruler.width, height }}
                sx={{
                    position: "absolute",
                    left: 0,
                    zIndex: 1,
                    display: "block",
                    pointerEvents: "none",
                    background: g.surface.raised,
                    boxShadow: g.shadow.md,
                    "& text": { fontFamily: "inherit" },
                }}
            >
                {days.map((d) => (
                    <g key={d}>
                        {!isWorkingDay(d, workingDays) && (
                            <rect
                                fill={g.hover}
                                height={height}
                                width={RULER_DAY_PX}
                                x={x(d) - RULER_DAY_PX / 2}
                                y={0}
                            />
                        )}
                        <text
                            fill={d === move.day ? g.accent.text : g.text.secondary}
                            fontSize={dayFont}
                            fontWeight={d === move.day ? 600 : 400}
                            textAnchor="middle"
                            x={x(d)}
                            y={18}
                        >
                            {new Date(d * 86_400_000).getUTCDate()}
                        </text>
                    </g>
                ))}
                <line stroke={g.border.strong} strokeWidth={2} x2={ruler.width} y1={y} y2={y} />
                {move.day !== move.from && (
                    <circle
                        cx={x(move.from)}
                        cy={y}
                        fill={g.surface.raised}
                        r={R - 2}
                        stroke={g.text.tertiary}
                        strokeDasharray="2 2"
                        strokeWidth={1.5}
                    />
                )}
                <line
                    stroke={g.accent.solid}
                    strokeWidth={1.5}
                    x1={x(move.day)}
                    x2={x(move.day)}
                    y1={22}
                    y2={y}
                />
                <circle
                    cx={x(move.day)}
                    cy={y}
                    data-testid="line-map-landing"
                    fill={g.accent.solid}
                    fillOpacity={0.16}
                    r={R + 5}
                    stroke={g.accent.solid}
                    strokeWidth={2}
                />
                <circle
                    cx={dotX}
                    cy={y}
                    data-testid="line-map-held"
                    fill={g.surface.default}
                    r={R}
                    stroke={color}
                    strokeWidth={3}
                />
            </Box>
            <Box
                data-testid="line-map-move"
                // The first row has no room above it: its date stands below.
                style={{
                    top: top >= chipH + 4 ? top - chipH - 4 : top + height + 4,
                    left: chipX,
                }}
                sx={{
                    ...type("body-sm"),
                    position: "absolute",
                    zIndex: 2,
                    transform: "translateX(-50%)",
                    height: chipH,
                    display: "flex",
                    alignItems: "center",
                    px: 1,
                    borderRadius: "sm",
                    border: `1px solid ${g.accent.solid}`,
                    background: g.surface.raised,
                    boxShadow: g.shadow.md,
                    color: g.text.primary,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    pointerEvents: "none",
                }}
            >
                {text}
            </Box>
        </>
    );
};
