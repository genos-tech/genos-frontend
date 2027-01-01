import { useEffect, useState } from "react";

import { fetchAppleSignIn } from "../services/signInProviders";
import { appleSignInRemembered, rememberAppleSignIn } from "../utils/appleSignInHint";

/** Whether to show the Apple button on the sign-in page. */
export const useAppleSignIn = (): boolean => {
    const [on, setOn] = useState(appleSignInRemembered);
    useEffect(() => {
        let cancelled = false;
        void fetchAppleSignIn().then((answer) => {
            rememberAppleSignIn(answer);
            if (!cancelled) setOn(answer);
        });
        return () => {
            cancelled = true;
        };
    }, []);
    return on;
};
