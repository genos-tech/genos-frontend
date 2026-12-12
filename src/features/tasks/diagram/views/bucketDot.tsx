import { Box } from "@mui/joy";

import type { DueBucket } from "../../utils/taskWeight";
import { dueFill } from "./dueColors";

/** The colour of a due window, beside its name. */
export const BucketDot = ({ bucket }: { bucket: DueBucket }) => (
    <Box
        aria-hidden="true"
        component="span"
        sx={{
            width: 8,
            height: 8,
            flexShrink: 0,
            borderRadius: "50%",
            ...dueFill(bucket),
        }}
    />
);
