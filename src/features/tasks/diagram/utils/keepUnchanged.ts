/**
 * A redraw that keeps the old object of every card and line that would look the same (MIP-3164),
 * so React and React Flow skip it: rendering all cards of a large milestone takes most of a
 * second. "The same" is every field the new build sets, compared as JSON. Functions are left
 * out of that comparison: a card's handlers act on its own task id whichever build made them.
 *
 * A card that only moved is a new object that keeps its data and measured size (MIP-3181): the
 * card is not rendered again, and React Flow does not measure it and its handles again.
 */
export const keepUnchanged = <T extends { id: string; data?: unknown; measured?: unknown }>(
    prev: T[],
    next: T[]
): T[] => {
    const before = new Map(prev.map((item) => [item.id, item]));
    return next.map((item) => {
        const old = before.get(item.id);
        if (!old) return item;
        const same = (Object.keys(item) as (keyof T)[]).every(
            (key) => JSON.stringify(old[key]) === JSON.stringify(item[key])
        );
        if (same) return old;
        if (item.data === undefined || JSON.stringify(old.data) !== JSON.stringify(item.data)) {
            return item;
        }
        return { ...item, data: old.data, ...(old.measured ? { measured: old.measured } : null) };
    });
};

/**
 * A card draws from its data alone, so a layout that only moves it must not render it
 * again (MIP-3181): React Flow passes the position as a prop too.
 */
export const sameCardData = (a: { data: unknown }, b: { data: unknown }) => a.data === b.data;
