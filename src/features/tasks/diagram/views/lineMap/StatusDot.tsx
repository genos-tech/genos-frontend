// The marks of the Line map (MIP-3159): the status dots, the finish flag, and both for the key.
import { g } from "../../../../../theme/tokens";
import { LATE_COLOR, lineDash, lineOpacity, LOOK_COLOR, type TaskLook } from "./statusLook";

type DotProps = {
    cx: number;
    cy: number;
    r: number;
    look: TaskLook;
    late?: boolean;
    /** The date is an estimate. */
    dashed?: boolean;
};

/** ○ not started, ◐ in progress, ⏸ waiting, ✓ done, ! late. */
export const StatusDot = ({ cx, cy, r, look, late = false, dashed = false }: DotProps) => {
    const color = late ? LATE_COLOR : LOOK_COLOR[look];
    const done = look === "done";
    const bar = r * 0.28;
    return (
        <g data-look={late ? "late" : look}>
            <circle
                cx={cx}
                cy={cy}
                fill={done ? color : g.surface.default}
                r={r}
                stroke={color}
                strokeDasharray={dashed ? `${r * 0.43} ${r * 0.3}` : undefined}
                strokeWidth={r * 0.32}
            />
            {late ? (
                <g fill={g.danger.text}>
                    <rect
                        height={r * 0.72}
                        rx={bar / 2}
                        width={r * 0.28}
                        x={cx - r * 0.14}
                        y={cy - r * 0.6}
                    />
                    <circle cx={cx} cy={cy + r * 0.46} r={r * 0.17} />
                </g>
            ) : look === "doing" ? (
                <path
                    d={`M${cx},${cy - r * 0.84} A${r * 0.84},${r * 0.84} 0 0 0 ${cx},${cy + r * 0.84} Z`}
                    fill={color}
                />
            ) : look === "waiting" ? (
                // The text amber: the ring's own is too pale on white for a mark this thin.
                <g fill={g.warning.text}>
                    {[-1, 1].map((side) => (
                        <rect
                            key={side}
                            height={r * 0.92}
                            width={bar}
                            x={cx + side * r * 0.28 - bar / 2}
                            y={cy - r * 0.46}
                        />
                    ))}
                </g>
            ) : done ? (
                <path
                    d={`M${cx - r * 0.42},${cy + r * 0.04} l${r * 0.3},${r * 0.32} l${r * 0.55},${-r * 0.62}`}
                    fill="none"
                    stroke={g.surface.default}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={r * 0.26}
                />
            ) : null}
        </g>
    );
};

/** The finish flag: stands after the task that sets the end date. `dir` is the way time runs. */
export const FinishFlag = ({ x, y, dir = 1 }: { x: number; y: number; dir?: 1 | -1 }) => (
    <g data-testid="finish-flag" pointerEvents="none">
        <path
            d={`M${x},${y + 10} V${y - 4} l${dir * 9},4 l${-dir * 9},4`}
            fill={g.text.primary}
            paintOrder="stroke"
            stroke={g.surface.default}
            strokeLinejoin="round"
            strokeWidth={3}
        />
        <line
            stroke={g.text.primary}
            strokeLinecap="round"
            strokeWidth={1.75}
            x1={x}
            x2={x}
            y1={y - 4}
            y2={y + 10}
        />
    </g>
);

/** A status in the key: its line running into its dot, the way time runs. */
export const StatusKey = ({
    look,
    late = false,
    rtl = false,
}: {
    look: TaskLook;
    late?: boolean;
    rtl?: boolean;
}) => (
    <svg data-key={late ? "late" : look} height="16" viewBox="0 0 32 16" width="32">
        <line
            opacity={late ? 1 : lineOpacity(look)}
            stroke={late ? LATE_COLOR : LOOK_COLOR[look]}
            strokeDasharray={late ? undefined : lineDash(look, 4)}
            strokeLinecap="round"
            strokeWidth={4}
            x1={rtl ? 30 : 2}
            x2={rtl ? 12 : 20}
            y1={8}
            y2={8}
        />
        <StatusDot cx={rtl ? 8 : 24} cy={8} late={late} look={look} r={6.5} />
    </svg>
);

/** A status on its own, beside words. */
export const StatusIcon = ({ look, late = false }: { look: TaskLook; late?: boolean }) => (
    <svg aria-hidden="true" height="14" style={{ flexShrink: 0 }} viewBox="0 0 14 14" width="14">
        <StatusDot cx={7} cy={7} late={late} look={look} r={5.75} />
    </svg>
);

export const FlagIcon = () => (
    <svg aria-hidden="true" height="16" style={{ flexShrink: 0 }} viewBox="0 0 12 16" width="12">
        <FinishFlag x={2} y={5} />
    </svg>
);
