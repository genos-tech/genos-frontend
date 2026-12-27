import { useEffect, useRef } from "react";

import { loadMyTeams, membershipTeams } from "../../features/admin/services/loadMyTeams";
import { switchTeam } from "../../features/admin/services/switchTeam";
import { cachedTeamList, rememberTeamList } from "../../features/admin/services/teamListCache";
import {
    INBOX_RESYNC_EVENT,
    TEAM_INBOX_EVENT,
    type InboxResyncDetail,
} from "../../features/inbox/inboxResyncEvent";
import { loadInbox } from "../../features/inbox/services/loadInbox";
import { inWebPart } from "../../features/webPart/webPart";
import { whenApiAnswers } from "../../services/api";
import { announceInboxItems, NEWS_MS } from "../../services/notifications/inboxNotice";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import { isAnotherWindowInUse, isWindowInUse } from "../../services/notifications/windowInUse";
import type { Team, UserProps } from "../../types/admin";

interface OtherTeamInboxArgs {
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    accessToken: string | null;
    manager: NotificationManager | null | undefined;
    navigate: (path: string) => void;
}

/** A failed read is tried again when the API answers, this often. The server kept the person's
 *  iPhone quiet, because this page shows the item. */
const TRIES = 4;

const readTeams = async (accessToken: string, userId: string): Promise<Team[] | undefined> => {
    const loaded = await loadMyTeams(accessToken, userId, undefined, true);
    if (!Array.isArray(loaded)) return undefined;
    const teams = membershipTeams(loaded);
    rememberTeamList(userId, teams);
    return teams;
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
        /** By this computer's clock: what came before Genos was opened had its push, and what came
         *  while the team was open, or another window was in use, was shown there. */
        const openedAt = Date.now();
        const shownUntil = new Map<string, number>();
        /** What was read already. A row that changes again is no second message. */
        const seen = new Set<number>();
        /** The teams being read; true: changed again since. */
        const reading = new Map<string, boolean>();
        let stopped = false;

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

        /** False: the server could not be read. */
        const announce = async (teamId: string): Promise<boolean> => {
            const { myself, accessToken, manager } = latest.current;
            if (!accessToken || !myself.userId || !manager) return true;
            const inList = (teams?: Team[] | null) => teams?.find((t) => t.teamId === teamId);
            let team = inList(cachedTeamList(myself.userId));
            if (!team) {
                // The list may be from before they joined.
                const teams = await readTeams(accessToken, myself.userId);
                if (!teams) return false;
                team = inList(teams);
            }
            // Not a member: the team cannot be opened.
            if (!team) return true;
            const { teamName, teamImgPath } = team;
            const opens = team;
            const askedAt = Date.now();
            const since = new Date(askedAt - NEWS_MS).toISOString();
            const answer = await loadInbox(teamId, myself.userId, accessToken, since, true);
            if (!answer) return false;
            // The person went there meanwhile: the team's own sync tells it.
            if (latest.current.myself.teamId === teamId) return true;
            // The server's clock is not this computer's.
            const ahead = askedAt - Date.parse(answer.serverTime) || 0;
            const shown = Math.max(openedAt, shownUntil.get(teamId) ?? 0);
            const added = answer.items.filter(
                (item) =>
                    !item.isDeleted &&
                    !seen.has(item.itemId) &&
                    Date.parse(item.tsSent) + ahead > shown
            );
            for (const { itemId } of added) seen.add(itemId);
            announceInboxItems(manager, added, teamImgPath, {
                teamName,
                open: (path) => void openIn(opens, path),
            });
            return true;
        };

        const check = async (teamId: string, triesLeft = TRIES): Promise<void> => {
            if (reading.has(teamId)) {
                reading.set(teamId, true);
                return;
            }
            let read = true;
            try {
                do {
                    reading.set(teamId, false);
                    read = await announce(teamId);
                } while (read && reading.get(teamId));
            } finally {
                reading.delete(teamId);
            }
            if (!read && triesLeft > 1 && !stopped) {
                whenApiAnswers(() => {
                    if (!stopped) void check(teamId, triesLeft - 1);
                });
            }
        };

        const onChanged = (event: Event) => {
            const teamId = (event as CustomEvent<string>).detail;
            if (teamId === latest.current.myself.teamId || isAnotherWindowInUse()) {
                shownUntil.set(teamId, Date.now());
                return;
            }
            void check(teamId);
        };

        // What the server said while the connection was down is not said again.
        const onResync = async (event: Event) => {
            const { reason } = (event as CustomEvent<InboxResyncDetail>).detail;
            if (reason !== "reconnect" || !isWindowInUse()) return;
            const { myself, accessToken } = latest.current;
            if (!accessToken || !myself.userId) return;
            const teams =
                cachedTeamList(myself.userId) ?? (await readTeams(accessToken, myself.userId));
            for (const { teamId } of teams ?? []) {
                if (teamId !== latest.current.myself.teamId) void check(teamId);
            }
        };

        window.addEventListener(TEAM_INBOX_EVENT, onChanged);
        window.addEventListener(INBOX_RESYNC_EVENT, onResync);
        return () => {
            stopped = true;
            window.removeEventListener(TEAM_INBOX_EVENT, onChanged);
            window.removeEventListener(INBOX_RESYNC_EVENT, onResync);
        };
    }, []);
};
