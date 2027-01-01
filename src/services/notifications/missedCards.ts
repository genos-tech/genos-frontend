/**
 * What the Mac app did not hear while the computer slept or was offline (MIP-3690). The app has no
 * Web Push that would be kept for it, so once it is connected again it asks what is still unread:
 * the chats with their counts, and the Activity feed since the server was last heard. What was read
 * on another device is read here too, and gets no card.
 */
import { v3MessageToLegacyChatPayload } from "../../features/chat/adapters/v3MessageToNotification";
import { loadActivityHistory } from "../../features/chat/components/sidebar/activity/services/loadActivityHistory";
import type { ChatManagementState } from "../../hooks/chats/useChatManagement";
import type { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { fmt, getMessages } from "../../i18n";
import type { UserProps } from "../../types/admin";
import type { Message } from "../../types/channel";
import type { ActivityMessageProps } from "../../types/chat";
import { channelService } from "../channel/channelService";
import {
    buildActivityIntent,
    buildIntentFromMessage,
    buildMissedReplyIntent,
    isTaskCommentActivity,
} from "./notificationRouter";
import type { MissedEvent, NotificationIntent } from "./types";

const REACTION = 2;
const MENTION = 3;
const APP_ICON_URL = "/icons/icon-192.png";

export interface MissedQuestion {
    /** From when on the page may not have heard (`heardUntil`). */
    since: number;
    myself: UserProps;
    accessToken: string | null;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
}

/** One card for each chat, task and note. */
const placeOf = (activity: ActivityMessageProps): string => {
    if (activity.chatType === 5 || isTaskCommentActivity(activity)) {
        return `task:${activity.taskId}`;
    }
    const isNote = activity.chatType >= 6 && activity.chatType <= 8;
    return `${isNote ? `note${activity.chatType}` : "chat"}:${activity.chatId}`;
};

/** Genos wrote it itself, or a repeating task's next one came by itself. */
const callsNobody = ({ sender, metadata }: Message): boolean => !sender || !!metadata?.quiet;

const newestFromAPerson = async (
    channelId: string,
    since: number
): Promise<Message | undefined> => {
    try {
        const from = new Date(since).toISOString();
        const { data } = await channelService.fetchMessagesDelta(channelId, from);
        return data.messages
            .filter((one) => !one.deletedAt && !callsNobody(one) && Date.parse(one.tsSent) > since)
            .sort((a, b) => Date.parse(b.tsSent) - Date.parse(a.tsSent))[0];
    } catch {
        return undefined;
    }
};

/** Mentions, replies and comments that are new and unread. `null`: the server could not be asked. */
export const findMissed = async ({
    since,
    myself,
    accessToken,
    useTEM,
    useCM,
}: MissedQuestion): Promise<MissedEvent[] | null> => {
    let channels;
    let feed;
    try {
        [channels, feed] = await Promise.all([
            channelService.listChannels(),
            loadActivityHistory(myself, accessToken, new Date(since).toISOString()),
        ]);
    } catch {
        return null;
    }
    if (!feed) return null;

    const missed: MissedEvent[] = [];
    for (const channel of channels) {
        const latest = channel.latestMessage;
        if (!latest || channel.unreadCount <= 0 || channel.archived) continue;
        if (!(Date.parse(latest.tsSent) > since)) continue;
        // A report or a rule's line calls nobody (MIP-2500, MIP-4152), what is under it may.
        const message =
            callsNobody(latest) && channel.unreadCount > 1
                ? await newestFromAPerson(channel.id, since)
                : latest;
        if (!message || callsNobody(message)) continue;
        const at = Date.parse(message.tsSent);
        const payload = v3MessageToLegacyChatPayload(message, myself);
        const intent = buildIntentFromMessage(payload, myself, useTEM, useCM);
        if (!intent) continue;
        missed.push({
            place: `chat:${channel.id}`,
            rank: 0,
            at,
            intent: { ...intent, messageId: message.id },
        });
    }
    for (const activity of feed.activity) {
        if (activity.isDeleted || activity.isRead || activity.isQuiet) continue;
        // Neither a message nor a mention.
        if (activity.aiApp || activity.isTaskClosed) continue;
        if (activity.activityType === REACTION) continue;
        const at = Date.parse(activity.tsSent);
        if (!(at > since)) continue;
        const intent =
            buildActivityIntent(activity, myself, useTEM, useCM) ??
            buildMissedReplyIntent(activity, myself, useTEM, useCM);
        if (!intent) continue;
        const rank = activity.activityType === MENTION ? 2 : 1;
        missed.push({ place: placeOf(activity), rank, at, intent });
    }
    return missed;
};

/** The one card for many places. */
export const missedSummary = (since: number, places: number): NotificationIntent => {
    const t = getMessages().services.notifications.missed;
    return {
        id: `missed:${since}`,
        category: "chats",
        title: t.title,
        body: fmt(t.body, { count: places }),
        icon: APP_ICON_URL,
        url: "/workspace/chat",
    };
};
