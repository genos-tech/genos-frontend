import { useEffect, useRef } from "react";

import { channelService } from "../../services/channel/channelService";
import { openAppUrl } from "../../services/notifications/openAppUrl";
import {
    OPEN_IN_TEAM_EVENT,
    takeTeamOfLoad,
    type TeamPage,
} from "../../services/notifications/openInTeam";
import type { UserProps } from "../../types/admin";
import type { OtherTeams } from "./useOtherTeams";

interface OpenInTeamArgs {
    myself: UserProps;
    accessToken: string | null;
    teams: OtherTeams;
}

const CHAT = /^\/workspace\/chat\/[a-z]+\/([^/?#]+)/;

/** A direct chat is listed in every team both people are on: it opens where the person is. */
const isListedHere = (path: string): boolean => {
    const chatId = CHAT.exec(path)?.[1];
    return !!chatId && channelService.getSnapshot().channels.has(chatId);
};

/**
 * Opens the page of a clicked notification in the team it is about (MIP-4157). A person who is no
 * longer on that team stays where they are.
 */
export const useOpenInTeam = (args: OpenInTeamArgs): void => {
    const latest = useRef(args);
    latest.current = args;
    const { accessToken, myself } = args;
    const ready = !!(accessToken && myself.userId && myself.teamId);

    useEffect(() => {
        if (!ready) return;
        const isHere = ({ teamId, path }: TeamPage) =>
            teamId === latest.current.myself.teamId || isListedHere(path);
        const open = async (page: TeamPage) => {
            const { teams } = latest.current;
            const team = await teams.find(page.teamId);
            if (team) await teams.openIn(team, page.path);
            // The teams could not be read: a click that does nothing is worse.
            return team !== undefined;
        };

        const loaded = takeTeamOfLoad();
        // The page of the team that is open is on screen already.
        if (loaded && !isHere(loaded)) void open(loaded);

        const onOpen = (event: Event) => {
            const page = (event as CustomEvent<TeamPage>).detail;
            event.preventDefault();
            if (isHere(page)) openAppUrl(page.path);
            else void open(page).then((known) => known || openAppUrl(page.path));
        };
        window.addEventListener(OPEN_IN_TEAM_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_IN_TEAM_EVENT, onOpen);
    }, [ready]);
};
