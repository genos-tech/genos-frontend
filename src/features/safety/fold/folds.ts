/** Consecutive messages of one blocked person. */
export type FoldedRun = { keys: string[]; name: string; open: boolean };

/** `first`: the row that carries the run's line. The others are drawn only when it is open. */
export type Fold = { first: boolean; run: FoldedRun };

type Said = { key: string; userId: string; userName: string; fromBlocked?: boolean };

/**
 * The folded rows, by index. A row never leaves the list, so the indexes that scrolling, jumping
 * and reading go by stay true. A run is open when any of its messages was opened: one that
 * arrives live joins it as it is.
 */
export const computeFolds = <T>(
    rows: readonly T[],
    describe: (row: T) => Said | null,
    isFolded: (userId: string, fromBlocked?: boolean) => boolean,
    opened: ReadonlySet<string>,
    /** A run never crosses a date line. */
    startsNew: (index: number) => boolean
): ReadonlyMap<number, Fold> => {
    const folds = new Map<number, Fold>();
    let last: { userId: string; run: FoldedRun } | null = null;
    for (let index = 0; index < rows.length; index++) {
        const said = describe(rows[index]);
        if (!said || !isFolded(said.userId, said.fromBlocked)) {
            last = null;
            continue;
        }
        const first: boolean = last?.userId !== said.userId || startsNew(index);
        if (first || !last) {
            last = { userId: said.userId, run: { keys: [], name: said.userName, open: false } };
        }
        last.run.keys.push(said.key);
        last.run.open ||= opened.has(said.key);
        folds.set(index, { first, run: last.run });
    }
    return folds;
};
