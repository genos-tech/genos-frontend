import { useEffect, useRef } from "react";

/**
 * A Genos link clicked in another program reaches the Mac app (MIP-3779). The page opens it with
 * its own navigation, as for a clicked notification, so nothing is loaded again and unsent text
 * stays. Where it cannot, it answers false and the app loads the address.
 *
 * `linkBrowser` (MIP-3655) is read as the page loads, so that one is loaded.
 */
export const opensInPage = (path: string, from: string): boolean => {
    const to = new URL(path, "http://app.invalid");
    return (
        from.startsWith("/workspace") &&
        /^\/workspace(\/|$)/.test(to.pathname) &&
        !to.searchParams.has("linkBrowser")
    );
};

/** Does nothing in a browser, or in an app older than `onOpen`. */
export const useDesktopOpenLinks = (navigate: (path: string) => void, signedIn: boolean): void => {
    // The router's function changes with every move; the handler is given once.
    const go = useRef(navigate);
    useEffect(() => {
        go.current = navigate;
    }, [navigate]);

    useEffect(() => {
        if (!signedIn) return;
        return window.genosDesktop?.onOpen?.((path) => {
            if (!opensInPage(path, window.location.pathname)) return false;
            go.current(path);
            return true;
        });
    }, [signedIn]);
};
