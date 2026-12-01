/**
 * Whether to download the section chunks in the background (MIP-2721).
 *
 * Every section (Chat, Tasks, Notes, Inbox) pulls the editor bundle (`vendor-editor`, about 1.4 MB
 * gzip), and the app imports them all once the shell is up so the first visit to a section does not
 * pay the download. That is a good trade on a fast connection and a bad one when the person asked the
 * browser to save data or the network is slow: they pay 1.4 MB for sections they may never open.
 * A section still loads on its first click without the prewarm (React.lazy).
 */

interface ConnectionLike {
    saveData?: boolean;
    effectiveType?: string;
}

/** `false` when the person or the network says "do not fetch what I did not ask for". Browsers
 *  without the Network Information API (Safari, Firefox) report nothing and are treated as fast. */
export const shouldPrewarm = (connection?: ConnectionLike | null): boolean => {
    if (!connection) return true;
    if (connection.saveData) return false;
    return !["slow-2g", "2g", "3g"].includes(connection.effectiveType ?? "");
};

/** The current connection, when the browser tells (Chromium). */
export const currentConnection = (): ConnectionLike | null =>
    (typeof navigator !== "undefined" &&
        (navigator as unknown as { connection?: ConnectionLike }).connection) ||
    null;
