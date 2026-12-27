import {
    v3MessageToLegacyChatPayload,
    v3MessageToLegacyThreadPayload,
} from "../../features/chat/adapters/v3MessageToNotification";
import type { TeamChat } from "../../features/chat/services/readTeamChat";
import type { UserProps } from "../../types/admin";
import type { Message } from "../../types/channel";
import {
    buildChatIntent,
    buildThreadIntent,
    type KnownChats,
    type KnownPeople,
} from "./notificationRouter";
import type { NotificationIntent } from "./types";

/** A message, in a chat that this page does not list: `useOtherTeamActivity` shows it. */
export const OTHER_TEAM_MESSAGE_EVENT = "v3:message:other-team";

/** The notification for a chat message, or null for one that announces nothing. `chat`: what was
 *  read of a chat that this page does not list. */
export const intentOfMessage = (
    m: Message,
    myself: UserProps,
    people: KnownPeople,
    chats: KnownChats,
    chat?: TeamChat | null
): NotificationIntent | null => {
    const read = chat ? { chatName: chat.chatName } : {};
    if (m.isThreadReply) {
        const reply = { ...v3MessageToLegacyThreadPayload(m, myself), ...read };
        const intent = buildThreadIntent(reply, myself, people, chats);
        return (
            intent && {
                ...intent,
                messageId: m.id,
                // Also sent to the chat: pushed as a chat message outside the thread.
                ...(m.alsoInChannel ? { pushKey: String(m.channelId) } : {}),
            }
        );
    }
    const message = { ...v3MessageToLegacyChatPayload(m, myself), ...read };
    const intent = buildChatIntent(message, myself, people, chats);
    return intent && { ...intent, messageId: m.id };
};
