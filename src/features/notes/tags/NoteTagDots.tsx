import { Box } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { g } from "../../../theme/tokens";
import { NoteTagProps } from "../../../types/notes";
import { DEFAULT_COLOR } from "../team-notes/modals/modalTeamFolderTagsHelpers";

/** Most dots a tree row shows; the rest are "+N". */
export const NOTE_TAG_DOTS_MAX = 3;

/**
 * A note's tags on a folder-tree row, as small dots of the tags' colours (MIP-3291). The tree is
 * the narrowest list and the longest, so a named chip per row is too much: the colour says "this
 * note has tags" and which, and the names are the tooltip (long-press on touch). At most three
 * dots and a "+N", so the row never grows. Presentational: a press on it is the row's press.
 */
export const NoteTagDots = ({ tags }: { tags: readonly NoteTagProps[] }) => {
    if (tags.length === 0) return null;
    const shown = tags.slice(0, NOTE_TAG_DOTS_MAX);
    const rest = tags.length - shown.length;
    const names = tags.map((tag) => tag.name).join(", ");
    return (
        <AppTooltip size="sm" title={names}>
            <Box
                aria-label={names}
                component="span"
                data-note-row-tags=""
                role="img"
                sx={{
                    alignItems: "center",
                    display: "inline-flex",
                    flexShrink: 0,
                    gap: "3px",
                    // Space before the HTML chip or unread dot, none when the dots end the row.
                    "&:not(:last-child)": { mr: 0.75 },
                }}
            >
                {shown.map((tag) => (
                    <Box
                        key={tag.tagId}
                        component="span"
                        data-note-tag-dot={tag.name}
                        sx={{
                            // A thin ring keeps a pale dot visible on a light row and a dark one on a dark row.
                            border: "1px solid",
                            borderColor: g.border.strong,
                            borderRadius: g.radius.full,
                            boxSizing: "border-box",
                            background: tag.color ?? DEFAULT_COLOR,
                            flexShrink: 0,
                            height: 8,
                            width: 8,
                        }}
                    />
                ))}
                {rest > 0 && (
                    <Box
                        component="span"
                        data-note-tag-more=""
                        sx={{
                            color: g.text.tertiary,
                            fontSize: "0.625rem",
                            fontWeight: 600,
                            lineHeight: 1,
                            ml: "1px",
                        }}
                    >
                        +{rest}
                    </Box>
                )}
            </Box>
        </AppTooltip>
    );
};
