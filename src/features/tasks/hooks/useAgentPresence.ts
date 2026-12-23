import { useEffect, useMemo, useState } from "react";

import {
    activeAgents,
    AGENT_PRESENCE_TICK_MS,
    parseAgentPresence,
    type AgentPresence,
} from "../utils/agentPresence";

/**
 * The agents still inside the window for a task or row (MIP-3284), re-evaluated against
 * the clock at most once a minute so the chip fades and goes by itself. No request of its
 * own: it reads the field the view already refreshed. With nobody on the task it sets no
 * timer at all, so a table of people-only tasks costs nothing.
 */
export const useAgentPresence = (raw: unknown): { agents: AgentPresence[]; nowMs: number } => {
    const entries = useMemo(() => parseAgentPresence(raw), [raw]);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const agents = useMemo(() => activeAgents(entries, nowMs), [entries, nowMs]);
    const has = entries.length > 0;

    useEffect(() => {
        if (!has) return;
        setNowMs(Date.now());
        const id = window.setInterval(() => setNowMs(Date.now()), AGENT_PRESENCE_TICK_MS);
        return () => window.clearInterval(id);
    }, [has, raw]);

    return { agents, nowMs };
};
