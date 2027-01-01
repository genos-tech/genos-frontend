// The strip under a tidy report's line (MIP-4100): what happened, or what is asked, and the
// buttons. One look for a fix and for two tasks that are the same work.

import type { ReactNode } from "react";
import { Box, Typography } from "@mui/joy";

import { g, type } from "../../../theme/tokens";

export const FixBar = ({
    said,
    failed = false,
    live = false,
    children,
}: {
    said: string;
    failed?: boolean;
    /** The words are news (a result), not a label: a screen reader hears them. */
    live?: boolean;
    children?: ReactNode;
}) => (
    <Box
        data-tidy-bar=""
        sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            // With nothing said, the button stands under its line's own sentence.
            justifyContent: said ? "flex-end" : "flex-start",
            columnGap: 1,
            px: 1,
            pb: 0.5,
            minHeight: { xs: 40, sm: 32 },
        }}
    >
        {said !== "" && (
            <Typography
                role={failed ? "alert" : live ? "status" : undefined}
                sx={{
                    ...type("body-xs"),
                    color: failed ? g.danger.text : g.text.secondary,
                    flex: "1 1 160px",
                    minWidth: 0,
                    overflowWrap: "anywhere",
                }}
            >
                {said}
            </Typography>
        )}
        <Box
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.5,
                minWidth: 0,
                maxWidth: "100%",
            }}
        >
            {children}
        </Box>
    </Box>
);
