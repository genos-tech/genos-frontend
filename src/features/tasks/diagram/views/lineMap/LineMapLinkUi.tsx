// The pieces of linking two tasks on the wide Line map (MIP-3148): the handle beside a dot, the
// line being dragged, and the × on an arrow.
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, IconButton } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { PlainButton } from "../../../../../components/ui/PlainButton";
import { g, textScale, type } from "../../../../../theme/tokens";
import { labelWidth } from "../../utils/lineMapGeometry";

/** Half the size of the box that takes the press. */
export const HANDLE_R = 11;

/** The small dot beside a task's dot: drag it onto the task that waits on this one. */
export const LinkHandle = ({
    x,
    y,
    taskId,
    label,
    held,
    onPress,
    onEnter,
    onLeave,
}: {
    x: number;
    y: number;
    taskId: number;
    label: string;
    /** Pressed or carried: it grows, and its tooltip is out of the way. */
    held: boolean;
    onPress: (e: React.PointerEvent) => void;
    onEnter: () => void;
    onLeave: () => void;
}) => (
    <AppTooltip maxWidth={280} suppressed={held} title={label}>
        {/* Not a tab stop: the keyboard and the phone use "Add a task it waits on". */}
        <PlainButton
            aria-label={label}
            data-link-handle={taskId}
            // Not in `sx`: it changes with every pixel of a drag.
            style={{ left: x - HANDLE_R, top: y - HANDLE_R }}
            tabIndex={-1}
            sx={{
                position: "absolute",
                width: HANDLE_R * 2,
                height: HANDLE_R * 2,
                display: "grid",
                placeItems: "center",
                borderRadius: "50%",
                cursor: "crosshair",
                touchAction: "none",
                "&:hover > span": { transform: "scale(1.3)" },
                ...(held ? { "& > span": { transform: "scale(1.3)" } } : {}),
            }}
            onPointerDown={onPress}
            onPointerEnter={onEnter}
            onPointerLeave={onLeave}
        >
            <Box
                aria-hidden="true"
                component="span"
                sx={{
                    // It grows with the map it sits on (MIP-4117).
                    width: 10 * textScale(),
                    height: 10 * textScale(),
                    borderRadius: "50%",
                    background: g.accent.solid,
                    boxShadow: `0 0 0 2px ${g.surface.default}`,
                    transition: "transform 0.12s",
                    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                }}
            />
        </PlainButton>
    </AppTooltip>
);

/** The line from a task to the pointer, or onto the task under it, with what a drop would do. */
export const LinkPreview = ({
    from,
    to,
    refused,
    label,
    width,
    height,
    r,
}: {
    from: { x: number; y: number };
    /** The pointer, or the dot it is over (`snapped`). */
    to: { x: number; y: number; snapped: boolean };
    refused: boolean;
    label: string;
    width: number;
    height: number;
    /** The radius of a task's dot. */
    r: number;
}) => {
    const down = to.y >= from.y ? 1 : -1;
    const tip = to.snapped ? to.y - down * (r + 1) : to.y;
    const mid = from.y === to.y ? from.y - 34 : (from.y + tip) / 2;
    const color = refused ? g.danger.solid : g.accent.solid;
    const w = labelWidth(label) + 20;
    const cx = Math.max(w / 2 + 1, Math.min(to.x, width - w / 2 - 1));
    // Above the pointer and the title of the task under it; below on the first row.
    const cy = to.y - 60 > 0 ? to.y - 46 : Math.min(to.y + 30, height - 13);
    return (
        <g data-testid="line-map-link-preview" pointerEvents="none">
            <path
                d={`M${from.x},${from.y} C${from.x},${mid} ${to.x},${mid} ${to.x},${tip}`}
                fill="none"
                stroke={color}
                strokeDasharray={to.snapped && !refused ? undefined : "5 4"}
                strokeWidth={2.25}
            />
            <path
                d={`M${to.x},${tip} L${to.x - 4},${tip - down * 7} L${to.x + 4},${tip - down * 7} Z`}
                fill={color}
            />
            {to.snapped && (
                <circle
                    cx={to.x}
                    cy={to.y}
                    fill="none"
                    r={r + 5}
                    stroke={color}
                    strokeWidth={2.5}
                />
            )}
            <rect
                fill={g.surface.raised}
                height={24}
                rx={6}
                stroke={color}
                width={w}
                x={cx - w / 2}
                y={cy - 12}
            />
            <text
                data-testid="line-map-link-label"
                fill={refused ? g.danger.text : g.text.primary}
                fontSize={11.5}
                fontWeight={600}
                textAnchor="middle"
                x={cx}
                y={cy + 4}
            >
                {label}
            </text>
        </g>
    );
};

/** What shows on the arrow under the pointer: the × that removes the link, or, for a link set
 *  on a parent task, where to remove it. */
export const ArrowAction = ({
    x,
    y,
    tip,
    ariaLabel,
    onRemove,
    onEnter,
    onLeave,
}: {
    x: number;
    y: number;
    tip: string;
    ariaLabel: string;
    /** Absent when the link cannot be removed here. */
    onRemove?: () => void;
    onEnter: () => void;
    onLeave: () => void;
}) => (
    <Box
        data-testid="line-map-arrow-action"
        sx={{ position: "absolute", left: x, top: y, transform: "translate(-50%, -50%)" }}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
    >
        {onRemove ? (
            <AppTooltip maxWidth={280} title={tip}>
                <IconButton
                    aria-label={ariaLabel}
                    color="neutral"
                    size="sm"
                    tabIndex={-1}
                    variant="outlined"
                    sx={{
                        "--IconButton-size": "22px",
                        borderRadius: "50%",
                        background: g.surface.raised,
                        boxShadow: g.shadow.md,
                        "&:hover": { background: g.surface.raised, color: g.danger.text },
                    }}
                    onClick={onRemove}
                >
                    <CloseRoundedIcon sx={{ fontSize: 14 }} />
                </IconButton>
            </AppTooltip>
        ) : (
            <Box
                sx={{
                    ...type("body-xs"),
                    whiteSpace: "nowrap",
                    px: 1,
                    py: 0.25,
                    borderRadius: "sm",
                    border: `1px solid ${g.border.default}`,
                    background: g.surface.raised,
                    color: g.text.secondary,
                    boxShadow: g.shadow.md,
                }}
            >
                {tip}
            </Box>
        )}
    </Box>
);
