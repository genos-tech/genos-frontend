import { isTabTeam, leaveDepartedTeam } from "../../features/admin/services/departedTeam";
import { resetTaskCards } from "../../features/chat/taskCards/taskCardStore";
import { refreshLiveHuddles } from "../../features/huddle/liveHuddles";
import { channelService } from "./channelService";

/** What genos-sockets sends to the removed person's own room (MIP-1371). */
export type MembershipRemovedNotice = {
    scope: "team" | "project" | "channel";
    teamId: string;
    projectIds: number[];
    channels: { kind: number; id: string }[];
};

/**
 * An owner or editor removed this person from a team, project or chat.
 *
 * By the time this arrives the server has already taken their open sockets out of the rooms,
 * so nothing more is delivered. What is left is the app's own state:
 *
 *  - removed from the team they are working in: the whole workspace is gone, so forget the
 *    saved team and its cache and load the team picker. Anything less would leave a screen of data they can no longer fetch.
 *  - anything else: the chat list is refreshed from the server (`refreshChannels` evicts what
 *    the server no longer lists; `listChannels` alone only returns it), and
 *    `genos:membership-removed` is dispatched for screens that keep their own lists. The
 *    project list refreshes on the team change feed, which the removal bumps.
 */
export const handleMembershipRemoved = (notice: MembershipRemovedNotice): void => {
    if (!notice || typeof notice !== "object") return;
    if (notice.scope === "team" && isTabTeam(notice.teamId)) {
        leaveDepartedTeam();
        return;
    }
    // `refreshChannels`, not `listChannels`: `listChannels` only RETURNS the list. The refresh
    // is what ingests it and evicts the chats it no longer names; without it the removed chat
    // stayed in the sidebar until the next reload or reconnect.
    void channelService.refreshChannels();
    // The chat's room is left, so its huddle would stay "live" here for ever.
    void refreshLiveHuddles();
    // What the chat's task cards hold was read with the access just taken away (MIP-2484).
    resetTaskCards();
    window.dispatchEvent(new CustomEvent("genos:membership-removed", { detail: notice }));
};
