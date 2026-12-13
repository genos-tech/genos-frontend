import { g } from "../../../../../theme/tokens";
import { AXIS_HEIGHT, labelWidth } from "../../utils/lineMapGeometry";
import { DATE_ARROWS } from "./useDotMove";

type Press = (e: React.PointerEvent) => void;

/**
 * The due date's words over the map: focused, pressed and dragged like a dot (MIP-3178). Drawn
 * among the dates, which stay at the top while the map scrolls. The start date of the same
 * milestone or task has its own (MIP-3227, `kind="start"`).
 */
export const DueLabel = ({
    kind = "due",
    text,
    x,
    moving,
    editable,
    tip,
    hintId,
    onPress,
    onKeyDown,
    onBlur,
}: {
    kind?: "due" | "start";
    text: string;
    x: number;
    /** It is being dragged or moved by the keys: the words stand in a chip. */
    moving: boolean;
    editable: boolean;
    /** What a drag does, on hover. */
    tip: string;
    hintId: string;
    onPress: Press;
    onKeyDown: (e: React.KeyboardEvent) => void;
    onBlur: () => void;
}) => {
    const w = labelWidth(text) + 14;
    const words = (
        <text
            data-testid={`${kind}-mark-label`}
            fill={g.text.primary}
            fontSize={10.5}
            fontWeight={600}
            textAnchor="middle"
            x={x}
            y={11}
        >
            {text}
        </text>
    );
    if (!editable) return <g aria-hidden="true">{words}</g>;
    return (
        <g
            aria-describedby={hintId}
            aria-keyshortcuts={DATE_ARROWS}
            aria-label={text}
            cursor="ew-resize"
            role="button"
            tabIndex={0}
            {...{ [`data-${kind}-handle`]: true }}
            onBlur={onBlur}
            onKeyDown={onKeyDown}
            onPointerDown={onPress}
        >
            <title>{tip}</title>
            <rect
                className="due-box"
                fill="transparent"
                height={16}
                rx={5}
                stroke={moving ? g.accent.solid : "transparent"}
                strokeWidth={1.5}
                width={w}
                x={x - w / 2}
                y={0}
            />
            {words}
        </g>
    );
};

/** What a pointer takes hold of along the line itself, with a knob that says it moves. */
export const DueGrip = ({
    kind = "due",
    hollow = false,
    x,
    height,
    tip,
    onPress,
}: {
    kind?: "due" | "start";
    /** The date is an estimate: the knob is a ring, and no line stands under it. */
    hollow?: boolean;
    x: number;
    height: number;
    tip: string;
    onPress: Press;
}) => (
    <g
        aria-hidden="true"
        cursor="ew-resize"
        {...{ [`data-${kind}-grip`]: true }}
        onPointerDown={onPress}
    >
        <title>{tip}</title>
        <line
            pointerEvents="stroke"
            stroke="transparent"
            strokeWidth={16}
            x1={x}
            x2={x}
            y1={AXIS_HEIGHT - 2}
            y2={hollow ? AXIS_HEIGHT + 12 : height}
        />
        <circle
            cx={x}
            cy={AXIS_HEIGHT + 3}
            fill={hollow ? g.surface.default : g.text.primary}
            r={hollow ? 4 : 4.5}
            stroke={hollow ? g.text.secondary : undefined}
            strokeWidth={hollow ? 1.5 : undefined}
        />
    </g>
);
