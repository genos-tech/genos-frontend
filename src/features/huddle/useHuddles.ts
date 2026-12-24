import { useEffect } from "react";

import { leaveHuddle } from "./huddle";
import { refreshLiveHuddles, setHuddleSession } from "./liveHuddles";

/** Every way of signing out empties this key of the browser's storage. */
const SIGNED_IN_KEY = "isSigningIn";

/**
 * Reads which chats have a huddle, for this person: on load and after a team switch (a reconnect
 * asks from the socket's side). Signed out, or replaced by another tab: the call ends, since
 * nobody could reach its controls any more (MIP-3532). Signed out in another tab of this browser:
 * it ends too (MIP-3658).
 */
export const useHuddles = (
    accessToken: string | null,
    userId: string | null,
    teamId: string | null,
    isReplaced: boolean
): void => {
    useEffect(() => {
        setHuddleSession(accessToken && userId ? { accessToken, userId } : null);
    }, [accessToken, userId]);

    const isSignedIn = Boolean(accessToken && userId);
    useEffect(() => {
        if (isSignedIn && teamId) void refreshLiveHuddles();
    }, [isSignedIn, userId, teamId]);

    useEffect(() => {
        if (!isSignedIn || isReplaced) leaveHuddle();
    }, [isSignedIn, isReplaced, userId]);

    // Another tab's sign-out leaves this tab's token and user as they are, so it is heard from
    // storage. Only this browser's: a call on another device goes on.
    useEffect(() => {
        const onStorage = (event: StorageEvent) => {
            if (event.key === SIGNED_IN_KEY && !event.newValue) leaveHuddle();
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, []);

    // Signing out takes the whole workspace away, and nothing above runs again: the call and the
    // markers end with it.
    useEffect(
        () => () => {
            leaveHuddle();
            setHuddleSession(null);
        },
        []
    );
};
