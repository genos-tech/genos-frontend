import { RefObject } from "react";
import { PartialBlock } from "@blocknote/core";
import { Socket } from "socket.io-client";

import { UserProps } from "../../../../types/admin";
import { bodyFingerprint } from "../../../tasks/services/unsavedTaskBody";
import { createRetryBackoff } from "../../../tasks/utils/retryBackoff";
import { EditableNote, saveNote } from "../services/saveNote";
import { trackNoteBodySave } from "../services/unsavedNoteBody";

// How long a save waits for an earlier one of the same note before it goes anyway: a request
// that never answers must not stop every later save.
const EARLIER_SAVE_WAIT_MS = 30_000;

/** What the save engine knows about ONE note an editor shows. See `useNoteEditorCore`. */
export type NoteSaveSession<T extends EditableNote> = {
    key: string;
    noteKey: string;
    note: T | null;
    body: PartialBlock[] | undefined;
    edited: boolean;
    pendingTitle: string | null;
    /** The body (JSON) of the last save the server accepted. */
    confirmedBody: string | null;
    /** The stored body as far as this session knows (`bodyFingerprint`): what unsaved words
     *  were typed on top of. */
    serverBody: string;
    /** Replaced by a restore: nothing it still holds may be sent. */
    dropped: boolean;
    onNoteUpdate?: (updatedNote: T) => void;
    /** Filled by the editor: its document as it is now. */
    bodyReadRef: RefObject<(() => PartialBlock[]) | null>;
    backoff: ReturnType<typeof createRetryBackoff>;
};

export const createNoteSaveSession = <T extends EditableNote>(
    key: string,
    note: T | null
): NoteSaveSession<T> => ({
    key,
    noteKey: note ? `${note.noteType}-${note.noteId}` : "",
    note,
    body: note?.body as PartialBlock[] | undefined,
    edited: false,
    pendingTitle: null,
    confirmedBody: null,
    serverBody: bodyFingerprint(note?.body),
    dropped: false,
    bodyReadRef: { current: null },
    backoff: createRetryBackoff(),
});

// The last save of each note still on its way, across every panel that shows it.
const inFlight = new Map<string, Promise<void>>();

type Payload = {
    note: EditableNote;
    titleOnly?: boolean;
    myself: UserProps;
    accessToken: string;
    socket: Socket | null;
};

/**
 * Writes of one note go out one at a time. Two in flight can land in either order, and the older
 * text landing last is what the note then keeps (MIP-2454).
 */
export const inNoteTurn = async <R>(noteKey: string, write: () => Promise<R>): Promise<R> => {
    const earlier = inFlight.get(noteKey);
    let done = () => {};
    const mine = new Promise<void>((resolve) => (done = resolve));
    inFlight.set(noteKey, mine);
    try {
        if (earlier) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            await Promise.race([
                earlier,
                new Promise((resolve) => (timer = setTimeout(resolve, EARLIER_SAVE_WAIT_MS))),
            ]);
            clearTimeout(timer);
        }
        return await write();
    } finally {
        done();
        if (inFlight.get(noteKey) === mine) inFlight.delete(noteKey);
    }
};

/**
 * `build` runs when this save's turn comes, so it carries the text as it is by then; `null` means
 * there is nothing to send. Resolves with the note as stored, or `null` when nothing was sent.
 */
export const sendNoteSave = <T extends EditableNote>(
    session: NoteSaveSession<T>,
    build: () => Payload | null
): Promise<EditableNote | null> =>
    inNoteTurn(session.noteKey, async () => {
        const payload = build();
        if (!payload) return null;
        const { note, myself, accessToken, socket, titleOnly } = payload;
        // A rename carries no words, so it says nothing about the ones kept in this browser.
        const ended = titleOnly
            ? undefined
            : trackNoteBodySave(session.noteKey, note.body as PartialBlock[]);
        try {
            // `??`: a stub of `saveNote` may resolve with nothing.
            return (await saveNote(note, myself, accessToken, socket, { titleOnly })) ?? note;
        } finally {
            ended?.();
        }
    });
