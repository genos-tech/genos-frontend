import { rememberPeople } from "../../../components/ui/avatars/userDirectory";
import { authApi } from "../../../services/api";
import { v3ApiBaseURL } from "../../../services/v3Api";
import type { Channel, ChannelMember } from "../../../types/channel";
import type { AllChatProps } from "../../../types/chat";

/** What a message about a chat needs of it. */
export type TeamChat = Pick<
    AllChatProps,
    "chatId" | "chatType" | "chatName" | "profileImagePath"
> & { teamId: string; project?: { projectId: number } };

/** A name may change: it is read again after this. */
const KEEP_MS = 10 * 60_000;
const kept = new Map<string, { at: number; chat: Promise<TeamChat | null> }>();

/**
 * One chat of a team that is not open: the page lists only the open team's (MIP-4154). null: it
 * could not be read. Nothing is stored on the device. Its members' names are remembered: the open
 * team's list does not have them.
 */
export const readTeamChat = (accessToken: string, channelId: string): Promise<TeamChat | null> => {
    const known = kept.get(channelId);
    if (known && Date.now() - known.at < KEEP_MS) return known.chat;
    const read = async (): Promise<TeamChat | null> => {
        try {
            const res = await authApi(accessToken)?.get<{
                channel: Channel;
                members?: ChannelMember[];
            }>(`${v3ApiBaseURL()}/api/v3/channels/${channelId}/`, { suppressErrorToast: true });
            const channel = res?.data?.channel;
            if (!channel) return null;
            rememberPeople((res?.data?.members ?? []).flatMap((m) => (m.user ? [m.user] : [])));
            return {
                chatId: channel.id,
                chatType: channel.kind,
                chatName: channel.title || "",
                profileImagePath: channel.profileImageUrl || undefined,
                teamId: channel.teamId ?? "",
                ...(channel.projectId ? { project: { projectId: channel.projectId } } : {}),
            };
        } catch {
            return null;
        }
    };
    const chat = read();
    kept.set(channelId, { at: Date.now(), chat });
    void chat.then((found) => {
        if (!found) kept.delete(channelId);
    });
    return chat;
};

/** After a sign-out it is the last person's. */
export const forgetTeamChats = (): void => kept.clear();
