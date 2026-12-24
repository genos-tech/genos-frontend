import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { useReportMenuItems, type ReportMenuItem } from "./useReportMenuItem";

type Note = { noteId: number; title: string; ownerId?: string } | null | undefined;

/**
 * "Report note…" for the note that is open. Not for the reader's own, and not when the note does
 * not say whose it is. The owner is read from the note itself: the member list beside it can still
 * be another note's (a preview, a tab just opened). `noteType` is the server's: 1 my and team
 * notes, 2 task notes, 3 chat notes.
 */
export const useNoteReportItems = (
    note: Note,
    noteType: number,
    myUserId: string,
    { hostZIndex }: { hostZIndex?: number }
): ReportMenuItem[] => {
    const ownerId = note?.ownerId ? String(note.ownerId) : null;
    const userName = useResolvedUserName(ownerId, "");
    return useReportMenuItems(
        !note || !ownerId || ownerId === String(myUserId)
            ? null
            : {
                  subject: "note",
                  item: { kind: "note", noteType, noteId: note.noteId },
                  // Without a name there is nobody to offer a block of.
                  person: userName ? { userId: ownerId, userName } : undefined,
                  quote: { body: note.title },
                  ...(hostZIndex !== undefined && { hostZIndex }),
              }
    );
};
