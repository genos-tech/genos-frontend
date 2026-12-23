import { useCallback, useEffect, useRef, useState } from "react";

/**
 * One click, one run, with a "working" flag for the button that started it (MIP-2919). Joy's
 * `loading` on the button shows the spinner and disables it, so a second click cannot start a
 * second request; the ref guards the gap before the first render of `busy`.
 *
 * `release` gives the button back while a run is still going, when what it was started for is no
 * longer on screen (MIP-3476).
 *
 * `keepBusy` is for a click that ends by leaving the page (an OAuth redirect): when it returns
 * true for the result, the button stays busy instead of flashing back before the navigation.
 */
export const useBusyAction = () => {
    const [busy, setBusy] = useState(false);
    const running = useRef(false);
    const mounted = useRef(true);
    // Which run owns the flag: a released run that ends late must not clear a newer one.
    const current = useRef(0);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const run = useCallback(
        async <T>(
            action: () => Promise<T>,
            keepBusy?: (result: T) => boolean
        ): Promise<T | undefined> => {
            if (running.current) return undefined;
            running.current = true;
            const mine = ++current.current;
            setBusy(true);
            let keep = false;
            try {
                const result = await action();
                keep = keepBusy?.(result) ?? false;
                return result;
            } finally {
                if (!keep && mine === current.current) {
                    running.current = false;
                    if (mounted.current) setBusy(false);
                }
            }
        },
        []
    );

    const release = useCallback(() => {
        current.current += 1;
        running.current = false;
        setBusy(false);
    }, []);

    return { busy, run, release };
};
