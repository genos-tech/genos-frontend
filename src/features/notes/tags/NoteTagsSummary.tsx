import { Box, Chip } from "@mui/joy";
import type { SxProps } from "@mui/joy/styles/types";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { g } from "../../../theme/tokens";
import { NoteTagProps } from "../../../types/notes";
import { NoteTagChip } from "./NoteTagChip";
import { useNoteRowTags } from "./noteTagsStore";

/**
 * A note's tags in a list row: the first one, and "+N" for the rest, never all of them. A row is
 * narrow and a note can carry ten; the header and the tag dialog are where they are all shown
 * (MIP-3276). The "+N" has the others' names as its tooltip.
 */
export const NoteTagsSummary = ({
    tags,
    limit = 1,
    sx,
}: {
    tags: readonly NoteTagProps[];
    /** How many chips show before "+N": one in a list row, three in the note header. */
    limit?: number;
    sx?: SxProps;
}) => {
    if (tags.length === 0) return null;
    const shown = tags.slice(0, Math.max(1, limit));
    const rest = tags.slice(shown.length);
    return (
        <Box
            component="span"
            data-note-row-tags=""
            sx={[
                {
                    alignItems: "center",
                    display: "inline-flex",
                    gap: 0.5,
                    // In a row's flex line the summary keeps its width and the text beside it
                    // gives way (`withNoteTags`), so the chip is not cut at the row's end. Only
                    // a row narrower than the summary itself shrinks the chip, by its label.
                    flexShrink: 0,
                    maxWidth: "100%",
                    minWidth: 0,
                    "& [data-note-tag]": { flexShrink: 1, minWidth: 0 },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {shown.map((tag) => (
                <NoteTagChip key={tag.tagId} tag={tag} />
            ))}
            {rest.length > 0 && (
                <AppTooltip size="sm" title={rest.map((tag) => tag.name).join(", ")}>
                    <Chip
                        data-note-tag-more=""
                        size="sm"
                        variant="soft"
                        sx={{
                            borderRadius: "5px",
                            color: g.text.secondary,
                            flexShrink: 0,
                            fontSize: "0.625rem",
                            fontWeight: 600,
                            "--Chip-paddingInline": "5px",
                            "--Chip-minHeight": "16px",
                        }}
                    >
                        +{rest.length}
                    </Chip>
                </AppTooltip>
            )}
        </Box>
    );
};

/** The summary of one note's tags, read from the store, for a list that has no tags of its own. */
export const NoteRowTags = ({
    noteType,
    noteId,
    sx,
}: {
    noteType: number;
    noteId: number;
    sx?: SxProps;
}) => <NoteTagsSummary sx={sx} tags={useNoteRowTags(noteType, noteId)} />;
