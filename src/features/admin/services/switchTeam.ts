import { trackPending } from "../../../services/pending/pendingStore";
import { UserProps } from "../../../types/admin";
import { getLocalCurrentTimestamp } from "../../../utils/dateUtils";
import { forgetToday } from "../../today/todayMemory";
import { leaveDepartedTeam } from "./departedTeam";
import { joinTeam } from "./joinTeam";

type SwitchTeamArgs = {
    accessToken: string | null;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    teamId: string;
    teamName: string;
    /** The server says the person is no longer in `teamId`: drop it from the caller's list. */
    onRefused?: () => void;
};

// Only the latest pick counts: an earlier answer arriving late must not switch.
let latestPick = 0;

/**
 * Make `teamId` the active team.
 *
 * Shared by the desktop TeamDropdown and the mobile account sheet. Both
 * pick from `membershipTeams`, so `teamId` is always a team the user holds
 * a membership row in. That list can be stale, so nothing changes until `/team/join/` answers:
 * after a refusal the person stays where they were (the request's own error toast says so).
 * Any other failure switches as before. The `lastProjectId` removal matters: it belongs to
 * the team being left, and carrying it across would open a project the new
 * team can't see.
 */
export const switchTeam = async ({
    accessToken,
    myself,
    setMyself,
    teamId,
    teamName,
    onRefused,
}: SwitchTeamArgs): Promise<void> => {
    const pick = ++latestPick;
    // `/team/join/` is also how a switch picks up the Genos Guide notes.
    const joined = await trackPending(joinTeam(accessToken, teamId, myself.userId));
    if (pick !== latestPick) return;
    if (joined?.refused) {
        onRefused?.();
        if (teamId === localStorage.getItem("teamId")) leaveDepartedTeam();
        return;
    }
    // The last "Today" is the team being left (MIP-3884).
    forgetToday();
    localStorage.setItem("teamId", teamId);
    localStorage.setItem("teamName", teamName);
    localStorage.removeItem("lastProjectId");
    setMyself({
        teamId: teamId,
        teamName: teamName,
        userId: myself.userId,
        userName: myself.userName,
        userEmail: myself.userEmail,
        tsLastSeen: getLocalCurrentTimestamp(),
        tsJoined: myself.tsJoined,
        isOfflineForced: myself.isOfflineForced,
        role: myself.role,
        currentLocation: myself.currentLocation,
        aboutMe: myself.aboutMe,
        customStatus: myself.customStatus,
        avatarImgPath: myself.avatarImgPath,
    });
};
