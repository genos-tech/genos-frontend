import { useEffect } from "react";

import { leaveHuddle } from "./huddle";
import { refreshLiveHuddles, setHuddleSession } from "./liveHuddles";

/**
 * Reads which chats have a huddle, for this person: on load and after a team switch (a reconnect
 * asks from the socket's side). Signed out, or replaced by another tab: the call ends, since
 * nobody could reach its controls any more (MIP-3532).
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
