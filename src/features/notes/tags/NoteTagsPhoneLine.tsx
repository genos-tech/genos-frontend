import { useState } from "react";
import { Box, Chip } from "@mui/joy";

import { useIsMobile } from "../../../hooks/common/useIsMobile";
import { NoteManagementState } from "../../../hooks/notes/useNoteManagement";
import { useTranslation } from "../../../i18n";
import { UserProps } from "../../../types/admin";
import { getMyNoteRoleId, NOTE_ROLE_VIEWER } from "../common/utils/noteRoles";
import { isPersonalNoteBucket } from "../common/utils/noteTypeAlias";
import { isTeamFolderViewer } from "../common/utils/teamFolderRole";
import { ModalNoteTags } from "./ModalNoteTags";
import { NoteTagChip } from "./NoteTagChip";
import { useNoteTags } from "./noteTagsStore";

/** Chips shown on the line; the rest collapse into "+N". */
export const PHONE_TAG_CHIPS = 2;

interface Props {
    myself: UserProps;
    noteType: number;
    useNM: NoteManagementState;
}

/**
 * A phone shows none of a note's tags in the header strip (it has no room), so a tagged note
 * looked untagged (MIP-3302). One line under the header instead: at most two chips and "+N";
 * a tap opens the tag dialog. A note with no tags shows nothing, as on a desktop. Desktop keeps
 * the chips in the header, so this renders only on a phone.
 */
export const NoteTagsPhoneLine = ({ myself, noteType, useNM }: Props) => {
    const isMobile = useIsMobile();
    const { t } = useTranslation();
    const noteTags = useNoteTags(myself);
    const [open, setOpen] = useState(false);
    // The note this header serves, resolved as NoteHeaderActions does.
    const activeNote = isPersonalNoteBucket(noteType)
        ? useNM.currentMyNote
        : noteType === 2
          ? useNM.currentTaskNote
          : null;
    const noteId = activeNote?.noteId ?? null;
    if (!isMobile || noteId == null) return null;
    const tags = noteTags.tagsOf(noteType, noteId);
    if (tags.length === 0) return null;

    const readOnly = isPersonalNoteBucket(noteType) && isTeamFolderViewer(useNM, noteId);
    const canEdit =
        !readOnly && getMyNoteRoleId(useNM.currentNoteMembers, myself.userId) !== NOTE_ROLE_VIEWER;
    const shown = tags.slice(0, PHONE_TAG_CHIPS);
    const more = tags.length - shown.length;
    const label = `${t.notes.tags.ariaLabel}: ${tags.map((tg) => tg.name).join(", ")}`;

    return (
        <>
            <Box
                aria-label={label}
                role={canEdit ? "button" : undefined}
                tabIndex={canEdit ? 0 : undefined}
                sx={{
                    alignItems: "center",
                    display: "flex",
                    gap: 0.5,
                    minHeight: canEdit ? 36 : undefined,
                    "@media (pointer: coarse)": { minHeight: canEdit ? 44 : undefined },
                    minWidth: 0,
                    overflow: "hidden",
                    // Where the title of an HTML note starts: at 4px the chips stuck to the edge.
                    px: 1.5,
                    cursor: canEdit ? "pointer" : "default",
                    "& [data-note-tag]": { flexShrink: 1, minWidth: 0, maxWidth: "45%" },
                }}
                data-note-tags-phone-line
                onClick={canEdit ? () => setOpen(true) : undefined}
                onKeyDown={
                    canEdit
                        ? (e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setOpen(true);
                              }
                          }
                        : undefined
                }
            >
                {shown.map((tag) => (
                    <NoteTagChip key={tag.tagId} tag={tag} />
                ))}
                {more > 0 && (
                    <Chip size="sm" variant="soft">
                        +{more}
                    </Chip>
                )}
            </Box>
            {canEdit && (
                <ModalNoteTags
                    myself={myself}
                    note={{ noteType, noteId }}
                    open={open}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
};
