import { useEffect, useRef } from "react";

import { useAuth } from "../../context/authState";
import { answerSignIn } from "./appSignIn";

/**
 * Lets the desktop app finish a browser sign-in in this page, signed in or not. Renders nothing,
 * and does nothing in a browser.
 */
export const DesktopSignInBridge = () => {
    const { accessToken } = useAuth();
    const token = useRef(accessToken);
    useEffect(() => {
        token.current = accessToken;
    }, [accessToken]);

    useEffect(
        () => window.genosDesktop?.onSignIn?.((question) => answerSignIn(token.current, question)),
        []
    );

    return null;
};
