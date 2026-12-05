/**
 * When to renew the access token before it expires (MIP-2242).
 *
 * The access token lives 30 minutes, so the app renews it ahead of expiry instead of waiting for a
 * 401. The `exp` claim is read for scheduling only; the server is what decides whether a token is
 * valid.
 */

// Renew this long before expiry: room for a slow or retried refresh (the cross-tab lock and the
// one retry in refreshSession take a few seconds) without ever sending an expired token.
export const REFRESH_AHEAD_MS = 5 * 60 * 1000;

// Never schedule sooner than this, so a token that is already inside the window (a clock that is
// off, or a very short lifetime) cannot start a refresh loop.
export const MIN_REFRESH_DELAY_MS = 10 * 1000;

/** The token's claims, or null when it cannot be read. */
const accessTokenClaims = (token: string | null | undefined): Record<string, unknown> | null => {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    try {
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
        return JSON.parse(atob(padded)) as Record<string, unknown>;
    } catch {
        return null;
    }
};

/** The token's `exp` in ms since the epoch, or null when it cannot be read. */
export const accessTokenExpiryMs = (token: string | null | undefined): number | null => {
    const exp = accessTokenClaims(token)?.exp;
    return typeof exp === "number" ? exp * 1000 : null;
};

/**
 * Who a signed-in token is for: the same across renewals, different for another account, null when
 * signed out. A token that names nobody is its own session (reload on any change).
 */
export const accessTokenSessionKey = (token: string | null | undefined): string | null => {
    if (!token) return null;
    const userId = accessTokenClaims(token)?.user_id;
    return userId === undefined || userId === null ? token : String(userId);
};

/**
 * Milliseconds from `now` until the token should be renewed, or null when the expiry is unknown
 * (then nothing is scheduled and the existing behaviour stays: the next load refreshes).
 */
export const msUntilRefresh = (token: string | null | undefined, now: number): number | null => {
    const expiry = accessTokenExpiryMs(token);
    if (expiry === null) return null;
    return Math.max(expiry - REFRESH_AHEAD_MS - now, MIN_REFRESH_DELAY_MS);
};

/** True when the token is inside the renewal window (or already expired). */
export const isDueForRefresh = (token: string | null | undefined, now: number): boolean => {
    const expiry = accessTokenExpiryMs(token);
    return expiry !== null && expiry - REFRESH_AHEAD_MS <= now;
};
