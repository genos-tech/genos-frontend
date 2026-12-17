import { UserProps } from "../../../types/admin";
import { NoteTagChip } from "./NoteTagChip";
import { useNoteTags } from "./noteTagsStore";

interface Props {
    myself: UserProps;
    noteType: number;
    noteId: number;
}

/**
 * The note's tags in its header (MIP-3276): the chips it carries, and nothing else. Adding or
 * taking one off is the ⋮ menu's "Add tag", which opens the tag dialog; the header keeps no button
 * of its own for it. A note with no tags shows nothing at all.
 *
 * No wrapper: the chips are items of the header's action strip, like its buttons (the strip's
 * shrink and scroll rules apply to each).
 */
export const NoteTagsControl = ({ myself, noteType, noteId }: Props) => {
    const noteTags = useNoteTags(myself);
    const tags = noteTags.tagsOf(noteType, noteId);

    return (
        <>
            {tags.map((tag) => (
                <NoteTagChip key={tag.tagId} tag={tag} />
            ))}
        </>
    );
};
