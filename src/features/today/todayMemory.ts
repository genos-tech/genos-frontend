/**
 * The last "Today" answer this page was given (MIP-3884), so coming back to the dashboard shows
 * it at once while the new one loads.
 *
 * In memory only: never written to the device, so it is gone when the page is. One answer, for
 * one person in one team; forgotten at sign-out and team change (`forgetToday`), and not shown
 * on another day, when "due today" would be wrong.
 */
import type { AgentsToday } from "./agentsToday";
import type { BriefingToday } from "./briefingToday";

type Held<T> = { owner: string; day: string; value: T };

let briefing: Held<{ data: BriefingToday; since: string | null; at: number }> | null = null;
let agents: Held<AgentsToday | null> | null = null;
/** Moves on every `forgetToday`: an answer asked for before it is not kept after it. */
let turn = 0;

const ownerOf = (userId: string, teamId: string) => `${userId}|${teamId}`;
const dayOf = (ms: number) => new Date(ms).toDateString();

const recall = <T>(held: Held<T> | null, userId: string, teamId: string): T | undefined =>
    held && held.owner === ownerOf(userId, teamId) && held.day === dayOf(Date.now())
        ? held.value
        : undefined;

/** Call before a request; hand the result to `remember…` with its answer. */
export const todayTurn = (): number => turn;

export const rememberBriefing = (
    askedAt: number,
    userId: string,
    teamId: string,
    since: string | null,
    data: BriefingToday
): void => {
    if (askedAt !== turn) return;
    const at = Date.now();
    briefing = { owner: ownerOf(userId, teamId), day: dayOf(at), value: { data, since, at } };
};

/** The kept answer for this person and team, the `since` it was asked with, and when it came. */
export const recallBriefing = (
    userId: string,
    teamId: string
): { data: BriefingToday; since: string | null; at: number } | null =>
    recall(briefing, userId, teamId) ?? null;

export const rememberAgents = (
    askedAt: number,
    userId: string,
    teamId: string,
    value: AgentsToday | null
): void => {
    if (askedAt !== turn) return;
    agents = { owner: ownerOf(userId, teamId), day: dayOf(Date.now()), value };
};

export const recallAgents = (userId: string, teamId: string): AgentsToday | null =>
    recall(agents, userId, teamId) ?? null;

export const forgetToday = (): void => {
    turn += 1;
    briefing = null;
    agents = null;
};
