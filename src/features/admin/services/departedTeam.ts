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

/** `forgetTeam`, then a full load of the team picker so nothing held in memory survives. */
export const leaveDepartedTeam = (): void => {
    forgetTeam();
    window.location.assign("/jointeam");
};
