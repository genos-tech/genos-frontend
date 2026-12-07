import type { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { noteEditedAt, noteEditedKey, useSavedEdits } from "../services/noteEditedAt";

/**
 * The time a header shows for its note. The version list is the freshest server answer for the
 * note in the active tab (this browser's copy of the note can be old), but it counts only when
 * it is this note's list: a modal's note is not the one the page behind loaded.
 */
export const useNoteEditedAt = (
    useNM: Pick<NoteManagementState, "currentNoteVersions" | "currentNoteVersionsKey">,
    noteType: number,
    note: { noteId: number; tsEdited?: string; tsUpdated?: string } | null | undefined
): string | undefined => {
    useSavedEdits(noteType, note ? [note.noteId] : []);
    if (!note) return undefined;
    const head =
        useNM.currentNoteVersionsKey === noteEditedKey(noteType, note.noteId)
            ? useNM.currentNoteVersions?.[0]?.tsUpdatedAt
            : undefined;
    return noteEditedAt(noteType, note, head);
};
