import { useEffect, useRef } from "react";

import { CaptureSession, saveCapture } from "./saveCapture";

/**
 * Lets the desktop app's quick capture save while a person is signed in. Renders nothing, and
 * does nothing in a browser.
 */
export const DesktopCaptureBridge = ({ accessToken, teamId, userId }: CaptureSession) => {
    // Read at the moment of saving: the token is replaced every few minutes.
    const session = useRef<CaptureSession>({ accessToken, teamId, userId });
    useEffect(() => {
        session.current = { accessToken, teamId, userId };
    }, [accessToken, teamId, userId]);

    const signedIn = Boolean(accessToken && teamId && userId);
    useEffect(() => {
        if (!signedIn) return;
        return window.genosDesktop?.onCapture((request) => saveCapture(session.current, request));
    }, [signedIn]);

    return null;
};
