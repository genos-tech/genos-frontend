import { Chip } from "@mui/joy";

import { NoteTagProps } from "../../../types/notes";
import { folderTagChipSx } from "../team-notes/modals/modalTeamFolderTagsHelpers";

/**
 * One tag as a coloured chip: the look of a project label and a folder tag. Presentational on
 * purpose (no `onClick`): a Joy Chip with a handler paints a ChipAction over its root and loses
 * the tag colour, so a caller that needs a click wraps it.
 */
export const NoteTagChip = ({
    tag,
    size = "sm",
}: {
    tag: Pick<NoteTagProps, "name" | "color" | "textColor">;
    size?: "sm" | "md";
}) => (
    <Chip data-note-tag={tag.name} size="sm" sx={folderTagChipSx(tag, size)} variant="solid">
        {tag.name}
    </Chip>
);
