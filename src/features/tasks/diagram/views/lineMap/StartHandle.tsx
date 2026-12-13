import { g } from "../../../../../theme/tokens";
import { START_CLEAR_PX, START_R } from "../../utils/lineMapGeometry";
import { DATE_ARROWS } from "./useDotMove";

/** Wide enough to take, narrow enough to leave the task's dot its own. */
const HIT_R = START_CLEAR_PX - 8;
/**
 * The start of a task's (or milestone's) line (MIP-3227): a filled dot where a start date is
 * set, a hollow one where Genos estimates it. Dragged, or moved with Shift and an arrow, it sets
 * the start date as the dot at the other end sets the due date. Without `onPress` it only shows.
 */
export const StartHandle = ({
    taskId,
    x,
    y,
    saved,
    tip,
    label,
    hintId,
    tabIndex = 0,
    reach = HIT_R,
    onPress,
    onKeyDown,
    onBlur,
}: {
    taskId: number;
    x: number;
    y: number;
    saved: boolean;
    /** What a drag does, on hover. */
    tip: string;
    label: string;
    hintId: string;
    tabIndex?: number;
    /** How far from its centre it can be taken: more where no task's dot is close. */
    reach?: number;
    onPress?: (e: React.PointerEvent) => void;
    onKeyDown?: (e: React.KeyboardEvent) => void;
    onBlur?: () => void;
}) => {
    const dot = (
        <circle
            className="start-dot"
            cx={x}
            cy={y}
            fill={saved ? g.text.primary : g.surface.default}
            r={saved ? START_R : START_R - 0.5}
            stroke={saved ? g.surface.default : g.text.secondary}
            strokeWidth={1.5}
        />
    );
    const data = { "data-start": taskId, "data-saved": saved ? "true" : "false" };
    if (!onPress) return <g {...data}>{dot}</g>;
    return (
        <g
            {...data}
            aria-describedby={hintId}
            aria-keyshortcuts={DATE_ARROWS}
            aria-label={label}
            cursor="ew-resize"
            data-start-handle={taskId}
            role="button"
            tabIndex={tabIndex}
            onBlur={onBlur}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={onKeyDown}
            onPointerDown={onPress}
        >
            <title>{tip}</title>
            <circle className="start-hit" cx={x} cy={y} fill="transparent" r={reach} />
            {dot}
        </g>
    );
};
