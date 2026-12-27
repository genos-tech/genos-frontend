import { Team } from "../../../types/admin";

// The last team list read, so the team menu opens with it and refreshes behind (MIP-2776).
// Memory only, and only ever handed back for the user it was read for.
let last: { userId: string; teams: Team[] } | null = null;

export const cachedTeamList = (userId: string): Team[] | null =>
    last?.userId === userId ? last.teams : null;

export const rememberTeamList = (userId: string, teams: Team[]): void => {
    last = { userId, teams };
};

/** Is this person known to be on more than one team? */
export const isOnSeveralTeams = (userId: string): boolean =>
    (cachedTeamList(userId)?.length ?? 0) > 1;

export const resetTeamListCacheForTests = (): void => {
    last = null;
};
