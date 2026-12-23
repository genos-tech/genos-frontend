import axios from "axios";

import { authApi } from "../../../../services/api";
import { UserProps } from "../../../../types/admin";
import { NoteTagLinkProps, NoteTagProps, NoteTagWithUsage } from "../../../../types/notes";
import { toBackendNoteType } from "../../common/utils/noteTypeAlias";

// MIP-3276: the client of `/api/v2/note/tag/…`. Every call answers `undefined` (or `false`) when it
// failed, like the folder-tag service, so a caller keeps what it had.

const logFailure = (error: unknown) => {
    if (axios.isAxiosError(error)) {
        console.error("API error:", error.response?.status, error.response?.data);
    } else {
        console.error("Unexpected error:", error);
    }
};

/** The team's vocabulary, defaults first, each with how many notes carry it. */
export const loadNoteTags = async (
    myself: UserProps,
    accessToken: string | null
): Promise<NoteTagWithUsage[] | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return undefined;
        }
        const res = await api.get(`/note/tag/?team_id=${myself.teamId}`);
        return Array.isArray(res.data) ? res.data : undefined;
    } catch (error: unknown) {
        logFailure(error);
        return undefined;
    }
};

/** Which tags each note carries, for the notes the caller can read. */
export const loadNoteTagLinks = async (
    myself: UserProps,
    accessToken: string | null
): Promise<NoteTagLinkProps[] | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return undefined;
        }
        const res = await api.get(`/note/tag/links/?team_id=${myself.teamId}`);
        return Array.isArray(res.data) ? res.data : undefined;
    } catch (error: unknown) {
        logFailure(error);
        return undefined;
    }
};

// Idempotent on (team, name, any case): two people naming the same tag get the one row.
export const createNoteTag = async (
    myself: UserProps,
    input: { name: string; color?: string; textColor?: string },
    accessToken: string | null
): Promise<NoteTagProps | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return undefined;
        }
        const res = await api.post("/note/tag/", {
            team_id: myself.teamId,
            name: input.name,
            color: input.color,
            text_color: input.textColor,
        });
        return res.data;
    } catch (error: unknown) {
        logFailure(error);
        return undefined;
    }
};

// Key-presence on the wire, so a rename cannot clear the colour. Gated to the tag's creator or the
// team owner; a name another tag has answers 409.
export const updateNoteTag = async (
    myself: UserProps,
    tagId: number,
    changes: { name?: string; color?: string; textColor?: string },
    accessToken: string | null
): Promise<NoteTagProps | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return undefined;
        }
        const payload: Record<string, unknown> = { team_id: myself.teamId, tag_id: tagId };
        if (changes.name !== undefined) payload.name = changes.name;
        if (changes.color !== undefined) payload.color = changes.color;
        if (changes.textColor !== undefined) payload.text_color = changes.textColor;
        const res = await api.put("/note/tag/", payload);
        return res.data;
    } catch (error: unknown) {
        logFailure(error);
        return undefined;
    }
};

export const deleteNoteTag = async (
    myself: UserProps,
    tagId: number,
    accessToken: string | null
): Promise<boolean> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return false;
        }
        await api.delete(`/note/tag/?team_id=${myself.teamId}&tag_id=${tagId}`);
        return true;
    } catch (error: unknown) {
        logFailure(error);
        return false;
    }
};

// REPLACES the note's tags with `tagIds`: send the whole set, not a delta. The caller's UI note
// type (Shared 4, Team 8) is the backend's personal 1 here.
export const setNoteTags = async (
    myself: UserProps,
    note: { noteType: number; noteId: number },
    tagIds: number[],
    accessToken: string | null
): Promise<NoteTagProps[] | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) {
            console.error("Unauthorized. Auth token is not found.");
            return undefined;
        }
        const res = await api.put("/note/tag/link/", {
            team_id: myself.teamId,
            note_type: toBackendNoteType(note.noteType),
            note_id: note.noteId,
            tag_ids: tagIds,
        });
        return Array.isArray(res.data) ? res.data : [];
    } catch (error: unknown) {
        logFailure(error);
        return undefined;
    }
};
