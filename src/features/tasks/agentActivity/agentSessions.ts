import { familyKind } from "../components/dashboard/agentActivity/agentActivityLinks";
import { AgentKind, AgentWorkConnection, AgentWorkSession } from "../services/loadAgentWork";

/**
 * Pure helpers of the Sessions view and the app strip (MIP-2003). The sessions block of
 * `GET /api/v2/agent/work/` holds counts only (genos-api `services/agent_sessions`), so
 * everything here is arithmetic on those counts; no text is read or shown.
 */

export const refusedOrFailed = (session: AgentWorkSession): number =>
    session.refused + session.failed;

export type AppStripRow = {
    kind: Exclude<AgentKind, "person">;
    lastUsedAt: string | null;
    callsToday: number;
    changesToday: number;
    refusedToday: number;
    failedToday: number;
    /** Sessions of the whole period that changed items and left no completion comment. */
    noComment: number;
};

const sameLocalDay = (iso: string | null, now: Date): boolean => {
    if (!iso) return false;
    const d = new Date(iso);
    return (
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
    );
};

const laterOf = (a: string | null, b: string | null): string | null =>
    (a ?? "") >= (b ?? "") ? a : b;

/**
 * One row per connected app family (or one that ran a session): last use, and today's calls,
 * changes and refusals. "Today" is the viewer's local day and counts the sessions that ended
 * today, so a run that crossed midnight is counted whole on the day it ended. Credits are not
 * in the response, so the strip does not show them.
 */
export const buildAppStrip = (
    connections: AgentWorkConnection[],
    sessions: AgentWorkSession[],
    now: Date = new Date()
): AppStripRow[] => {
    const rows = new Map<AppStripRow["kind"], AppStripRow>();
    const row = (kind: AppStripRow["kind"]): AppStripRow => {
        let hit = rows.get(kind);
        if (!hit) {
            hit = {
                kind,
                lastUsedAt: null,
                callsToday: 0,
                changesToday: 0,
                refusedToday: 0,
                failedToday: 0,
                noComment: 0,
            };
            rows.set(kind, hit);
        }
        return hit;
    };
    for (const c of connections) {
        const kind = familyKind(c.family) as AppStripRow["kind"];
        const r = row(kind);
        r.lastUsedAt = laterOf(r.lastUsedAt, c.last_used_at);
    }
    for (const s of sessions) {
        const r = row(s.agent);
        r.lastUsedAt = laterOf(r.lastUsedAt, s.ended_at);
        if (s.no_completion_comment) r.noComment += 1;
        if (sameLocalDay(s.ended_at, now)) {
            r.callsToday += s.calls;
            r.changesToday += s.changed;
            r.refusedToday += s.refused;
            r.failedToday += s.failed;
        }
    }
    const order: AppStripRow["kind"][] = ["claude", "chatgpt", "api_key", "other_app"];
    return [...rows.values()].sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
};
