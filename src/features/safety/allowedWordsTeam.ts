import type { Team, UserProps } from "../../types/admin";
import { canManageMembers, resolveMyRole } from "../../utils/memberRoles";

/**
 * The team whose allowed words the reader may change: the team the tab works in, for its owner and
 * editors. "" for everybody else, a guest, and while the team is not known yet: nothing is then
 * shown and nothing is asked.
 */
export const allowedWordsTeam = (
    teamId: string,
    myUserId: string | undefined,
    team: Team | undefined,
    members: UserProps[] | undefined
): string =>
    myUserId &&
    team &&
    !team.isGuest &&
    team.teamId === teamId &&
    canManageMembers(resolveMyRole(myUserId, team.teamOwnerId, members))
        ? teamId
        : "";
