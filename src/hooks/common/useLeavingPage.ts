import { useEffect, useRef } from "react";

/**
 * The moments after which this page may get no further turn (MIP-3840).
 *
 * `onHidden`: the page is no longer in front (another tab or app, the phone's app switcher). It
 * may be ended later without a word, so what is unsaved goes now.
 *
 * `onPageHide`: the tab is closing or the page is reloading. Only work that needs no later turn,
 * and requests made to outlive the page (`sendAsPageGoes`).
 *
 * The latest callbacks are kept in a ref: pass fresh closures freely.
 */
export function useLeavingPage(onHidden: () => void, onPageHide: () => void): void {
    const latest = useRef({ onHidden, onPageHide });
    latest.current = { onHidden, onPageHide };
    useEffect(() => {
        const hidden = () => {
            if (document.visibilityState === "hidden") latest.current.onHidden();
        };
        const leaving = () => latest.current.onPageHide();
        document.addEventListener("visibilitychange", hidden);
        window.addEventListener("pagehide", leaving);
        return () => {
            document.removeEventListener("visibilitychange", hidden);
            window.removeEventListener("pagehide", leaving);
        };
    }, []);
}
