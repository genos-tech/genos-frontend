import { Box } from "@mui/joy";

import { g } from "../../../../theme/tokens";
import { BUCKET_TONE } from "../../components/dashboard/capacityBuckets";
import { toneSolid } from "../../meta/taskTone";
import type { DueBucket } from "../../utils/taskWeight";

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
    const color = toneSolid(BUCKET_TONE[bucket]).bg;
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
                    ...(guessed ? { border: `1.5px dashed ${color}` } : { background: color }),
                }}
            />
        </Box>
    );
};
