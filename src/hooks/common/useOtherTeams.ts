import { useRef, useState } from "react";

import { loadMyTeams, membershipTeams } from "../../features/admin/services/loadMyTeams";
import { switchTeam } from "../../features/admin/services/switchTeam";
import { cachedTeamList, rememberTeamList } from "../../features/admin/services/teamListCache";
import type { Team, UserProps } from "../../types/admin";

interface OtherTeamsArgs {
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    accessToken: string | null;
    navigate: (path: string) => void;
}

/** The teams of the person, for news of one that is not open. The same object for the page's life. */
export interface OtherTeams {
    /** All of them; undefined: the server could not be read. */
    list: () => Promise<Team[] | undefined>;
    /** null: the person is not on it, so it cannot be opened. */
    find: (teamId: string) => Promise<Team | null | undefined>;
    /** Changes to the team, as the team menu does, and opens the page there. */
    openIn: (team: Team, path: string) => Promise<void>;
}

export const useOtherTeams = (args: OtherTeamsArgs): OtherTeams => {
    const latest = useRef(args);
    latest.current = args;

    const [teams] = useState<OtherTeams>(() => {
        const read = async (): Promise<Team[] | undefined> => {
            const { accessToken, myself } = latest.current;
            const loaded = await loadMyTeams(accessToken, myself.userId, undefined, true);
            if (!Array.isArray(loaded)) return undefined;
            const found = membershipTeams(loaded);
            rememberTeamList(myself.userId, found);
            return found;
        };
        const cached = () => cachedTeamList(latest.current.myself.userId);
        return {
            list: async () => cached() ?? (await read()),
            find: async (teamId) => {
                const known = cached()?.find((team) => team.teamId === teamId);
                if (known) return known;
                // The list may be from before they joined.
                const now = await read();
                return now && (now.find((team) => team.teamId === teamId) ?? null);
            },
            openIn: async ({ teamId, teamName }, path) => {
                const { myself, setMyself, accessToken } = latest.current;
                if (myself.teamId !== teamId) {
                    await switchTeam({ accessToken, myself, setMyself, teamId, teamName });
                    // Refused, or the person picked another team meanwhile.
                    if (localStorage.getItem("teamId") !== teamId) return;
                }
                latest.current.navigate(path);
            },
        };
    });
    return teams;
};
