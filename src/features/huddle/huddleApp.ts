/**
 * What the call borrows from the app it runs over: who is looking, how to open a task or a note,
 * and the notes the "#" menu knows. The call is drawn outside the pages, so `App` hands these in.
 */
import { createContext, useContext } from "react";

import type { HashNoteEntry } from "../../context/HashMentionDataContext";
import type { UserProps } from "../../types/admin";

export type HuddleApp = {
    myself: UserProps;
    /** Opens a page of this app in a preview over the call. */
    open: (href: string) => unknown;
    notes: readonly HashNoteEntry[];
    /** Loads the note lists, for a list that offers notes. */
    refreshNotes: () => void;
};

export const HuddleAppContext = createContext<HuddleApp | null>(null);

export const useHuddleApp = (): HuddleApp | null => useContext(HuddleAppContext);
