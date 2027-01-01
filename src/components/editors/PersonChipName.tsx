import { Typography } from "@mui/joy";

import type { MentionPalette } from "./mentionPalettes";

/** The words inside a person's chip, in a note or a message. */
export const PersonChipName = ({ name, palette }: { name: string; palette: MentionPalette }) => (
    <Typography fontWeight={"bold"} level="body-sm" sx={{ color: palette.text }}>
        @{name}
    </Typography>
);
