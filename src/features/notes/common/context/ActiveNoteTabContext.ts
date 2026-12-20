import { createContext, MutableRefObject, useContext } from "react";

import { isNoteOpen } from "../utils/openNote";

/** The open tab, as `isNoteOpen` takes it. */
export type ActiveNoteTab = Parameters<typeof isNoteOpen>[0];

/**
 * The open note tab for the sidebar rows (MIP-2379).
 *
 * The rows used to get it as a prop from the sidebar, so every tab change re-rendered the whole
 * sidebar body just to hand it down. Through a context only the rows that read it re-render, and
 * the body (sections, headers, folder rows) stays put. A row can still be given `activeTab` as a
 * prop, which wins (tests, other hosts).
 */
export const ActiveNoteTabContext = createContext<ActiveNoteTab>(undefined);

export const useActiveNoteTab = (): ActiveNoteTab => useContext(ActiveNoteTabContext);

/**
 * `tabsApi.openTick`: goes up each time a note is opened, also the one that is open already. It is
 * how the sidebar tells "the member opened this note again" from a plain re-render (MIP-3418).
 */
export const NoteOpenTickContext = createContext(0);

/**
 * The open tab in a ref: for a section's FIRST render, which must start open when its note is open
 * already (a reload with notes in the tab strip), without subscribing to every tab change.
 */
export const ActiveNoteTabRefContext = createContext<MutableRefObject<ActiveNoteTab> | null>(null);
