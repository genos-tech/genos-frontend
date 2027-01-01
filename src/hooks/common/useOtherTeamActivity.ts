import { useEffect, useRef } from "react";

import {
    OTHER_TEAM_ACTIVITY_EVENT,
    type OtherTeamActivity,
} from "../../features/chat/services/handleV3Activity";
import { readTeamChat, type TeamChat } from "../../features/chat/services/readTeamChat";
import { inWebPart } from "../../features/webPart/webPart";
import { whenApiAnswers } from "../../services/api";
import { linkMessageToActivity, waitForCard } from "../../services/notifications/cardReceipts";
import { NEWS_MS } from "../../services/notifications/inboxNotice";
import {
    intentOfMessage,
    OTHER_TEAM_MESSAGE_EVENT,
} from "../../services/notifications/messageIntent";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import {
    buildActivityIntent,
    type KnownChats,
} from "../../services/notifications/notificationRouter";
import {
    fromOtherTeam,
    OTHER_TEAM_CHAT_NEWS_EVENT,
    type OtherTeamChatNews,
} from "../../services/notifications/otherTeam";
import type { NotificationIntent } from "../../services/notifications/types";
import { isAnotherWindowInUse, isWindowInUse } from "../../services/notifications/windowInUse";
import type { UserProps } from "../../types/admin";
import { ChannelKind, type Message } from "../../types/channel";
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

interface News {
    /** Its team, where the server said it. A chat message does not: its chat is of one. */
    teamId?: string;
    channelId?: string | null;
    intent: (myself: UserProps, chat: TeamChat | null) => NotificationIntent | null;
    /** Shown also when the person is not on that team: a direct chat goes on without it. */
    direct?: boolean;
}

const ofActivity = ({ activity, channelId, people }: OtherTeamActivity): News => ({
    teamId: activity.teamId,
    channelId,
    intent: (myself, chat) =>
        buildActivityIntent(
            // Without its name the chat is "Group": better than no message.
            channelId ? { ...activity, chatName: chat?.chatName ?? "" } : activity,
            myself,
            { teamMemberProfiles: people },
            chat ? { allChats: [chat] } : NO_CHATS
        ),
});

const ofMessage = (message: Message): News => ({
    channelId: message.channelId,
    direct: message.channelKind === ChannelKind.DM,
    intent: (myself, chat) => {
        const { sender } = message;
        const avatarImgPath = sender?.avatarImgPath ?? undefined;
        const people = sender ? { [sender.userId]: { avatarImgPath } } : {};
        const chats = chat ? { allChats: [chat] } : NO_CHATS;
        return intentOfMessage(message, myself, { teamMemberProfiles: people }, chats, chat);
    },
});

const ofChatNews = ({ channelId, intent }: OtherTeamChatNews): News => ({
    channelId,
    intent: (_myself, chat) => intent(chat?.chatName ?? ""),
});

/**
 * The message for a mention, a comment, a reaction and the like in a team that is not open
 * (MIP-4154), for a chat message there (MIP-4156) and for a huddle that started in a chat there
 * (MIP-4256). The open team's go through
 * `setupWebSocketHandlers`; the page keeps no list of the other ones, so it asks for the team's
 * and the chat's name here. Nothing is stored.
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
            news: News,
            heardAt: number,
            tries = TRIES,
            carded: () => boolean = () => false
        ) => {
            const { myself, accessToken, manager, teams } = latest.current;
            if (!accessToken || !myself.userId || !manager) return;
            // Most rows announce nothing: no request for those.
            const plain = news.intent(myself, null);
            if (!plain) return;
            const { channelId } = news;
            const read = () => (channelId ? readTeamChat(accessToken, channelId) : null);
            let chat = news.teamId ? null : await read();
            const teamId = news.teamId ?? chat?.teamId;
            const team = teamId ? await teams.find(teamId) : undefined;
            // A direct chat names nobody but its sender: it needs nothing of the server.
            if (!news.direct && (!teamId || team === undefined)) {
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
                    void tell(news, heardAt, tries - 1, isCarded);
                });
                return;
            }
            // Not a member: the team cannot be opened.
            if (!team && !news.direct) return;
            chat ??= await read();
            const intent = news.intent(myself, chat);
            if (!intent || stopped) return;
            // The person may have gone there meanwhile, or the chat is a new one of the open team.
            const isOpen = !team || latest.current.myself.teamId === teamId;
            manager.notify(
                isOpen
                    ? intent
                    : fromOtherTeam(intent, {
                          teamName: team.teamName,
                          open: (path) => void teams.openIn(team, path),
                      })
            );
        };

        const start = (news: News) => {
            if (!isWindowInUse() && isAnotherWindowInUse()) return;
            tell(news, Date.now()).catch((err) =>
                console.warn("[notifications] other team's activity", err)
            );
        };

        const onActivity = (event: Event) => {
            const told = (event as CustomEvent<OtherTeamActivity>).detail;
            const { activityId, messageUniqueKey } = told.activity;
            // The push is named after the row, and the row says that a reply is for this person.
            if (messageUniqueKey) {
                linkMessageToActivity(String(messageUniqueKey), String(activityId));
            }
            start(ofActivity(told));
        };
        const onMessage = (event: Event) =>
            start(ofMessage((event as CustomEvent<Message>).detail));

        const onChatNews = (event: Event) =>
            start(ofChatNews((event as CustomEvent<OtherTeamChatNews>).detail));

        window.addEventListener(OTHER_TEAM_CHAT_NEWS_EVENT, onChatNews);
        window.addEventListener(OTHER_TEAM_ACTIVITY_EVENT, onActivity);
        window.addEventListener(OTHER_TEAM_MESSAGE_EVENT, onMessage);
        return () => {
            stopped = true;
            window.removeEventListener(OTHER_TEAM_CHAT_NEWS_EVENT, onChatNews);
            window.removeEventListener(OTHER_TEAM_ACTIVITY_EVENT, onActivity);
            window.removeEventListener(OTHER_TEAM_MESSAGE_EVENT, onMessage);
        };
    }, []);
};
