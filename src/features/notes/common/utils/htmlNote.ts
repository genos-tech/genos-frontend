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

/** What a page posts when the member clicks one of its links: the app path or the `http(s)` address,
 *  with the same nonce. The page's first script posts it for a browser-made click only (MIP-2417 for a
 *  page the server drew, MIP-3044 for every page), and the viewer listens only when the API says this
 *  revision's links are caught. */
export const HTML_NOTE_OPEN_KEY = "genosHtmlNoteOpen";

/** "Somebody is here": the mouse, the wheel or a finger moved over the page, or a video in it plays.
 *  The app cannot see that inside the frame (MIP-4138). No data, only the nonce; the page's first
 *  script sends it at most once every few seconds (genos-api `html_note_pages`). */
export const HTML_NOTE_HERE_KEY = "genosHtmlNoteHere";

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

/** The longest address a clicked link may have. */
export const HTML_NOTE_LINK_MAX = 2048;

/**
 * What to open for a link the member clicked in a page (MIP-3044), or null for one that is refused.
 *
 * The page is untrusted, so the message is checked again here whatever the page's script already did:
 * - an app route, as the server writes it (`isHtmlNotePageLink`): the preview of that task, note or
 *   milestone, returned as the path;
 * - an absolute `http(s)` address: opened in a new tab, returned as the parsed address. A link to THIS
 *   app's own origin is not external: it must be one of the app routes above, with no query and no
 *   fragment, so a page cannot make the app go anywhere else of its own (settings, sign-out) by
 *   writing the full address;
 * - nothing else: no `javascript:`, `data:`, `blob:`, `file:`, `mailto:` or protocol-relative address,
 *   no credentials in the address, no whitespace or control character anywhere, no overlong address.
 */
export const htmlNoteOpenTarget = (value: unknown, appOrigin?: string): string | null => {
    if (typeof value !== "string") return null;
    // `PAGE_LINK` itself, not the type guard: after a guard on a string the rest would be `never`.
    if (PAGE_LINK.test(value)) return value;
    // `http(s)://` and a host right after it: the parser would make a host out of `https:///x`.
    if (value.length > HTML_NOTE_LINK_MAX || !/^https?:\/\/[^/\\?#]/i.test(value)) return null;
    // eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
    if (/[\s\u0000-\u001f\u007f]/.test(value)) return null;
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    if (!url.hostname || url.username || url.password) return null;
    const own = appOrigin ?? (typeof window === "undefined" ? undefined : window.location.origin);
    if (own && url.origin === own) {
        // Exactly as written: the parser would resolve `/1/../2` to a route the page never named.
        const plain = value === `${url.origin}${url.pathname}`;
        return plain && isHtmlNotePageLink(url.pathname) ? url.pathname : null;
    }
    return url.href;
};

/** The family name the read endpoints take for a note type number. */
export const htmlNoteFamily = (noteType: number): "personal" | "task" | "chat" =>
    noteType === 2 ? "task" : noteType === 3 ? "chat" : "personal";
