import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { keepCaretInSight } from "./keepCaretInSight";
import { tellWhenDrawn } from "./tellWhenDrawn";
import { openInApp, showAsWebPart, tellApp, webPartView } from "./webPart";
import { surfaceOf } from "./webPartAddress";
// The controls of a page shown inside the app. This file is loaded only there.
import "./webPartControls.css";

const projectOf = (pathname: string): string | undefined =>
    /^\/workspace\/tasks\/project\/(\d+)/.exec(pathname)?.[1];

/**
 * Keeps a screen of the phone app on the part of the workspace it was opened for (MIP-3500). A
 * step to any other page is taken back and handed to the app, which has its own screen for it.
 */
export default function WebPartGuard() {
    const { pathname, search, hash } = useLocation();
    const navigate = useNavigate();
    const home = useRef(surfaceOf(pathname));
    const lastAddress = useRef(pathname + search + hash);
    const project = useRef(
        ["board", "setup", "project"].includes(webPartView()) ? projectOf(pathname) : undefined
    );
    const touched = useRef(false);

    useLayoutEffect(() => showAsWebPart(webPartView()), []);

    useEffect(() => tellWhenDrawn(), []);

    useEffect(() => keepCaretInSight(), []);

    useLayoutEffect(() => {
        const address = pathname + search + hash;
        // By itself the page goes to another project only when the one it was opened for is gone.
        if (!touched.current && project.current && projectOf(pathname) !== project.current) {
            tellApp({ type: "close" });
            return;
        }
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

    useEffect(() => {
        const touch = () => {
            touched.current = true;
        };
        const events = ["pointerdown", "keydown"] as const;
        events.forEach((name) => window.addEventListener(name, touch, true));
        return () => events.forEach((name) => window.removeEventListener(name, touch, true));
    }, []);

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
