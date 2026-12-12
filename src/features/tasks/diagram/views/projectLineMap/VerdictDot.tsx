import { g } from "../../../../../theme/tokens";
import type { MilestoneVerdict } from "../../utils/milestoneVerdict";
import { StatusDot } from "../lineMap/StatusDot";
import { EDGE } from "../verdictColors";

/**
 * A milestone's dot: late and waiting look as they do on a milestone's own Line map, so the two
 * red verdicts (late, will miss its date) are told apart by shape. The rest is a plain ring.
 */
export const VerdictDot = ({
    cx,
    cy,
    r,
    verdict,
    dashed = false,
}: {
    cx: number;
    cy: number;
    r: number;
    verdict: MilestoneVerdict;
    /** Its date is the end of its sprint. */
    dashed?: boolean;
}) => (
    <g data-verdict={verdict}>
        {verdict === "late" || verdict === "wait" ? (
            <StatusDot
                cx={cx}
                cy={cy}
                dashed={dashed}
                late={verdict === "late"}
                look="waiting"
                r={r}
            />
        ) : (
            <circle
                cx={cx}
                cy={cy}
                fill={g.surface.default}
                r={r}
                stroke={EDGE[verdict]}
                strokeDasharray={dashed ? "3 2" : undefined}
                strokeWidth={r * 0.42}
            />
        )}
    </g>
);
