import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import { Box, Chip, IconButton } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useTranslation } from "../../../i18n";
import { NoteTagWithUsage } from "../../../types/notes";
import { folderTagChipSx } from "../team-notes/modals/modalTeamFolderTagsHelpers";

/**
 * The notes sidebar's tag filter (MIP-3276): one toggle chip per tag that some note carries (and
 * any that is picked, so it can be unpicked). Nothing shows while no note has a tag, so a team
 * that does not use them sees the sidebar it had.
 *
 * Each toggle is a wrapper around a presentational Chip, never a Chip with `onClick`: that paints
 * a ChipAction over the root and loses the tag colour.
 */
export const NoteTagFilterRow = ({
    tags,
    selected,
    onToggle,
    onClear,
}: {
    tags: readonly NoteTagWithUsage[];
    selected: readonly number[];
    onToggle: (tagId: number) => void;
    onClear: () => void;
}) => {
    const { t } = useTranslation();
    const shown = tags.filter((tag) => tag.noteCount > 0 || selected.includes(tag.tagId));
    if (shown.length === 0) return null;
    return (
        <Box
            aria-label={t.notes.tags.filterBy}
            data-note-tag-filter=""
            role="group"
            sx={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: 0.5, minWidth: 0 }}
        >
            {shown.map((tag) => {
                const on = selected.includes(tag.tagId);
                return (
                    <Box
                        key={tag.tagId}
                        aria-pressed={on}
                        data-note-tag-toggle={tag.name}
                        role="button"
                        sx={{ cursor: "pointer", display: "flex", minWidth: 0 }}
                        tabIndex={0}
                        onClick={() => onToggle(tag.tagId)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onToggle(tag.tagId);
                            }
                        }}
                    >
                        <Chip
                            size="sm"
                            sx={{ ...folderTagChipSx(tag, "sm"), opacity: on ? 1 : 0.5 }}
                            variant="solid"
                            startDecorator={
                                on ? <CheckRoundedIcon sx={{ fontSize: 12 }} /> : undefined
                            }
                        >
                            {tag.name}
                        </Chip>
                    </Box>
                );
            })}
            {selected.length > 0 && (
                <AppTooltip size="sm" title={t.notes.tags.filterClear}>
                    <IconButton
                        aria-label={t.notes.tags.filterClear}
                        size="sm"
                        sx={{ minWidth: 20, minHeight: 20, "--IconButton-size": "20px" }}
                        variant="plain"
                        onClick={onClear}
                    >
                        <ClearRoundedIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                </AppTooltip>
            )}
        </Box>
    );
};
