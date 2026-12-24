import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { openInApp, showAsWebPart, tellApp, webPartView } from "./webPart";
import { surfaceOf } from "./webPartAddress";

/**
 * Keeps a screen of the phone app on the part of the workspace it was opened for (MIP-3500). A
 * step to any other page is taken back and handed to the app, which has its own screen for it.
 */
export default function WebPartGuard() {
    const { pathname, search, hash } = useLocation();
    const navigate = useNavigate();
    const home = useRef(surfaceOf(pathname));
    const lastAddress = useRef(pathname + search + hash);

    useLayoutEffect(() => showAsWebPart(webPartView()), []);

    useLayoutEffect(() => {
        const address = pathname + search + hash;
        if (home.current && surfaceOf(pathname) === home.current) {
            lastAddress.current = address;
            return;
        }
        if (!home.current || !pathname.startsWith("/workspace")) {
            // Signed out, or no page for the app: nothing here is of use there.
            tellApp({ type: "close" });
            return;
        }
        navigate(lastAddress.current, { replace: true });
        if (!pathname.startsWith("/workspace/plans")) openInApp(address);
    }, [pathname, search, hash, navigate]);

    // The editor and pages inside a note open links with `window.open`: there are no tabs here.
    useEffect(() => {
        const original = window.open;
        window.open = (url) => {
            if (url) openInApp(url);
            return null;
        };
        return () => {
            window.open = original;
        };
    }, []);

    return null;
}
