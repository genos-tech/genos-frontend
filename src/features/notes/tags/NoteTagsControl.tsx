import { UserProps } from "../../../types/admin";
import { useNoteTags } from "./noteTagsStore";
import { NoteTagsSummary } from "./NoteTagsSummary";

/** Chips the header shows before "+N" (the rest are named in its tooltip). */
export const HEADER_TAG_LIMIT = 3;

// The header strip keeps its controls at full size (`& > * { flexShrink: 0 }`), so this group opts
// back in: it is the one item that gives way, chips first (they truncate), then to nothing, and
// never the breadcrumb, Close or ⋮ (MIP-3299). `&&` beats the strip's child rule.
const GROUP_SX = { "&&": { flexShrink: 1, minWidth: 0 } };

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
 * At most `HEADER_TAG_LIMIT` chips and "+N" for the rest, so ten tags cannot push the strip's other
 * controls out of view. The group is one item of the header's action strip.
 */
export const NoteTagsControl = ({ myself, noteType, noteId }: Props) => {
    const noteTags = useNoteTags(myself);
    const tags = noteTags.tagsOf(noteType, noteId);

    return <NoteTagsSummary limit={HEADER_TAG_LIMIT} sx={GROUP_SX} tags={tags} />;
};
