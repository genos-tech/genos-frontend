/**
 * The stored analytics consent choice, in a module with no imports so `analytics.ts` (which
 * must not start the library without it) and `marketingConsentState.ts` (which imports
 * `analytics`) can both read it. One record for the whole product (MIP-1778 marketing pages,
 * MIP-1781 the app): `{ "choice": "accepted" | "rejected", "v": 1 | 2 }`, no identifier and no
 * date. `v` is the text the choice was made on: 2 is the text that names the product events
 * (MIP-3333), which both banners and the Settings switch now show; 1 is any earlier text. A
 * stored 1 is never raised by itself: only a new choice writes 2.
 */

export const CONSENT_KEY = "genos-marketing-consent:v1";

export type ConsentChoice = "accepted" | "rejected";

export type ConsentVersion = 1 | 2;

/** The text that names the product events, which every surface that records a choice shows. */
const EVENTS_TEXT_VERSION: ConsentVersion = 2;

type Consent = { choice: ConsentChoice; v: ConsentVersion };

// The choice of this page load, kept only while the browser would not store it (private mode,
// full or blocked storage): "Accept" must still do what it says on this page, and the choice is
// asked again at the next load. Never set while storage works, so it cannot outlive a stored one.
let unstored: Consent | null = null;

const read = (): Consent | null => {
    try {
        const raw = window.localStorage.getItem(CONSENT_KEY);
        if (!raw) return unstored;
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            const { choice, v } = parsed as { choice?: unknown; v?: unknown };
            if ((v === 1 || v === 2) && (choice === "accepted" || choice === "rejected")) {
                return { choice, v };
            }
        }
    } catch {
        // Unreadable or blocked: no stored choice, so nothing loads unless it was chosen on this page.
    }
    return unstored;
};

/** The stored choice, or null when none was made (or storage is blocked and nothing was chosen here). */
export const readConsent = (): ConsentChoice | null => read()?.choice ?? null;

/** True when the person accepted a text that names the product events (MIP-3333). */
export const consentCoversProductEvents = (): boolean => {
    const consent = read();
    return consent?.choice === "accepted" && consent.v >= EVENTS_TEXT_VERSION;
};

/**
 * Records the choice, made on the current text. Blocked storage: it holds for this page only,
 * and is asked again next load.
 */
export const writeConsent = (choice: ConsentChoice): void => {
    const v = EVENTS_TEXT_VERSION;
    try {
        window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, v }));
        unstored = null;
    } catch {
        unstored = { choice, v };
    }
};
