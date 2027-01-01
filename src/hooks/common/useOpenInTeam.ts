import { useEffect, useRef } from "react";

import { whenApiAnswers } from "../../services/api";
import { requestAppNavigate } from "../../services/appNavigate";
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

const DIRECT_CHAT = /^\/workspace\/chat\/m?dm\/([^/?#]+)/;

/** A direct chat is listed in every team both people are on: it opens where the person is. */
const isListedHere = (path: string): boolean => {
    const chatId = DIRECT_CHAT.exec(path)?.[1];
    return !!chatId && channelService.getSnapshot().channels.has(chatId);
};

/** A page that was just loaded reads its chats from this device first. */
const chatsAreRead = (): Promise<void> =>
    new Promise((resolve) => {
        if (channelService.getSnapshot().hydrated) return resolve();
        const stop = channelService.subscribe(() => {
            if (!channelService.getSnapshot().hydrated) return;
            stop();
            resolve();
        });
    });

/** A failed read of the teams is tried again when the API answers, this often. */
const TRIES = 4;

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

        // Its page is on screen already, as one of the open team.
        const openLoaded = async (page: TeamPage, tries = TRIES): Promise<void> => {
            if (DIRECT_CHAT.test(page.path)) await chatsAreRead();
            // The person may have moved on meanwhile.
            const isLeft = !page.path.startsWith(window.location.pathname);
            if (isLeft || isHere(page)) return;
            if (!(await open(page)) && tries > 1) {
                whenApiAnswers(() => void openLoaded(page, tries - 1));
            }
        };
        const loaded = takeTeamOfLoad();
        if (loaded) void openLoaded(loaded);

        const show = ({ path, inPlace }: TeamPage) =>
            inPlace ? requestAppNavigate(path) : openAppUrl(path);

        const onOpen = (event: Event) => {
            const page = (event as CustomEvent<TeamPage>).detail;
            event.preventDefault();
            if (isHere(page)) show(page);
            else void open(page).then((known) => known || show(page));
        };
        window.addEventListener(OPEN_IN_TEAM_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_IN_TEAM_EVENT, onOpen);
    }, [ready]);
};
