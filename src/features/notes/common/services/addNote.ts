import { notesChannel } from "../../../../db/workers/channels";
import type { NotesRequests } from "../../../../db/workers/contracts";

export const addNote = (
    noteType: number,
    note: NotesRequests["addNote"]["req"]["note"]
): Promise<null> => {
    return notesChannel.request("addNote", { note, noteType }).then(() => null);
};
