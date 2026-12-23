import { KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";

import { NOTE_FILTER_INSIDE_ATTR } from "../../tags/NoteTagFilterMenu";

/**
 * The open/closed state of the notes sidebar's filter results (MIP-1435).
 *
 * The words stay in the field, so "closed" means the list of results gives way to the tree and
 * the field is still filled. Typing, a click on the field, ArrowDown and "/" open it again.
 * It closes when:
 *   - a result is opened (`onOpened`);
 *   - a click or a tap lands anywhere outside the field and the results (the editor, a tab,
 *     the blank area under the list; capture phase, so a click that something stops still
 *     counts). It is the click and not the pointer going DOWN on purpose: closing swaps the
 *     results for the families, and on a phone the click that finishes the same tap would then
 *     land on whatever row appeared under the finger and open it;
 *   - the words are cleared: Escape in the field (see `NoteSearchBar`), or Escape on a result,
 *     which also clears the tag filter and puts the focus back in the field instead of dropping
 *     it on the page.
 *
 * The field and the results count as "inside", and so does the tag menu (MIP-3276), which is
 * portaled and so marked with an attribute instead. The results hold no portaled menu (a result's
 * star is a plain button), so a DOM `contains` check is enough for them.
 */
export const useNoteFilter = () => {
    const [query, setQueryState] = useState("");
    const [open, setOpen] = useState(true);
    // MIP-3276: tags picked as a filter. They make the results appear on their own, with or
    // without words, and they belong to the field's group: a click on a chip is "inside".
    const [tagIds, setTagIds] = useState<number[]>([]);
    const barRef = useRef<HTMLDivElement | null>(null);
    const resultsRef = useRef<HTMLUListElement | null>(null);

    const active = query.trim().length > 0 || tagIds.length > 0;
    const visible = active && open;

    const setQuery = useCallback((value: string) => {
        setQueryState(value);
        setOpen(true);
    }, []);
    const reopen = useCallback(() => setOpen(true), []);
    const toggleTag = useCallback((tagId: number) => {
        setTagIds((prev) =>
            prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
        );
        setOpen(true);
    }, []);
    const clearTags = useCallback(() => setTagIds([]), []);

    const focusField = useCallback(() => {
        barRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    }, []);

    useEffect(() => {
        if (!visible) return;
        const onClick = (event: Event) => {
            const target = event.target as Node | null;
            if (!target) return;
            if (barRef.current?.contains(target) || resultsRef.current?.contains(target)) return;
            // The tag menu is portaled out of the bar, but it is the bar's.
            if ((target as Element).closest?.(`[${NOTE_FILTER_INSIDE_ATTR}]`)) return;
            setOpen(false);
        };
        document.addEventListener("click", onClick, true);
        return () => document.removeEventListener("click", onClick, true);
    }, [visible]);

    /**
     * A result was opened. `viaKeyboard` (Enter on the row: its click has `detail` 0): the row
     * the focus was on is about to go, so the focus goes back to the field and not to the page.
     */
    const onOpened = useCallback(
        (viaKeyboard: boolean) => {
            setOpen(false);
            if (viaKeyboard) focusField();
        },
        [focusField]
    );

    const onResultsKeyDown = useCallback(
        (event: KeyboardEvent<HTMLElement>) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            setQuery("");
            clearTags();
            focusField();
        },
        [focusField, setQuery, clearTags]
    );

    return {
        query,
        setQuery,
        active,
        visible,
        reopen,
        tagIds,
        toggleTag,
        clearTags,
        barRef,
        resultsRef,
        onOpened,
        onResultsKeyDown,
    };
};
