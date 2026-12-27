/**
 * The message for an Inbox item that no browser announced (MIP-4120): what Genos files itself (a
 * pull request needs you, a report, a notice), and what a person sent while the live event was
 * missed. `useInboxResync` finds the new rows. The manager decides, as for every other event: the
 * message in Genos while it is in use, else the push's card, or the page's own when none comes.
 */
import {
    DIGEST,
    GENOS_REPORT,
    isTrialNotice,
} from "../../features/inbox/components/inboxItemConfig";
import { isUnreadItem } from "../../features/inbox/utils/inboxItemTypes";
import type { InboxItemProps } from "../../types/common";
import { wasCardShown } from "./cardReceipts";
import type { NotificationManager } from "./notificationManager";
import { buildInboxIntent, isGenosNotice } from "./notificationRouter";
import { ITEM_TYPE_REMINDER } from "./reminderNotice";
import type { NotificationIntent } from "./types";
import { isWindowInUse } from "./windowInUse";

/** After sleep, a reload or a long time offline, an older item is in the list and that is enough. */
export const NEWS_MS = 5 * 60 * 1000;
/** At once, at most. The rest is in the list. */
const AT_ONCE = 3;

/** `item_optionals.kind` of what the server files without a push, on purpose: a repeating task's
 *  notice is written at night (`task_repeats.py`). */
const QUIET_KINDS: readonly unknown[] = ["task_repeat"];

const isNews = (item: InboxItemProps): boolean => {
    if (!isUnreadItem(item)) return false;
    // Announced under its own switches (`reminderNotice.ts`).
    if (item.itemType === ITEM_TYPE_REMINDER || item.itemType === DIGEST) return false;
    // A schedule has its own "notify me" choice; the API says here that it is on.
    if (item.itemType === GENOS_REPORT) return item.itemOptionals?.notify === true;
    // One row for each team of the person, one push for all of them: a page that is not in use
    // cannot tell that its row was pushed under another one's name.
    if (isTrialNotice(item)) return isWindowInUse();
    if (item.itemType !== 0 || item.senderId) return true;
    return isGenosNotice(item) && !QUIET_KINDS.includes(item.itemOptionals?.kind);
};

const sentAt = (item: InboxItemProps): number => Date.parse(item.tsSent) || 0;

/** A team of the person that is not the open one. */
export interface OtherTeam {
    teamName: string;
    /** Opens this page of that team. */
    open: (path: string) => void;
}

/** The message names the team, and a click opens the item there (MIP-4139). The list on screen is
 *  the open team's, so the item is never in it. */
const fromOtherTeam = (intent: NotificationIntent, team: OtherTeam): NotificationIntent => {
    const { isOnScreen: _isOnScreen, url, ...rest } = intent;
    return {
        ...rest,
        title: `${team.teamName} • ${intent.title}`,
        onOpen: () => team.open(url ?? "/workspace/inbox"),
    };
};

/** `added`: the rows this device did not have before the sync. `teamImgPath`: their team's. */
export const announceInboxItems = (
    manager: NotificationManager | null | undefined,
    added: InboxItemProps[],
    teamImgPath: string | undefined,
    otherTeam?: OtherTeam
): void => {
    if (!manager) return;
    const now = Date.now();
    added
        .filter((item) => now - sentAt(item) <= NEWS_MS && isNews(item))
        // Each team has a row of its own: the open one's tells it.
        .filter((item) => !otherTeam || !isTrialNotice(item))
        .sort((a, b) => sentAt(a) - sentAt(b))
        .slice(-AT_ONCE)
        // The sender: nothing here for what the person did themselves, or from someone they blocked.
        // (For a live event the server has already left those out.)
        .map((item) => ({
            ...buildInboxIntent(item, teamImgPath),
            ...(item.senderId ? { senderId: item.senderId } : {}),
        }))
        // The person has come back, and the push's card was shown while they were away.
        .filter((intent) => !wasCardShown({ tag: intent.id }))
        .map((intent) => (otherTeam ? fromOtherTeam(intent, otherTeam) : intent))
        .forEach((intent) => manager.notify(intent));
};
