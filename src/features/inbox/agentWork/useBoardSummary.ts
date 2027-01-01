import { useEffect, useState } from "react";

import { useAuth } from "../../../context/authState";
import { loadBoardSummary, type BoardSummary } from "./agentBoard";

export type BoardSummaryState = {
    /** `on`: the server has the tab. `off`: it does not. `unknown`: not answered yet. */
    tab: "unknown" | "on" | "off";
    connected: boolean;
    /** No answer is still coming: where the Inbox opens can be decided. */
    settled: boolean;
};

const cacheKey = (userId: string, teamId: string) => `genos:agentWork:${userId}:${teamId}`;

const cached = (key: string): Pick<BoardSummary, "connected"> | null => {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        const connected = (value as { connected?: unknown } | null)?.connected;
        return typeof connected === "boolean" ? { connected } : null;
    } catch {
        return null;
    }
};

const remember = (key: string, connected: boolean | null) => {
    try {
        if (connected === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify({ connected }));
    } catch {
        // Private mode or a full store: the next visit asks again.
    }
};

const fromCache = (key: string): BoardSummaryState => {
    const value = cached(key);
    return value
        ? { tab: "on", connected: value.connected, settled: true }
        : { tab: "unknown", connected: false, settled: false };
};

/**
 * Whether the Inbox has an "Agent work" tab for this person, and whether it opens on it. One
 * small read per Inbox visit. The last answer is kept, so a visit does not wait for it.
 */
export const useBoardSummary = (userId: string, teamId: string): BoardSummaryState => {
    const { accessToken } = useAuth();
    const key = cacheKey(userId, teamId);
    const [state, setState] = useState(() => ({ key, ...fromCache(key) }));

    useEffect(() => {
        let gone = false;
        if (!userId || !teamId) return;
        setState((current) => (current.key === key ? current : { key, ...fromCache(key) }));
        void loadBoardSummary(accessToken, teamId).then((result) => {
            if (gone) return;
            if (result.status === "ok") {
                remember(key, result.data.connected);
                setState({ key, tab: "on", connected: result.data.connected, settled: true });
            } else if (result.status === "missing") {
                remember(key, null);
                setState({ key, tab: "off", connected: false, settled: true });
            } else {
                setState((current) => ({ ...current, settled: true }));
            }
        });
        return () => {
            gone = true;
        };
    }, [accessToken, key, teamId, userId]);

    // Another team's answer is never used for this one.
    return state.key === key ? state : fromCache(key);
};
