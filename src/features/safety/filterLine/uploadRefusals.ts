/**
 * A dangerous file the content filter did not take, at an upload that has no text box to put the
 * line under: a note, a task's text, a task's files (MIP-3694). A toast says it, with the name of
 * the file, which the server does not send back. So does an upload there is no room for (MIP-4075).
 */
import { emitRequestError } from "../../../services/requestErrorNotifier";
import { isNoRoom, uploadRoomKind, withNoRoom } from "../../../services/uploadRoom";
import { filterLineText } from "./filterLineText";
import { refusalFrom, refusalOf, withRefusal } from "./textRefusal";

const refused = new WeakSet<object>();

/** True for a file this has said no to: its row is not sent again. */
export const wasRefusedFile = (file: unknown): boolean =>
    typeof file === "object" && file !== null && refused.has(file);

/** `data` is the body of a failed upload. Says why when it was the filter or there is no
 *  room, and returns the error to throw; `null` for any other failure, which the caller reports as before. */
export const refusedUpload = (data: unknown, file: Blob, name: string): Error | null => {
    const noRoom = uploadRoomKind(data);
    if (noRoom) {
        refused.add(file);
        emitRequestError(noRoom);
        return withNoRoom(new Error("There is no room for this file."), data);
    }
    const refusal = refusalFrom(data);
    if (!refusal) return null;
    refused.add(file);
    emitRequestError(
        "serverMessage",
        filterLineText({ refusal: { ...refusal, found: name }, action: "add" })
    );
    return withRefusal(new Error("The content filter did not take this file."), data);
};

/** BlockNote keeps the empty block it made for a failed upload: a refused file takes it along. */
export const dropRefusedBlock =
    (
        upload: (file: File) => Promise<string>,
        removeBlock: (blockId: string) => void
    ): ((file: File, blockId?: string) => Promise<string>) =>
    (file, blockId) =>
        upload(file).catch((error: unknown) => {
            if (blockId && (refusalOf(error) || isNoRoom(error))) removeBlock(blockId);
            throw error;
        });

/** The two calls the removal needs; every BlockNote editor has them. */
export interface BlockHolder {
    getBlock: (id: string) => unknown;
    removeBlocks: (ids: string[]) => unknown;
}

export const removeBlockIfThere = (editor: BlockHolder | null, blockId: string): void => {
    if (editor?.getBlock(blockId)) editor.removeBlocks([blockId]);
};
