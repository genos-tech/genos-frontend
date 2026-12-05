/**
 * HTML notes (MIP-2215, MIP-2228): a note whose body is one HTML page, shown read-only in a sandboxed
 * frame.
 *
 * THE BOUNDARY IS THE SANDBOX PLUS THE CSP, never a sanitizer. The page is untrusted: it is shown in
 * an `<iframe sandbox="allow-scripts">` (no `allow-same-origin`, so the frame has an opaque origin and
 * can reach no cookie, storage or parent DOM), and the API route that serves it
 * (`GET <api>/h/<token>`, genos-api `services/html_note_pages.py`) sends the Content-Security-Policy
 * that lets the page load nothing from the network.
 *
 * It is NOT a `srcdoc` frame (MIP-2228): a `srcdoc` document inherits the embedding app's CSP, and the
 * production app's `script-src 'self'` blocked every inline script of every page.
 */

import type { NoteBodyFormat } from "../../../../types/notes";

/** The one `sandbox` value the frame ever gets. `allow-same-origin`, `allow-popups`, `allow-forms`,
 *  `allow-top-navigation` and `allow-modals` are all deliberately absent. The route's own header
 *  policy carries the same `sandbox allow-scripts`, so the page is sandboxed even outside this frame. */
export const HTML_NOTE_SANDBOX = "allow-scripts";

/** True for a note shown as an HTML page. Anything else (undefined included) is an ordinary note. */
export const isHtmlNote = (
    note: { bodyFormat?: NoteBodyFormat | string | null } | null | undefined
) => note?.bodyFormat === "html";

/** What the page's first script posts to the viewer once the document it sits in has finished
 *  loading, with the nonce the API gave the viewer for this URL. A one-way, constant signal: the
 *  viewer reads only whether the message carrying its own nonce arrived, never any data from the
 *  page (the self-navigation guard in `HtmlNoteView`; the script is the server's, in
 *  `html_note_pages.document`). */
export const HTML_NOTE_LOADED_KEY = "genosHtmlNoteLoaded";

/** What a server-drawn page (a dashboard, MIP-2417) posts when the member clicks one of its links:
 *  the app path, with the same nonce. The page route adds the script that posts it only to pages the
 *  server itself rendered, and the viewer listens only when the API says this revision is one. */
export const HTML_NOTE_OPEN_KEY = "genosHtmlNoteOpen";

/** A Cmd/Ctrl chord pressed while the page has the focus: the app gets no keydown then, so the
 *  page's first script passes the press on, with the nonce. */
export const HTML_NOTE_KEY_KEY = "genosHtmlNoteKey";

// Not replayed: a modifier on its own (the service switcher opens on it and waits for a key-up that
// never comes from the frame), and with Cmd or Ctrl alone the keys that edit text inside the page
// (Ctrl+Z there must not also undo the last thing done in the app).
const LONE_MODIFIERS = new Set(["Control", "Meta", "Alt", "AltGraph", "Shift"]);
const PAGE_EDITING_KEYS = new Set(["z", "y", "x", "c", "v", "a", "enter", "backspace", "delete"]);

/** The forwarded press as `KeyboardEvent` init, or null for anything that is not a Cmd/Ctrl chord. */
export const htmlNoteKeyInit = (value: unknown): KeyboardEventInit | null => {
    if (!value || typeof value !== "object") return null;
    const { key, code, meta, ctrl, alt, shift } = value as Record<string, unknown>;
    if (typeof key !== "string" || typeof code !== "string") return null;
    if (meta !== true && ctrl !== true) return null;
    if (LONE_MODIFIERS.has(key)) return null;
    const oneModifier = (meta !== true || ctrl !== true) && alt !== true;
    if (oneModifier && PAGE_EDITING_KEYS.has(key.toLowerCase())) return null;
    return {
        key,
        code,
        metaKey: meta === true,
        ctrlKey: ctrl === true,
        altKey: alt === true,
        shiftKey: shift === true,
        bubbles: true,
        cancelable: true,
    };
};

/** The routes a page's link may open, matched whole: the same shapes the server writes
 *  (genos-api `services/dashboard_links.is_app_path`). No query, fragment, dot segment, escape or
 *  other host can match. */
const PAGE_LINK =
    /^\/workspace\/(?:tasks\/project\/\d+(?:\/(?:task|milestone)\/\d+)?|notes\/(?:my|team|shared)\/\d+|notes\/task\/project\/\d+\/task\/\d+\/note\/\d+|notes\/chat\/(?:dm|gm|pm|mdm)\/[0-9a-f-]{36}\/thread\/(?:0|[0-9a-f-]{36})\/note\/\d+)$/;

export const isHtmlNotePageLink = (value: unknown): value is string =>
    typeof value === "string" && PAGE_LINK.test(value);

/** The family name the read endpoints take for a note type number. */
export const htmlNoteFamily = (noteType: number): "personal" | "task" | "chat" =>
    noteType === 2 ? "task" : noteType === 3 ? "chat" : "personal";
