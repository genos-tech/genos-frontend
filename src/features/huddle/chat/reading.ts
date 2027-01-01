/**
 * How far the chat beside a call may be marked read (MIP-3960). The read mark covers everything up
 * to it, so it goes only as far as the unread messages that were all shown, one after the other.
 */
export type Row = { id: string; sender: { userId: string } | null };

/**
 * Where the unread messages begin, as an index; `rows.length` when nothing is unread. -1 when some
 * of them are not listed, so the mark must stay where it is.
 */
export const firstUnread = (
    rows: readonly Row[],
    lastReadId: string | null | undefined,
    unreadCount: number,
    isCounted: (row: Row) => boolean
): number => {
    const read = rows.findIndex((row) => row.id === lastReadId);
    if (read >= 0) return read + 1;
    // The mark is on a message that is not listed here: count back the server's unread ones.
    let left = unreadCount;
    let index = rows.length;
    while (index > 0 && left > 0) {
        index -= 1;
        if (isCounted(rows[index])) left -= 1;
    }
    return left > 0 ? -1 : index;
};

/** The newest message to mark read, or null when the mark must not move. */
export const readUpTo = (
    rows: readonly Row[],
    from: number,
    shown: ReadonlySet<string>,
    myId: string | null,
    isSaved: (id: string) => boolean
): string | null => {
    if (from < 0) return null;
    let mark: string | null = null;
    for (let index = from; index < rows.length; index += 1) {
        const row = rows[index];
        if (!shown.has(row.id) && row.sender?.userId !== myId) break;
        if (isSaved(row.id)) mark = row.id;
    }
    return mark;
};
