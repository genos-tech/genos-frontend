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

/** The people and groups a document mentions. */
const mentionedIn = (node: unknown, into = new Set<string>()): Set<string> => {
    if (Array.isArray(node)) node.forEach((child) => mentionedIn(child, into));
    else if (node && typeof node === "object") {
        const { type, props } = node as { type?: unknown; props?: Record<string, unknown> };
        if (type === "mention" && props?.userId) into.add(`user:${String(props.userId)}`);
        if (type === "mentionGroup" && props?.groupId) into.add(`group:${String(props.groupId)}`);
        Object.values(node).forEach((child) => mentionedIn(child, into));
    }
    return into;
};

/** True when `body` does not mention the same people as the stored copy (its `bodyFingerprint`).
 *  Telling them is up to whoever reads the save's answer, and nobody reads this one: such a body
 *  is left to the kept copy, whose save on the next open does tell them. */
export const mentionsChanged = (body: unknown, storedFingerprint: string): boolean => {
    const now = mentionedIn(body);
    const before = mentionedIn(storedFingerprint ? JSON.parse(storedFingerprint) : []);
    return now.size !== before.size || [...now].some((who) => !before.has(who));
};
