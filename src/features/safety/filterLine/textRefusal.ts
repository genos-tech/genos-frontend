/**
 * Why the server did not take a text or a file (MIP-3694): `422 {error, code, found}` from the
 * API, or `refusal: {code, error, found}` in the ack of the real-time server. A cropped photo the
 * server cannot process is refused the same way (MIP-3876).
 *
 * `found` is the word or link, for the writer alone: it is shown to them and goes nowhere else. So
 * a refusal is never a property of an error (errors are printed to the console); it is kept beside
 * the error, in a `WeakMap`.
 */

export type RefusalKind = "link" | "file" | "word" | "cropped";

export interface TextRefusal {
    kind: RefusalKind;
    found?: string;
}

const KINDS: Record<string, RefusalKind> = {
    filter_link: "link",
    filter_file: "file",
    filter_word: "word",
    picture_cropped: "cropped",
};

/** The refusal in an answer's body or an ack's `refusal`, or `null` for anything else. */
export const refusalFrom = (payload: unknown): TextRefusal | null => {
    const { code, found } = (payload ?? {}) as { code?: unknown; found?: unknown };
    if (typeof code !== "string" || !Object.prototype.hasOwnProperty.call(KINDS, code))
        return null;
    return { kind: KINDS[code], ...(typeof found === "string" && found ? { found } : {}) };
};

const refusals = new WeakMap<object, TextRefusal>();

/** Keeps the refusal in `payload` (if it is one) with the error that is about to be thrown. */
export const withRefusal = <E extends object>(error: E, payload: unknown): E => {
    const refusal = refusalFrom(payload);
    if (refusal) refusals.set(error, refusal);
    return error;
};

export const refusalOf = (error: unknown): TextRefusal | null =>
    (typeof error === "object" && error !== null && refusals.get(error)) || null;
