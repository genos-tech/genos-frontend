/**
 * When a note's title or body last changed.
 *
 * The server's answer is `tsEdited`. `tsUpdated` is not it (a move bumps it, and some writes
 * leave it behind), so it is only the last fallback. A save made in this browser is also kept
 * here, by note, so every surface showing that note moves at once without a reload: the header
 * (tab, pane or modal) and the task's Notes tab.
 */
import { useSyncExternalStore } from "react";

const savedAt = new Map<string, string>();
const listeners = new Set<() => void>();

/** `noteType` is the backend's: 1 personal, 2 task, 3 chat. */
export const noteEditedKey = (noteType: number, noteId: number): string => `${noteType}:${noteId}`;

export const recordNoteEdited = (noteType: number, noteId: number, at: string): void => {
    savedAt.set(noteEditedKey(noteType, noteId), at);
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/**
 * Re-renders the caller when one of THESE notes is saved, and not on any other note's autosave.
 * The value changes with those saves, for a memo that reads them.
 */
export const useSavedEdits = (noteType: number, noteIds: number[]): string =>
    useSyncExternalStore(subscribe, () =>
        noteIds.map((id) => savedAt.get(noteEditedKey(noteType, id)) ?? "").join("|")
    );

const newest = (stamps: (string | null | undefined)[]): string | undefined => {
    let best: string | undefined;
    let bestMs = -Infinity;
    for (const stamp of stamps) {
        const ms = Date.parse(stamp ?? "");
        if (ms > bestMs) {
            best = stamp as string;
            bestMs = ms;
        }
    }
    return best;
};

type Stamped = { noteId: number; tsEdited?: string; tsUpdated?: string };

/** `versionHead` is the newest version row's time, when the caller holds this note's list. */
export const noteEditedAt = (
    noteType: number,
    note: Stamped,
    versionHead?: string
): string | undefined =>
    newest([savedAt.get(noteEditedKey(noteType, note.noteId)), versionHead, note.tsEdited]) ??
    note.tsUpdated;

/** Newest edit first; notes edited at the same moment keep the newer note on top. */
export const sortByLastEdit = <T extends Stamped>(noteType: number, notes: T[]): T[] => {
    const ms = (note: T) => Date.parse(noteEditedAt(noteType, note) ?? "") || 0;
    return [...notes].sort((a, b) => ms(b) - ms(a) || b.noteId - a.noteId);
};
