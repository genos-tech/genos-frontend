import SellOutlinedIcon from "@mui/icons-material/SellOutlined";
import { Button } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useTranslation } from "../../../i18n";
import { UserProps } from "../../../types/admin";
import { NoteTagChip } from "./NoteTagChip";
import { useNoteTags } from "./noteTagsStore";

interface Props {
    myself: UserProps;
    noteType: number;
    noteId: number;
    /** Opens the tag dialog. Absent for a reader: the chips show and nothing edits. */
    onEdit?: () => void;
}

/**
 * The note's tags in its header (MIP-3276): the chips it carries, and a button that opens the
 * tag dialog (the header owns the dialog, which the ⋮ menu opens too on a phone). A note with no
 * tags and no right to add one shows nothing at all.
 */
export const NoteTagsControl = ({ myself, noteType, noteId, onEdit }: Props) => {
    const { t } = useTranslation();
    const noteTags = useNoteTags(myself);
    const tags = noteTags.tagsOf(noteType, noteId);

    if (!onEdit && tags.length === 0) return null;

    // No wrapper: the chips and the button are items of the header's action strip, like its other
    // buttons (the strip's shrink and scroll rules apply to each).
    return (
        <>
            {tags.map((tag) => (
                <NoteTagChip key={tag.tagId} tag={tag} />
            ))}
            {onEdit && (
                <AppTooltip size="sm" title={t.notes.tags.title}>
                    <Button
                        aria-label={t.notes.tags.ariaLabel}
                        color="neutral"
                        size="sm"
                        startDecorator={<SellOutlinedIcon sx={{ fontSize: 16 }} />}
                        sx={{ px: tags.length ? 0.75 : 1, flexShrink: 0 }}
                        variant="plain"
                        onClick={onEdit}
                    >
                        {tags.length ? null : t.notes.tags.add}
                    </Button>
                </AppTooltip>
            )}
        </>
    );
};
