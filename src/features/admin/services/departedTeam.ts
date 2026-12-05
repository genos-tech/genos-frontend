import { markTeamWipePending } from "../../../services/hydrationState";

/**
 * Forget the team this browser is working in, because the person is no longer in it (they left,
 * were removed, or a switch into it was refused).
 *
 * Marking the wipe is the part that is easy to miss: the next team entered after a fresh app
 * mount has no "previous team" to compare with, so without the mark the old team's cached rows
 * would be read as the new team's.
 */
export const forgetTeam = (): void => {
    localStorage.removeItem("teamId");
    localStorage.removeItem("teamName");
    localStorage.removeItem("teamImgPath");
    localStorage.removeItem("lastProjectId");
    markTeamWipePending();
};

// The team THIS tab is showing. Storage is shared by every tab, so another tab that has already
// left a team has removed it there while this one still shows it (MIP-2851).
let tabTeamId = "";

/** An empty id is ignored: it is what a tab reads after another one removed the saved team. */
export const rememberTabTeam = (teamId: string | undefined): void => {
    if (teamId) tabTeamId = teamId;
};

/**
 * Whether the person leaving `teamId` takes this tab with it. The saved team decides while there
 * is one: a different one means this browser has moved on, and the tab is left as it is.
 */
export const isTabTeam = (teamId: string): boolean => {
    const saved = localStorage.getItem("teamId");
    return saved ? saved === teamId : teamId === tabTeamId;
};

/** `forgetTeam`, then a full load of the team picker so nothing held in memory survives. */
export const leaveDepartedTeam = (): void => {
    forgetTeam();
    window.location.assign("/jointeam");
};
