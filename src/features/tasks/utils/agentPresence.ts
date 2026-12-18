/**
 * "An AI agent worked on this task in the last minutes" (MIP-3284, milestone MIP-3282).
 *
 * The API (MIP-3283) derives it from its call log and sends it as `agentsRecentlyOnIt`
 * on the task detail and on the rows of the task lists: one entry per AI session. It is
 * a stateless HINT, never a lock and never a status: nothing here is set or cleared by
 * anyone, and an entry simply stops counting once it is older than the window.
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

/** Reads `agentsRecentlyOnIt` (or its snake_case twin) into clean entries; junk is dropped. */
export const parseAgentPresence = (raw: unknown): AgentPresence[] => {
    if (!Array.isArray(raw)) return [];
    const out: AgentPresence[] = [];
    for (const item of raw) {
        if (item === null || typeof item !== "object") continue;
        const r = item as Record<string, unknown>;
        const seenRaw = r.lastSeen ?? r.last_seen;
        const lastSeenMs = typeof seenRaw === "string" ? Date.parse(seenRaw) : NaN;
        if (!Number.isFinite(lastSeenMs)) continue;
        const user = (r.user ?? r.whose) as Record<string, unknown> | null | undefined;
        out.push({
            app: parseApp(r.app ?? r.appFamily ?? r.app_family),
            userName: asString(r.userName ?? r.user_name ?? user?.name ?? user?.username),
            userId: asString(r.userId ?? r.user_id ?? user?.userId ?? user?.user_id),
            lastSeenMs,
            lastOp: asString(r.lastOp ?? r.last_op),
            isYou: (r.isYou ?? r.is_you) === true,
        });
    }
    return out;
};

/** Entries still inside the window at `nowMs`, freshest first. */
export const activeAgents = (entries: AgentPresence[], nowMs: number): AgentPresence[] =>
    entries
        .filter((e) => nowMs - e.lastSeenMs < AGENT_PRESENCE_WINDOW_MS)
        .sort((a, b) => b.lastSeenMs - a.lastSeenMs);

/** 1 when just seen, down to 0.4 at the end of the window: it fades as it ages. */
export const presenceOpacity = (entry: AgentPresence, nowMs: number): number => {
    const age = Math.max(0, nowMs - entry.lastSeenMs);
    const share = Math.min(1, age / AGENT_PRESENCE_WINDOW_MS);
    return Math.round((1 - 0.6 * share) * 100) / 100;
};

/** Whole minutes since the last call (0 = under a minute). */
export const minutesAgo = (entry: AgentPresence, nowMs: number): number =>
    Math.max(0, Math.floor((nowMs - entry.lastSeenMs) / 60000));
