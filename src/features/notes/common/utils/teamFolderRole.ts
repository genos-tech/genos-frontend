import type { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { folderIdOfNote } from "../../../../utils/note";
import { NOTE_ROLE_VIEWER } from "./noteRoles";

/**
 * Is the note in a Team Notes folder the user may only view? A sub-note has no folder of its own,
 * so the folder is its nearest ancestor's. False for any other note, and while the folders are not
 * loaded: the server decides either way.
 */
export const isTeamFolderViewer = (
    useNM: Pick<NoteManagementState, "teamNoteMeta" | "teamNoteFolders">,
    noteId: number | null
): boolean => {
    if (noteId == null) return false;
    const folderId = folderIdOfNote(useNM.teamNoteMeta ?? [], noteId);
    if (folderId == null) return false;
    const folder = useNM.teamNoteFolders?.find((f) => f.folderId === folderId);
    return folder != null && folder.myRoleId >= NOTE_ROLE_VIEWER;
};
