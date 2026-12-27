import { useEffect, useRef } from "react";

import {
    INBOX_RESYNC_EVENT,
    TEAM_INBOX_EVENT,
    type InboxResyncDetail,
} from "../../features/inbox/inboxResyncEvent";
import { loadInbox } from "../../features/inbox/services/loadInbox";
import { inWebPart } from "../../features/webPart/webPart";
import { whenApiAnswers } from "../../services/api";
import { wasCardShown } from "../../services/notifications/cardReceipts";
import { announceInboxItems, NEWS_MS } from "../../services/notifications/inboxNotice";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import {
    isReminderNews,
    notifyReminderDue,
    reminderIntentId,
} from "../../services/notifications/reminderNotice";
import { isAnotherWindowInUse, isWindowInUse } from "../../services/notifications/windowInUse";
import type { UserProps } from "../../types/admin";
import type { OtherTeams } from "../common/useOtherTeams";

interface OtherTeamInboxArgs {
    myself: UserProps;
    accessToken: string | null;
    manager: NotificationManager | null | undefined;
    teams: OtherTeams;
}

/** A failed read is tried again when the API answers, this often. The server kept the person's
 *  iPhone quiet, because this page shows the item. */
const TRIES = 4;

/**
 * The message for a new Inbox item of a team that is not open (MIP-4139). The server sends no push
 * while Genos is in use, and says only that the Inbox of that team changed. This reads what is new
 * there and announces it by the same rules as the open team's (`inboxNotice.ts`), with the team's
 * name, and a reminder by its own. Nothing is stored: the lists on the device are the open team's. A
 * click changes to that team, as the team menu does, and opens the item.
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

        /** False: the server could not be read. */
        const announce = async (teamId: string): Promise<boolean> => {
            const { myself, accessToken, manager, teams } = latest.current;
            if (!accessToken || !myself.userId || !manager) return true;
            const team = await teams.find(teamId);
            if (team === undefined) return false;
            // Not a member: the team cannot be opened.
            if (!team) return true;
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
            const from = {
                teamName: team.teamName,
                open: (path: string) => void teams.openIn(team, path),
            };
            announceInboxItems(manager, added, team.teamImgPath, from);
            for (const item of added) {
                // Its card was shown while the person was away.
                const shownAsCard = wasCardShown({ tag: reminderIntentId(item) ?? "" });
                if (!item.isRead && isReminderNews(item) && !shownAsCard) {
                    notifyReminderDue(manager, item, from);
                }
            }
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

        // What the server said while the connection was down is not said again. And a reminder's
        // push shows no card when this window took it over: it may be another team's.
        const onResync = async (event: Event) => {
            const { reason, deliveredTag } = (event as CustomEvent<InboxResyncDetail>).detail;
            const tookOver = reason === "push" && !deliveredTag;
            if (!(reason === "reconnect" || tookOver) || !isWindowInUse()) return;
            const { myself, accessToken, teams } = latest.current;
            if (!accessToken || !myself.userId) return;
            for (const { teamId } of (await teams.list()) ?? []) {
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
