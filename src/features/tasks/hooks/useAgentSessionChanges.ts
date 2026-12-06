import { useCallback, useEffect, useState } from "react";
import axios from "axios";

import { useAuth } from "../../../context/authState";
import {
    AGENT_SESSION_PAGE_LIMIT,
    AgentWorkItem,
    AgentWorkPeriod,
    loadAgentWork,
} from "../services/loadAgentWork";

export type AgentSessionChanges = {
    status: "loading" | "ready" | "error";
    /** Each change with the id of its project (`null`: no project), newest first. */
    items: { item: AgentWorkItem; projectId: number | null }[];
    retry: () => void;
};

/** The api's cursor stops at offset 2000; a session never needs more requests than this. */
const MAX_PAGES = 12;

/**
 * Every change of one session (MIP-2952): `GET /agent/work/?run_id=` page after page until the
 * cursor ends, so the list is not limited to the rows of the tab's own list. Idle while `runId`
 * is null. A failure is a status, never an exception: the dialog shows it, the tab does not.
 */
export const useAgentSessionChanges = (
    teamId: string,
    days: AgentWorkPeriod,
    runId: string | null
): AgentSessionChanges => {
    const { accessToken } = useAuth();
    const [state, setState] = useState<Pick<AgentSessionChanges, "status" | "items">>({
        status: "loading",
        items: [],
    });
    const [token, setToken] = useState(0);
    const retry = useCallback(() => setToken((n) => n + 1), []);

    useEffect(() => {
        if (!runId) return;
        const controller = new AbortController();
        setState({ status: "loading", items: [] });
        (async () => {
            const query = {
                teamId,
                days,
                projectId: null,
                agent: null,
                userId: null,
                kind: null,
                runId,
            };
            const seen = new Set<string>();
            const items: AgentSessionChanges["items"] = [];
            let cursor: string | null = null;
            try {
                for (let i = 0; i < MAX_PAGES; i++) {
                    const res = await loadAgentWork(accessToken, query, {
                        cursor,
                        signal: controller.signal,
                        limit: AGENT_SESSION_PAGE_LIMIT,
                    });
                    if (res.status !== "ok") {
                        setState({ status: "error", items: [] });
                        return;
                    }
                    for (const group of res.page.groups) {
                        for (const item of group.items) {
                            if (seen.has(item.id)) continue;
                            seen.add(item.id);
                            items.push({ item, projectId: group.project?.id ?? null });
                        }
                    }
                    cursor = res.page.next_cursor;
                    if (!cursor) break;
                }
                items.sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at));
                setState({ status: "ready", items });
            } catch (error) {
                if (!axios.isCancel(error)) setState({ status: "error", items: [] });
            }
        })();
        return () => controller.abort();
    }, [accessToken, teamId, days, runId, token]);

    return { ...state, retry };
};
