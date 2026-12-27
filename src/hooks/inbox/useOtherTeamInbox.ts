import { useEffect, useRef } from "react";

import { loadMyTeams, membershipTeams } from "../../features/admin/services/loadMyTeams";
import { switchTeam } from "../../features/admin/services/switchTeam";
import { cachedTeamList, rememberTeamList } from "../../features/admin/services/teamListCache";
import { TEAM_INBOX_EVENT } from "../../features/inbox/inboxResyncEvent";
import { loadInbox } from "../../features/inbox/services/loadInbox";
import { inWebPart } from "../../features/webPart/webPart";
import { announceInboxItems, NEWS_MS } from "../../services/notifications/inboxNotice";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import { isAnotherWindowInUse } from "../../services/notifications/windowInUse";
import type { Team, UserProps } from "../../types/admin";

interface OtherTeamInboxArgs {
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    accessToken: string | null;
    manager: NotificationManager | null | undefined;
    navigate: (path: string) => void;
}

/** The clocks of the computer and the server differ a little. Short, so that a reload repeats nothing. */
const CLOCKS_MS = 5_000;

/** A team the person is on, so that it can be opened. A list from before they joined is read again. */
const teamOf = async (
    accessToken: string,
    userId: string,
    teamId: string
): Promise<Team | undefined> => {
    const known = cachedTeamList(userId)?.find((team) => team.teamId === teamId);
    if (known) return known;
    const loaded: Team[] | undefined = await loadMyTeams(accessToken, userId);
    if (!loaded) return undefined;
    const teams = membershipTeams(loaded);
    rememberTeamList(userId, teams);
    return teams.find((team) => team.teamId === teamId);
};

/**
 * The message for a new Inbox item of a team that is not open (MIP-4139). The server sends no push
 * while Genos is in use, and says only that the Inbox of that team changed. This reads what is new
 * there and announces it by the same rules as the open team's (`inboxNotice.ts`), with the team's
 * name. Nothing is stored: the lists on the device are the open team's. A click changes to that
 * team, as the team menu does, and opens the item.
 */
export const useOtherTeamInbox = (args: OtherTeamInboxArgs): void => {
    const latest = useRef(args);
    latest.current = args;

    useEffect(() => {
        // A screen of the phone app: the app has its own notices.
        if (typeof window === "undefined" || inWebPart()) return;
        // What came before Genos was opened had its push, and the list has it.
        const openedAt = Date.now() - CLOCKS_MS;
        /** What was read already. A row that changes again is no second message. */
        const seen = new Set<number>();
        /** The teams being read; true: changed again since. */
        const reading = new Map<string, boolean>();

        const openIn = async (team: Team, path: string) => {
            const { myself, setMyself, accessToken } = latest.current;
            if (myself.teamId !== team.teamId) {
                await switchTeam({
                    accessToken,
                    myself,
                    setMyself,
                    teamId: team.teamId,
                    teamName: team.teamName,
                });
                // Refused, or the person picked another team meanwhile.
                if (localStorage.getItem("teamId") !== team.teamId) return;
            }
            latest.current.navigate(path);
        };

        const announce = async (teamId: string) => {
            const { myself, accessToken, manager } = latest.current;
            if (!accessToken || !myself.userId || !manager) return;
            const team = await teamOf(accessToken, myself.userId, teamId);
            if (!team) return;
            const since = Math.max(Date.now() - NEWS_MS, openedAt);
            const answer = await loadInbox(
                teamId,
                myself.userId,
                accessToken,
                new Date(since).toISOString()
            );
            // The person went there meanwhile: the team's own sync tells it.
            if (!answer || latest.current.myself.teamId === teamId) return;
            const added = answer.items.filter(
                (item) =>
                    !item.isDeleted && !seen.has(item.itemId) && Date.parse(item.tsSent) >= since
            );
            for (const { itemId } of added) seen.add(itemId);
            announceInboxItems(manager, added, team.teamImgPath, {
                teamName: team.teamName,
                open: (path) => void openIn(team, path),
            });
        };

        const onChanged = async (event: Event) => {
            const teamId = (event as CustomEvent<string>).detail;
            // The window in use shows it.
            if (teamId === latest.current.myself.teamId || isAnotherWindowInUse()) return;
            if (reading.has(teamId)) {
                reading.set(teamId, true);
                return;
            }
            try {
                do {
                    reading.set(teamId, false);
                    await announce(teamId);
                } while (reading.get(teamId));
            } catch (err) {
                // The item is in that team's Inbox either way.
                console.warn("[inbox] could not read another team's news", err);
            } finally {
                reading.delete(teamId);
            }
        };

        window.addEventListener(TEAM_INBOX_EVENT, onChanged);
        return () => window.removeEventListener(TEAM_INBOX_EVENT, onChanged);
    }, []);
};
