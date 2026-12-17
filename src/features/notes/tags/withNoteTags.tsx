import { ReactNode } from "react";
import { Box } from "@mui/joy";

import { NoteTagProps } from "../../../types/notes";
import { NoteTagsSummary } from "./NoteTagsSummary";

/**
 * A row's second line with the note's tags after "where it lives". With no tags it is the line
 * untouched.
 */
export const withNoteTags = (
    line: ReactNode,
    tags: readonly NoteTagProps[] | undefined
): ReactNode => {
    if (!tags || tags.length === 0) return line;
    return (
        <Box
            component="span"
            sx={{ alignItems: "center", display: "flex", gap: 0.75, minWidth: 0 }}
        >
            {line ? (
                <Box
                    component="span"
                    sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
                >
                    {line}
                </Box>
            ) : null}
            <NoteTagsSummary tags={tags} />
        </Box>
    );
};
