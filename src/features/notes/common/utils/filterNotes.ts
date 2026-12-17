import { compareText } from "../../../../i18n/collate";

/**
 * "Which notes match what I typed?" for the notes sidebar's filter field (MIP-1431).
 *
 * Titles only, over the lists the sidebar already holds: no request, no wait. Spotlight
 * (which reads note text) stays the way to find a note by what is in it.
 *
 * A note matches when EVERY word of the query is somewhere in its title, in any order, with
 * case, width (Ａ/A) and accents of the compatibility kind folded (NFKC + lower case). A
 * title that starts with the query comes first, then one that has a word starting with it,
 * then the rest; the most recently updated first inside each.
 *
 * MIP-3276: a tag filter narrows the same list. A note passes when it carries ANY of the chosen
 * tags (a "Decision" or a "Plan" is what people look for, not both at once), and the words, if
 * there are any, must match as well. With tags and no words, every tagged note is a hit, newest
 * first.
 */

type TitledNote = { noteId: number; title?: string | null; tsUpdated?: string | null };

export type NoteFilterHit<N extends TitledNote> = { noteType: number; note: N };

const fold = (text: string): string => text.normalize("NFKC").toLowerCase();

/** The words of a query, folded. Empty for a query of nothing but whitespace. */
export const queryWords = (query: string): string[] =>
    fold(query)
        .split(/\s+/)
        .filter((word) => word.length > 0);

const WORD_START = /[\s\-_/.,:;()[\]{}'"‘’“”「」『』・]/;

/** 0 starts the title, 1 starts a word in it, 2 is somewhere inside. */
const rank = (title: string, words: readonly string[]): number => {
    const first = words[0];
    if (title.startsWith(first)) return 0;
    const at = title.indexOf(first);
    return at > 0 && WORD_START.test(title[at - 1]) ? 1 : 2;
};

export type NoteTagFilter = {
    /** The tags the person picked; none means no tag filter. */
    tagIds: readonly number[];
    /** The tags a note carries (the store's `tagIdsOf`). */
    tagIdsOf: (noteType: number, noteId: number) => readonly number[];
};

export const filterNotesByTitle = <N extends TitledNote>(
    query: string,
    groups: readonly { noteType: number; notes: readonly N[] }[],
    limit = 50,
    tagFilter?: NoteTagFilter
): { hits: NoteFilterHit<N>[]; total: number } => {
    const words = queryWords(query);
    const wanted = tagFilter && tagFilter.tagIds.length ? new Set(tagFilter.tagIds) : null;
    if (words.length === 0 && !wanted) return { hits: [], total: 0 };

    const seen = new Set<string>();
    const scored: { hit: NoteFilterHit<N>; rank: number; title: string }[] = [];
    for (const { noteType, notes } of groups) {
        for (const note of notes) {
            const key = `${noteType}:${note.noteId}`;
            if (seen.has(key)) continue;
            if (
                wanted &&
                !tagFilter!.tagIdsOf(noteType, note.noteId).some((id) => wanted.has(id))
            ) {
                continue;
            }
            const title = fold(note.title ?? "");
            if (!words.every((word) => title.includes(word))) continue;
            seen.add(key);
            scored.push({
                hit: { noteType, note },
                rank: words.length ? rank(title, words) : 0,
                title,
            });
        }
    }
    scored.sort(
        (a, b) =>
            a.rank - b.rank ||
            (b.hit.note.tsUpdated ?? "").localeCompare(a.hit.note.tsUpdated ?? "") ||
            compareText(a.title, b.title)
    );
    return { hits: scored.slice(0, limit).map((s) => s.hit), total: scored.length };
};
