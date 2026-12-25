import { useCallback, useSyncExternalStore } from "react";
import type { ThreadStore } from "@blocknote/core/comments";

/** Count of non-deleted, unresolved threads — what the badge shows. Kept in
 *  sync with the store via `useSyncExternalStore` (the store's `subscribe`
 *  fires on every Yjs thread change). */
export const useOpenThreadCount = (threadStore: ThreadStore | undefined | null): number => {
    // Memoized so React doesn't unsubscribe/resubscribe to the store on every
    // render (a bare inline arrow here is a fresh reference each commit).
    const subscribe = useCallback(
        (onChange: () => void) => threadStore?.subscribe(() => onChange()) ?? (() => {}),
        [threadStore]
    );
    const getSnapshot = useCallback(() => {
        let count = 0;
        for (const thread of threadStore?.getThreads().values() ?? []) {
            if (!thread.deletedAt && !thread.resolved) {
                count++;
            }
        }
        return count;
    }, [threadStore]);
    return useSyncExternalStore(subscribe, getSnapshot);
};
