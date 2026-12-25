/**
 * A write that may outlive the page (MIP-3840). Closing a tab or reloading cancels an ordinary
 * request; with `keepalive` the browser finishes this one. Nobody is left to read the answer, so
 * the caller keeps its own record of the words (`unsavedTaskBody`, `unsavedNoteBody`) until a
 * later visit sees that the server has them.
 */

// The browser allows 64 KiB of such bodies at a time, and refuses a bigger one outright.
const KEEPALIVE_LIMIT_BYTES = 60_000;

export const sendAsPageGoes = (
    accessToken: string | null,
    method: "PUT" | "PATCH",
    path: string,
    body: unknown
): void => {
    if (!accessToken) return;
    const text = JSON.stringify(body);
    void fetch(`${String(import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, "")}${path}`, {
        method,
        keepalive: new Blob([text]).size <= KEEPALIVE_LIMIT_BYTES,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: text,
    }).catch(() => {
        // The record of the words is still there.
    });
};
