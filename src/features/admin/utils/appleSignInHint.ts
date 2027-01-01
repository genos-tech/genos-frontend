// The server's last answer, so the button does not push the form down a moment after the page
// opened.
const KEY = "genosAppleSignIn";

export const appleSignInRemembered = (): boolean => {
    try {
        return localStorage.getItem(KEY) === "1";
    } catch {
        return false;
    }
};

export const rememberAppleSignIn = (on: boolean): void => {
    try {
        if (on) localStorage.setItem(KEY, "1");
        else localStorage.removeItem(KEY);
    } catch {
        /* a hint only */
    }
};
