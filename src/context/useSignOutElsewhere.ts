import { useEffect } from "react";

import { useLatestRef } from "../hooks/common/useLatestRef";

const SIGNED_IN_KEY = "isSigningIn";

/**
 * Calls `onSignOut` when another tab of this browser has signed out (MIP-3664).
 *
 * Every sign-out (the menu, a refused renewal, the team page, an invite for another account) sets
 * the key to "". Only that counts. A sign-in that replaces the session (another person, the demo)
 * clears or removes the key instead, and `useMyself` freezes this tab behind its reload notice.
 *
 * The storage is read again as the event is handled: a tab that was asleep may hear of the
 * sign-out after somebody has signed in again, and must then leave the new session alone.
 */
export const useSignOutElsewhere = (isSignedIn: boolean, onSignOut: () => void): void => {
    const latest = useLatestRef({ isSignedIn, onSignOut });
    useEffect(() => {
        const check = () => {
            if (localStorage.getItem(SIGNED_IN_KEY) === "") latest.current.onSignOut();
        };
        const onStorage = (event: StorageEvent) => {
            if (event.key === SIGNED_IN_KEY && event.newValue === "") check();
        };
        // A page in the back/forward cache, or a suspended one, can miss the event.
        const onReturn = () => {
            if (document.visibilityState !== "hidden" && latest.current.isSignedIn) check();
        };
        window.addEventListener("storage", onStorage);
        window.addEventListener("pageshow", onReturn);
        document.addEventListener("visibilitychange", onReturn);
        return () => {
            window.removeEventListener("storage", onStorage);
            window.removeEventListener("pageshow", onReturn);
            document.removeEventListener("visibilitychange", onReturn);
        };
    }, [latest]);
};
