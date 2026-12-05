import { useEffect } from "react";

/** Where a `#` or `@` mention can be typed: the rich editors and the plain composers. */
const TYPING_SURFACE = '[contenteditable="true"], textarea';

interface UseNoteListsOnDemandArgs {
    ensureNoteLists: () => void;
    /** Boot is over: team and token are there. */
    ready: boolean;
    /** Something that shows note rows is open (search overlay, task preview). */
    readerOpen: boolean;
}

/**
 * The note lists are not loaded at boot (MIP-2725). Surfaces that own them ask by
 * themselves; this covers the rest: an overlay or preview that reads them, and the
 * first key or tap in a place where a `#` mention can be typed, so the menu has its
 * notes by the time the `#` arrives. Autofocus alone does not count.
 */
export const useNoteListsOnDemand = ({
    ensureNoteLists,
    ready,
    readerOpen,
}: UseNoteListsOnDemandArgs): void => {
    useEffect(() => {
        if (ready && readerOpen) ensureNoteLists();
    }, [ensureNoteLists, ready, readerOpen]);

    useEffect(() => {
        if (!ready) return;
        const onInput = (e: Event) => {
            if (e.target instanceof Element && e.target.closest(TYPING_SURFACE)) ensureNoteLists();
        };
        // Capture: editors stop propagation of some keys.
        document.addEventListener("keydown", onInput, true);
        document.addEventListener("pointerdown", onInput, true);
        return () => {
            document.removeEventListener("keydown", onInput, true);
            document.removeEventListener("pointerdown", onInput, true);
        };
    }, [ensureNoteLists, ready]);
};
