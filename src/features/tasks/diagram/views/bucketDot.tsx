import { Box } from "@mui/joy";

import { BUCKET_TONE } from "../../components/dashboard/capacityBuckets";
import { toneSolid } from "../../meta/taskTone";
import type { DueBucket } from "../../utils/taskWeight";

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
            background: toneSolid(BUCKET_TONE[bucket]).bg,
        }}
    />
);
