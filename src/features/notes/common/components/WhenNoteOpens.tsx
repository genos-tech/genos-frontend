import { RefObject, useContext, useEffect } from "react";

import { NoteOpenTickContext, useActiveNoteTab } from "../context/ActiveNoteTabContext";
import type { OpenNoteTab } from "../utils/openNote";

/**
 * Calls `onOpens` when a note this section or folder holds comes on screen: opened from anywhere,
 * its tab picked, or opened again while it is open (MIP-3418).
 *
 * It asks the OPEN TAB, and fires once per opening. What the member folds by hand after that stays
 * folded until another note, or the same one again, is opened.
 *
 * A component that draws nothing, not a hook: a tab change then re-renders this, and not the section
 * with everything in it (MIP-2379).
 */
export const WhenNoteOpens = ({
    holds,
    onOpens,
}: {
    holds: (tab: OpenNoteTab) => boolean;
    /** Keep it stable (`useCallback`): a new one counts as a new opening. */
    onOpens: () => void;
}) => {
    const tab = useActiveNoteTab();
    const tick = useContext(NoteOpenTickContext);
    const opening = tab && holds(tab) ? `${tab.kind}-${tab.noteId}-${tick}` : null;
    useEffect(() => {
        if (opening) onOpens();
    }, [opening, onOpens]);
    return null;
};

/**
 * Drawn by the open note's row: brings the row into view when the note is opened, also again.
 *
 * The folders above open in the same moment, so the scroll waits for their transition (0.2s of
 * `grid-template-rows`): measured while it runs, the row has no height and lands in the wrong place.
 * `block: "nearest"` scrolls as little as needed, so a row in view does not move the sidebar.
 */
export const ScrollToOpenRow = ({ rowRef }: { rowRef: RefObject<HTMLElement | null> }) => {
    const tick = useContext(NoteOpenTickContext);
    useEffect(() => {
        const timer = setTimeout(() => {
            rowRef.current?.scrollIntoView({ block: "nearest" });
        }, 260);
        return () => clearTimeout(timer);
    }, [tick, rowRef]);
    return null;
};
