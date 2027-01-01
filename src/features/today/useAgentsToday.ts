import { useLayoutEffect, useState } from "react";
import axios from "axios";

import { useTokenSession } from "../../hooks/common/useTokenSession";
import { AgentsToday, loadAgentsToday } from "./agentsToday";
import { recallAgents, rememberAgents, todayTurn } from "./todayMemory";

/**
 * The data of the "Your agents today" card (MIP-2004): one request per mount, never polled, and
 * `null` for every case that means "show nothing" (loading, failure, no activity). The last
 * numbers show while the new ones load (MIP-3884), so the card does not push the page down.
 */
export const useAgentsToday = (
    accessToken: string | null,
    teamId: string | null | undefined,
    userId: string | null | undefined
): AgentsToday | null => {
    const [answer, setAnswer] = useState<{ teamId: string; data: AgentsToday | null } | null>(
        null
    );

    const { getToken, sessionKey } = useTokenSession(accessToken);
    useLayoutEffect(() => {
        if (!teamId || !userId) return undefined;
        const controller = new AbortController();
        const askedAt = todayTurn();
        setAnswer({ teamId, data: recallAgents(userId, teamId) });
        (async () => {
            try {
                const result = await loadAgentsToday(getToken(), teamId, controller.signal);
                if (controller.signal.aborted) return;
                const data = result.status === "ok" ? result.data : null;
                // A failed request says nothing about the day: the next visit keeps the last.
                if (result.status !== "error") rememberAgents(askedAt, userId, teamId, data);
                setAnswer({ teamId, data });
            } catch (error) {
                if (!axios.isCancel(error)) setAnswer({ teamId, data: null });
            }
        })();
        return () => controller.abort();
    }, [getToken, sessionKey, teamId, userId]);

    return answer && answer.teamId === teamId ? answer.data : null;
};
