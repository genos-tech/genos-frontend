import { Box } from "@mui/joy";

import { g } from "../../../../theme/tokens";
import type { DueBucket } from "../../utils/taskWeight";
import { DUE_COLOR, dueFill } from "./dueColors";

type Props = {
    points: number;
    /** The points of a full bar. */
    max: number;
    bucket: DueBucket;
    /** Nobody set it (no effort level): drawn as an outline. */
    guessed?: boolean;
};

/** The small bar of a Workload row: how big the row's work is, in the colour of its due date. */
export const PointsBar = ({ points, max, bucket, guessed = false }: Props) => {
    // The outline of a guess is never the faintest grey: a dashed line needs more to be seen.
    const outline = DUE_COLOR[bucket === "later" ? "none" : bucket];
    return (
        <Box
            aria-hidden="true"
            component="span"
            data-guessed={guessed || undefined}
            data-points-bar={points}
            sx={{
                width: 72,
                height: 8,
                flexShrink: 0,
                display: "flex",
                borderRadius: g.radius.full,
                background: g.border.subtle,
                overflow: "hidden",
            }}
        >
            <Box
                component="span"
                sx={{
                    boxSizing: "border-box",
                    width: `${(points / Math.max(1, max)) * 100}%`,
                    minWidth: 2,
                    borderRadius: guessed ? g.radius.full : undefined,
                    ...(guessed ? { border: `1.5px dashed ${outline}` } : dueFill(bucket)),
                }}
            />
        </Box>
    );
};
