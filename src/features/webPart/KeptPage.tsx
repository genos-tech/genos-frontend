/**
 * The phone app starts this web app once and then only sends it from page to page (MIP-3847). Here:
 * hearing where to go next. Each address goes through `WebPartEntry` again, which takes the whole
 * workspace down first, so nothing of the page before is left when the next one is drawn.
 *
 * Nothing runs without a visit number in the address: a browser, and an app that opens one view per
 * screen, see no difference.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { FROM_APP_EVENT, keptVisit, startVisit, tellApp, WEB_PART_PREFIX } from "./webPart";

/** The address of the app's next page, or null when the message says nothing of one. */
const wanted = (data: unknown): string | null => {
    try {
        const message = JSON.parse(String(data)) as { type?: unknown; path?: unknown } | null;
        const path = message?.type === "open" ? message.path : null;
        return typeof path === "string" && path.startsWith(`${WEB_PART_PREFIX}/`) ? path : null;
    } catch {
        return null;
    }
};

export const KeptPage = () => {
    const { pathname, search } = useLocation();
    const navigate = useNavigate();
    const go = useRef(navigate);
    go.current = navigate;

    // In the commit that takes the workspace down, after it is gone: what it still says carries the
    // number of its own visit.
    useLayoutEffect(() => {
        if (!pathname.startsWith(`${WEB_PART_PREFIX}/`)) return;
        const visit = new URLSearchParams(search).get("kept");
        if (visit !== null && /^\d{1,9}$/.test(visit)) startVisit(Number(visit));
    }, [pathname, search]);

    useEffect(() => {
        if (keptVisit() === null) return;
        const heard = (event: Event) => {
            const path = wanted((event as MessageEvent).data);
            if (path) go.current(path, { replace: true });
        };
        window.addEventListener(FROM_APP_EVENT, heard);
        tellApp({ type: "ready", listening: true });
        return () => window.removeEventListener(FROM_APP_EVENT, heard);
    }, []);

    return null;
};
