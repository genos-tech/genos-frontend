import { useEffect, useState } from "react";

import { fetchAppleSignIn } from "../services/signInProviders";

// The last answer, so the button does not push the form down a moment after the page opened.
const KEY = "genosAppleSignIn";

const remembered = (): boolean => {
    try {
        return localStorage.getItem(KEY) === "1";
    } catch {
        return false;
    }
};

const remember = (on: boolean): void => {
    try {
        if (on) localStorage.setItem(KEY, "1");
        else localStorage.removeItem(KEY);
    } catch {
        /* a hint only */
    }
};

/** Whether to show the Apple button on the sign-in page. */
export const useAppleSignIn = (): boolean => {
    const [on, setOn] = useState(remembered);
    useEffect(() => {
        let cancelled = false;
        void fetchAppleSignIn().then((answer) => {
            remember(answer);
            if (!cancelled) setOn(answer);
        });
        return () => {
            cancelled = true;
        };
    }, []);
    return on;
};
