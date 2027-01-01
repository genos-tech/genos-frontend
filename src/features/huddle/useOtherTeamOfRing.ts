import { useEffect, useState } from "react";

import { channelService } from "../../services/channel/channelService";
import { loadMyTeams } from "../admin/services/loadMyTeams";
import { cachedTeamList } from "../admin/services/teamListCache";
import { readTeamChat } from "../chat/services/readTeamChat";
import { huddleSession } from "./liveHuddles";

export interface OtherTeamRing {
    chatName: string;
    /** "" where it could not be read. */
    teamName: string;
}

const teamNameOf = async (accessToken: string, teamId: string): Promise<string> => {
    const userId = huddleSession()?.userId;
    if (!userId) return "";
    const named = (teams: { teamId: string; teamName: string }[] | null | undefined) =>
        Array.isArray(teams) ? teams.find((team) => team.teamId === teamId)?.teamName : undefined;
    return (
        named(cachedTeamList(userId)) ??
        named(await loadMyTeams(accessToken, userId, undefined, true)) ??
        ""
    );
};

/**
 * The chat of a ring that the page does not list, where it is of another team than the open one
 * (MIP-4281). undefined: still being read; null: the open team's, or nothing to be learnt.
 */
export const useOtherTeamOfRing = (
    channelId: string,
    isWanted: boolean,
    accessToken: string | null
): OtherTeamRing | null | undefined => {
    const isAsked =
        isWanted && !!accessToken && !channelService.getSnapshot().channels.has(channelId);
    const [found, setFound] = useState<OtherTeamRing | null>();
    useEffect(() => {
        if (!isAsked || !accessToken) return undefined;
        let stopped = false;
        void (async () => {
            const chat = await readTeamChat(accessToken, channelId);
            if (stopped) return;
            if (!chat?.teamId || chat.teamId === localStorage.getItem("teamId")) {
                setFound(null);
                return;
            }
            const teamName = await teamNameOf(accessToken, chat.teamId);
            if (!stopped) setFound({ chatName: chat.chatName, teamName });
        })();
        return () => {
            stopped = true;
        };
    }, [accessToken, channelId, isAsked]);
    return isAsked ? found : null;
};
