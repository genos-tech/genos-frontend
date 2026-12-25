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
 * A closing page fires `pagehide` and then turns hidden: that second one is not reported, so
 * nothing is sent twice.
 *
 * The latest callbacks are kept in a ref: pass fresh closures freely.
 */
export function useLeavingPage(onHidden: () => void, onPageHide: () => void): void {
    const latest = useRef({ onHidden, onPageHide });
    latest.current = { onHidden, onPageHide };
    useEffect(() => {
        let gone = false;
        const hidden = () => {
            if (document.visibilityState === "hidden" && !gone) latest.current.onHidden();
        };
        const leaving = () => {
            gone = true;
            latest.current.onPageHide();
        };
        // Back from the browser's page cache.
        const back = () => (gone = false);
        document.addEventListener("visibilitychange", hidden);
        window.addEventListener("pagehide", leaving);
        window.addEventListener("pageshow", back);
        return () => {
            document.removeEventListener("visibilitychange", hidden);
            window.removeEventListener("pagehide", leaving);
            window.removeEventListener("pageshow", back);
        };
    }, []);
}
