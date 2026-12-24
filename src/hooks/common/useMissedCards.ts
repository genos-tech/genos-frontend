import { useEffect, useRef } from "react";

import { heardUntil, isLive, onLiveChange } from "../../services/channel/liveConnection";
import { findMissed, missedSummary } from "../../services/notifications/missedCards";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import type { UserProps } from "../../types/admin";
import type { ChatManagementState } from "../chats/useChatManagement";
import { useLatestRef } from "./useLatestRef";
import type { TeamManagementState } from "./useTeamManagement";

/**
 * In the Mac app, after the live connection was away: raise the cards for what it did not hear
 * (MIP-3690). A browser gets these as pushes, kept for it until it is back.
 */
export const useMissedCards = (props: {
    myself: UserProps;
    accessToken: string | null;
    manager: NotificationManager;
    useCM: ChatManagementState;
    useTEM: TeamManagementState;
}): void => {
    const { manager, accessToken } = props;
    const { userId, teamId } = props.myself;
    const latest = useLatestRef(props);
    const askRef = useRef<() => void>(() => {});

    useEffect(() => {
        if (!window.genosDesktop || !userId) return;
        // 0: nothing is missing.
        let since = 0;
        let drops = 0;
        let asking = false;
        // Called for again while the server was still answering.
        let again = false;
        let gone = false;
        const ask = async () => {
            if (!since || !isLive()) return;
            if (asking) {
                again = true;
                return;
            }
            asking = true;
            again = false;
            const from = since;
            const dropsBefore = drops;
            const missed = await findMissed({ ...latest.current, since: from });
            asking = false;
            if (gone) return;
            // Kept, and asked again with the next connection or token.
            if (!missed) {
                if (again) void ask();
                return;
            }
            if (drops === dropsBefore) since = 0;
            manager.catchUp(missed, (places) => missedSummary(from, places));
            // It dropped again while the server answered.
            if (since) void ask();
        };
        askRef.current = () => void ask();
        const off = onLiveChange(() => {
            if (isLive()) return void ask();
            drops++;
            since ||= heardUntil();
        });
        return () => {
            gone = true;
            askRef.current = () => {};
            off();
        };
    }, [userId, teamId, manager, latest]);

    // A computer that wakes connects before its expired token is renewed.
    useEffect(() => {
        askRef.current();
    }, [accessToken]);
};
