import axios from "axios";
import { Socket } from "socket.io-client";

import { getMessages } from "../../../../i18n";
import { authApi } from "../../../../services/api";
import { UserProps } from "../../../../types/admin";
import { MyNoteProps } from "../../../../types/notes";
import { emitNoteMention } from "../../common/services/emitNoteMention";

export const sendUpdatedMyNote = async (
    myself: UserProps,
    updatedNote: MyNoteProps,
    accessToken: string | null,
    socket: Socket | null,
    setErrorMessage?: (value: string) => void
) => {
    try {
        const api = authApi(accessToken);
        if (api) {
            // Content-only payload ON PURPOSE. This is the autosave
            // funnel — it fires on every debounce from EVERY session
            // holding the note open (other devices, share-recipient
            // editors), so sending `parent_note_id` here would
            // resurrect a pre-move parent from a stale session.
            // Structure changes (reparent / folder move) go exclusively
            // through /note/personal/move/.
            const res = await api.put("/note/personal/", {
                user_id: myself.userId,
                note_id: updatedNote.noteId,
                title: updatedNote.title,
                body: updatedNote.body,
            });
            if (res?.data) {
                emitNoteMention(socket, {
                    noteType: 1,
                    noteId: updatedNote.noteId,
                    noteTitle: updatedNote.title,
                    tsMentionedAt: res.data.ts_updated_at ?? new Date().toISOString(),
                    newlyMentionedUserIds: res.data.newly_mentioned_user_ids ?? [],
                    allMentionedUserIds: res.data.all_mentioned_user_ids ?? [],
                    removedUserIds: res.data.removed_user_ids ?? [],
                });
            }
            return res?.data;
        } else {
            console.error("Unauthorized. Auth toke is not found.");
            if (setErrorMessage) {
                setErrorMessage(getMessages().notes.errors.unauthorizedToken);
            }
            throw new Error("Note not saved: no auth token");
        }
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            if (error.response?.status === 400) {
                console.error("HTTP 400 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(getMessages().notes.errors.messageIdExists);
                }
            } else if (error.response?.status === 401) {
                console.error("HTTP 401 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(getMessages().notes.errors.unauthorizedLoginAgain);
                }
            } else {
                console.error("API error:", error.response?.status, error.response?.data);
            }
        } else {
            console.error("Unexpected error:", error);
        }
        // Reported above, and rethrown: the caller must not count the note as saved (MIP-2454).
        throw error;
    }
};
