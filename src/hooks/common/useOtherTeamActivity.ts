import { useEffect, useRef } from "react";

import {
    OTHER_TEAM_ACTIVITY_EVENT,
    type OtherTeamActivity,
} from "../../features/chat/services/handleV3Activity";
import { readTeamChat } from "../../features/chat/services/readTeamChat";
import { inWebPart } from "../../features/webPart/webPart";
import { whenApiAnswers } from "../../services/api";
import { linkMessageToActivity, waitForCard } from "../../services/notifications/cardReceipts";
import { NEWS_MS } from "../../services/notifications/inboxNotice";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import {
    buildActivityIntent,
    type KnownChats,
    type KnownPeople,
} from "../../services/notifications/notificationRouter";
import { fromOtherTeam } from "../../services/notifications/otherTeam";
import { isAnotherWindowInUse, isWindowInUse } from "../../services/notifications/windowInUse";
import type { UserProps } from "../../types/admin";
import type { OtherTeams } from "./useOtherTeams";

interface OtherTeamActivityArgs {
    myself: UserProps;
    accessToken: string | null;
    manager: NotificationManager | null | undefined;
    teams: OtherTeams;
}

/** A failed read is tried again when the API answers, this often. */
const TRIES = 4;

const NO_CHATS: KnownChats = { allChats: [] };

/**
 * The message for a mention, a comment, a reaction and the like in a team that is not open
 * (MIP-4154). The open team's go through `setupWebSocketHandlers`; the page keeps no list of the
 * other ones, so it asks for the team's and the chat's name here. Nothing is stored.
 */
export const useOtherTeamActivity = (args: OtherTeamActivityArgs): void => {
    const latest = useRef(args);
    latest.current = args;

    useEffect(() => {
        // A screen of the phone app: the app has its own notices.
        if (typeof window === "undefined" || inWebPart()) return;
        let stopped = false;

        /** `carded`: whether a push showed its card since it was heard. */
        const tell = async (
            told: OtherTeamActivity,
            heardAt: number,
            tries = TRIES,
            carded: () => boolean = () => false
        ) => {
            const { myself, accessToken, manager, teams } = latest.current;
            if (!accessToken || !myself.userId || !manager) return;
            const { activity, people } = told;
            const known: KnownPeople = { teamMemberProfiles: people };
            // Most rows announce nothing: no request for those.
            const plain = buildActivityIntent(activity, myself, known, NO_CHATS);
            if (!plain) return;
            const teamId = activity.teamId ?? "";
            const team = await teams.find(teamId);
            if (team === undefined) {
                // The server kept the person's iPhone quiet, because this page shows it.
                if (tries <= 1) return;
                let shown = false;
                const { id: tag, pushKey, messageId } = plain;
                void waitForCard({ tag, pushKey, messageId }, NEWS_MS).then((came) => {
                    shown = came;
                });
                const isCarded = () => shown || carded();
                whenApiAnswers(() => {
                    if (stopped || isCarded() || Date.now() - heardAt > NEWS_MS) return;
                    void tell(told, heardAt, tries - 1, isCarded);
                });
                return;
            }
            // Not a member: the team cannot be opened.
            if (!team) return;
            const chat = told.channelId ? await readTeamChat(accessToken, told.channelId) : null;
            const intent = buildActivityIntent(
                // Without its name the chat is "Group": better than no message.
                told.channelId ? { ...activity, chatName: chat?.chatName ?? "" } : activity,
                myself,
                known,
                chat ? { allChats: [chat] } : NO_CHATS
            );
            if (!intent || stopped) return;
            // The person may have gone there meanwhile.
            const isOpen = latest.current.myself.teamId === teamId;
            const open = (path: string) => void teams.openIn(team, path);
            manager.notify(
                isOpen ? intent : fromOtherTeam(intent, { teamName: team.teamName, open })
            );
        };

        const onActivity = (event: Event) => {
            const told = (event as CustomEvent<OtherTeamActivity>).detail;
            const { activityId, messageUniqueKey } = told.activity;
            // The push is named after the row, and the row says that a reply is for this person.
            if (messageUniqueKey) {
                linkMessageToActivity(String(messageUniqueKey), String(activityId));
            }
            if (!isWindowInUse() && isAnotherWindowInUse()) return;
            tell(told, Date.now()).catch((err) =>
                console.warn("[notifications] other team's activity", err)
            );
        };

        window.addEventListener(OTHER_TEAM_ACTIVITY_EVENT, onActivity);
        return () => {
            stopped = true;
            window.removeEventListener(OTHER_TEAM_ACTIVITY_EVENT, onActivity);
        };
    }, []);
};
