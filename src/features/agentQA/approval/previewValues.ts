// Pure value formatting the structured approval previews share (split from
// `previewHelpers`, which keeps only the components).

export const asString = (v: unknown): string | undefined =>
    typeof v === "string" || typeof v === "number" ? String(v) : undefined;

/**
 * A value as the card prints it. '', null and an empty list are the tools'
 * "clear this" sentinels, so they read as `cleared` and never as a blank.
 */
export const placeValue = (v: unknown, cleared: string): string => {
    if (v === "" || v === null || (Array.isArray(v) && v.length === 0)) return cleared;
    if (Array.isArray(v)) return v.map(String).join(", ");
    return String(v);
};

/**
 * `old → new` when the event carries a snapshot of the present value (the
 * backend adds it as `current.<field>`; null means "unset"), and just the
 * new value when it does not.
 */
export const diffValue = (proposed: unknown, current: unknown, cleared: string): string =>
    current === undefined
        ? placeValue(proposed, cleared)
        : `${placeValue(current, cleared)} → ${placeValue(proposed, cleared)}`;

/** What is left of an object without the named keys, and without what is not set. */
export const without = (fields: object, known: readonly string[]): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(fields).filter(
            ([k, v]) => v !== undefined && v !== null && !known.includes(k)
        )
    );

// Direction overrides, zero-width spaces and "tag" letters: they change or hide words without
// showing. The joiners of emoji, Persian and Hindi, and the marks of Arabic, are ordinary, and so
// are the tag letters of a flag emoji (Scotland).
const HIDDEN_CHARACTERS =
    /[\u202A-\u202E\u2066-\u2069\u200B\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]/u;
const FLAG_TAGS = /\u{1F3F4}[\u{E0061}-\u{E007A}]{1,6}\u{E007F}/gu;

/** Whether any text of a call holds characters a person cannot see. */
export const hasHiddenCharacters = (args: unknown): boolean =>
    HIDDEN_CHARACTERS.test(
        (JSON.stringify(args, (k, v) => (k === "current" ? undefined : v)) ?? "").replace(
            FLAG_TAGS,
            ""
        )
    );

/** `2026-11-06T09:00:00+09:00` -> `2026-11-06 09:00`: already the user's own time. */
export const shortTime = (iso: string): string => iso.slice(0, 16).replace("T", " ");

export interface LinkEntry {
    url: string;
    title: string;
}

/**
 * The `links` of a task call as `{url, title}` rows: a link set the model sent
 * (`[{url, title}]`, a bare URL is read as one) or the present links the card
 * is told of (`current.links`). Anything that is not a link is left out, and a
 * link with no title is shown by its URL.
 */
export const linkEntries = (v: unknown): LinkEntry[] => {
    if (!Array.isArray(v)) return [];
    const out: LinkEntry[] = [];
    for (const item of v) {
        const row = typeof item === "string" ? { url: item } : item;
        if (!row || typeof row !== "object") continue;
        const { url, title } = row as { url?: unknown; title?: unknown };
        if (typeof url !== "string" || !url) continue;
        out.push({ url, title: typeof title === "string" && title ? title : url });
    }
    return out;
};
