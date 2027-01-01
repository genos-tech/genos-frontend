import { useCallback, useEffect, useRef, useState } from "react";

/**
 * `useBusyAction` for a list of rows (MIP-4239): one run at a time per key, and `isBusy(key)` for
 * the `loading` of the control that started it. Other rows stay usable.
 */
export const useBusyKeys = () => {
    const [busy, setBusy] = useState<ReadonlySet<string | number>>(new Set());
    const running = useRef(new Set<string | number>());
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const run = useCallback(
        async <T>(key: string | number, action: () => Promise<T> | T): Promise<T | undefined> => {
            if (running.current.has(key)) return undefined;
            running.current.add(key);
            setBusy(new Set(running.current));
            try {
                return await action();
            } finally {
                running.current.delete(key);
                if (mounted.current) setBusy(new Set(running.current));
            }
        },
        []
    );

    const isBusy = useCallback((key: string | number) => busy.has(key), [busy]);

    return { isBusy, run, anyBusy: busy.size > 0 };
};
