/**
 * A redraw that keeps the old object of every card and line that would look the same (MIP-3164),
 * so React and React Flow skip it: rendering all cards of a large milestone takes most of a
 * second. "The same" is every field the new build sets, compared as JSON. Functions are left
 * out of that comparison: a card's handlers act on its own task id whichever build made them.
 */
export const keepUnchanged = <T extends { id: string }>(prev: T[], next: T[]): T[] => {
    const before = new Map(prev.map((item) => [item.id, item]));
    return next.map((item) => {
        const old = before.get(item.id);
        if (!old) return item;
        const same = (Object.keys(item) as (keyof T)[]).every(
            (key) => JSON.stringify(old[key]) === JSON.stringify(item[key])
        );
        return same ? old : item;
    });
};
