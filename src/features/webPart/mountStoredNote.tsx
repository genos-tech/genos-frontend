import { createRoot } from "react-dom/client";

import { I18nProvider } from "../../i18n";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import type { NoteCopy } from "./storedNote";
import { StoredNote } from "./StoredNoteView";

/** Draws it over everything, outside the routes: it outlives the entry page. Returns how to end. */
export const mountStoredNote = (copy: NoteCopy): (() => void) => {
    const host = document.createElement("div");
    host.dataset.storedNote = "";
    document.body.appendChild(host);
    const root = createRoot(host);
    let ended = false;
    const end = () => {
        if (ended) return;
        ended = true;
        host.remove();
        // Not in the middle of a render of this root or another.
        queueMicrotask(() => root.unmount());
    };
    root.render(
        <ColorThemeProvider>
            <I18nProvider>
                <StoredNote copy={copy} onDone={end} />
            </I18nProvider>
        </ColorThemeProvider>
    );
    return end;
};
