/**
 * The phone app keeps copies of notes. Of the note whose page is opened it is asked for one, which
 * is drawn read-only over the page while that loads (MIP-4015, `StoredNoteView.tsx`). Only a view that
 * the app keeps asks, and an app without this never answers.
 */
import { isDrawnNow } from "./tellWhenDrawn";
import { FROM_APP_EVENT, keptVisit, tellApp } from "./webPart";

export interface NoteCopy {
    title: string;
    /** The blocks, as genos-api gave them. */
    body: unknown[];
}

/** Takes away what is up, or stops waiting for it. */
let takeAway = () => {};

export const takeStoredNoteAway = (): void => {
    takeAway();
    takeAway = () => {};
};

const readCopy = (data: unknown, visit: number): NoteCopy | null => {
    try {
        const { type, title, body, ...rest } = JSON.parse(String(data)) as Record<string, unknown>;
        return type === "copy" &&
            rest.visit === visit &&
            typeof title === "string" &&
            Array.isArray(body) &&
            body.length > 0
            ? { title, body }
            : null;
    } catch {
        return null;
    }
};

export const putStoredNote = (): void => {
    takeStoredNoteAway();
    const visit = keptVisit();
    if (visit === null) return;
    let gone = false;
    let unmount: (() => void) | undefined;
    const heard = (event: Event) => {
        const copy = readCopy((event as MessageEvent).data, visit);
        if (!copy) return;
        window.removeEventListener(FROM_APP_EVENT, heard);
        // With the note page, whose styles the copy is drawn with.
        Promise.all([import("./mountStoredNote"), import("../notes/NoteHome")]).then(
            ([{ mountStoredNote }]) => {
                // Not over a note that is already there: it would flash, and lose its place.
                if (!gone && !isDrawnNow()) unmount = mountStoredNote(copy);
            },
            // Without it the page shows as it always did.
            () => {}
        );
    };
    window.addEventListener(FROM_APP_EVENT, heard);
    takeAway = () => {
        gone = true;
        window.removeEventListener(FROM_APP_EVENT, heard);
        unmount?.();
    };
    tellApp({ type: "copy-wanted" });
};
