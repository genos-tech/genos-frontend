import { folderTagChipSx } from "../team-notes/modals/modalTeamFolderTagsHelpers";

/**
 * The look of a note tag chip, everywhere one is drawn (header, list, dialog, filter menu): the
 * folder-tag chip, whose text colour is chosen by contrast against the fill, so the 10 px label
 * reaches 4.5:1 on any palette colour (MIP-3300, MIP-3308). The stored `textColor` is not read and
 * not changed.
 */
export const noteTagChipSx = (
    tag: { color?: string | null; textColor?: string | null },
    size: "sm" | "md" = "sm"
) => folderTagChipSx({ color: tag.color ?? null }, size);
