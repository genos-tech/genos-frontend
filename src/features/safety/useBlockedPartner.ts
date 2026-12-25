import { useBlockList } from "./blockStore";
import { useSafetyOn } from "./safetySwitch";

/** A direct chat is kind 1; a group of people (4) is not one. */
const DIRECT = 1;

type Chat = { chatType: number; dmPartnerUser?: { userId: string; userName: string } };

/**
 * The other person of a direct chat, when the reader has blocked them; null for every other chat
 * and while the switch is off. It asks for nothing: `ReportHost` reads the list.
 */
export const useBlockedPartner = (chat: Chat): { userId: string; userName: string } | null => {
    const on = useSafetyOn();
    const { people } = useBlockList();
    if (!on || chat.chatType !== DIRECT || !chat.dmPartnerUser) return null;
    const blocked = people.get(chat.dmPartnerUser.userId);
    // The server's name for them: the chat's copy can be old.
    return blocked ? { userId: blocked.person.id, userName: blocked.person.name } : null;
};
