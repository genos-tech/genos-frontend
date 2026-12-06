import { Box, Typography } from "@mui/joy";

import { g } from "../../../theme/tokens";

/** The two lines of a radio card: a title, then what choosing it does. Joy renders a Radio's label
 *  inside a span, so the lines are spans set to block (a div there collapses them onto one line). */
export const RadioCardText = ({ title, body }: { title: string; body: string }) => (
    <Box component="span" sx={{ display: "block" }}>
        <Typography
            component="span"
            level="title-sm"
            sx={{ display: "block", color: g.text.primary }}
        >
            {title}
        </Typography>
        <Typography
            component="span"
            level="body-xs"
            sx={{ display: "block", color: g.text.secondary }}
        >
            {body}
        </Typography>
    </Box>
);
