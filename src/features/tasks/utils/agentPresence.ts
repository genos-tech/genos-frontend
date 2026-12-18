/**
 * "An AI agent worked on this task in the last minutes" (MIP-3284, milestone MIP-3282).
 *
 * The API (MIP-3283, genos-api #1714) derives it from its call log: one entry per AI
 * session, `{app, userId, userName, lastSeen, lastOp, isYou}`. The task detail carries it as
 * `agentsRecentlyOnIt`; lists read the batch route `GET /task/agentPresence/?team_id=&task_ids=`
 * (never a field on list rows: the list is cached for every viewer). It is a stateless HINT,
 * never a lock and never a status: nothing here is set or cleared by anyone, and an entry simply
 * stops counting once it is older than the window.
 *
 * Privacy: the API already sends a teammate's agent from its WRITES only, never its
 * reads. This file adds nothing to what it is given and never invents an entry.
 *
 * The shape is read defensively (a field that is absent, malformed or from an older API
 * means "nobody"), so the merge order of the API and this change does not matter.
 */

/** The window the API uses (Ken, 2026-12-18: 30 minutes). Older entries are dropped here too. */
export const AGENT_PRESENCE_WINDOW_MS = 30 * 60 * 1000;

/** At most once a minute the view re-reads the clock; it never polls the server. */
export const AGENT_PRESENCE_TICK_MS = 60 * 1000;

export type AgentPresenceApp = "claude" | "chatgpt" | "other";

export type AgentPresence = {
    app: AgentPresenceApp;
    /** Whose agent. `null` when the API does not say. */
    userName: string | null;
    userId: string | null;
    /** Epoch ms of the session's last call. */
    lastSeenMs: number;
    /** The last operation's name, when sent. Only shown in the tooltip, never needed. */
    lastOp: string | null;
    /** The viewer's own session. */
    isYou: boolean;
};

const asString = (v: unknown): string | null =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null;

/** The app family: only our two exact strings get their mark; anything else is "other". */
const parseApp = (v: unknown): AgentPresenceApp =>
    v === "claude" || v === "chatgpt" ? v : "other";

/** Reads the rows the API sends into clean entries; junk is dropped. */
export const parseAgentPresence = (raw: unknown): AgentPresence[] => {
    if (!Array.isArray(raw)) return [];
    const out: AgentPresence[] = [];
    for (const item of raw) {
        if (item === null || typeof item !== "object") continue;
        const r = item as Record<string, unknown>;
        const lastSeenMs = typeof r.lastSeen === "string" ? Date.parse(r.lastSeen) : NaN;
        if (!Number.isFinite(lastSeenMs)) continue;
        out.push({
            app: parseApp(r.app),
            userName: asString(r.userName),
            userId: asString(r.userId),
            lastSeenMs,
            lastOp: asString(r.lastOp),
            isYou: r.isYou === true,
        });
    }
    return out;
};

/** Entries still inside the window at `nowMs`, freshest first. */
export const activeAgents = (entries: AgentPresence[], nowMs: number): AgentPresence[] =>
    entries
        .filter((e) => nowMs - e.lastSeenMs < AGENT_PRESENCE_WINDOW_MS)
        .sort((a, b) => b.lastSeenMs - a.lastSeenMs);

/** Four readable steps, 1 down to 0.5, so the mark fades with age but stays legible. */
export const PRESENCE_OPACITY_STEPS = [1, 0.8, 0.65, 0.5] as const;

export const presenceOpacity = (entry: AgentPresence, nowMs: number): number => {
    const age = Math.max(0, nowMs - entry.lastSeenMs);
    const step = Math.min(
        PRESENCE_OPACITY_STEPS.length - 1,
        Math.floor((age / AGENT_PRESENCE_WINDOW_MS) * PRESENCE_OPACITY_STEPS.length)
    );
    return PRESENCE_OPACITY_STEPS[step];
};

/** Whole minutes since the last call (0 = under a minute). */
export const minutesAgo = (entry: AgentPresence, nowMs: number): number =>
    Math.max(0, Math.floor((nowMs - entry.lastSeenMs) / 60000));
