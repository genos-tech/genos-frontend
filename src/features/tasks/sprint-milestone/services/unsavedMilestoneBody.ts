/**
 * The milestone description words this browser could not be sure it saved (MIP-3840): the same
 * record and the same rule as a note's (`unsavedNoteBody`). Sent on the next open ONLY IF the
 * server still holds a body they were typed on top of.
 */
import { PartialBlock } from "@blocknote/core";

import {
    forgetUnsavedNoteBody,
    readUnsavedNoteBody,
} from "../../../notes/common/services/unsavedNoteBody";
import { bodyFingerprint } from "../../services/unsavedTaskBody";

export const milestoneBodyKey = (milestoneId: number) => `milestone-${milestoneId}`;

/**
 * What the record says should be sent over `serverBody`, or null when there is nothing to send. A
 * record that is stored already, or overtaken by another write, is forgotten.
 */
export const milestoneBodyToRepair = (
    userId: string,
    milestoneId: number,
    serverBody: unknown
): PartialBlock[] | null => {
    const key = milestoneBodyKey(milestoneId);
    const record = readUnsavedNoteBody(userId, key);
    if (!record) return null;
    const server = bodyFingerprint(serverBody);
    if (server !== bodyFingerprint(record.body) && record.bases.includes(server))
        return record.body;
    forgetUnsavedNoteBody(userId, key);
    return null;
};
