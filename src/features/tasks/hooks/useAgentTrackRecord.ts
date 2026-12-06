import { useEffect, useState } from "react";
import axios from "axios";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { loadAgentTrackRecord, type TrackRecord } from "../services/loadAgentTrackRecord";
import type { AgentWorkQuery } from "../services/loadAgentWork";

export type AgentTrackRecordView =
    | { status: "loading" }
    | { status: "hidden" }
    | { status: "ready"; record: TrackRecord };

/**
 * Data for the "Changed by a person soon after" block (MIP-2834). Fetched when the tab is open
 * (`enabled`) and again when the period, project, agent, person or team changes; a stale answer is
 * dropped. The `kind` filter is not sent (the block counts every kind of change). A failure, or an
 * answer with no apps, is `hidden`: the rest of the tab is unaffected.
 */
export const useAgentTrackRecord = (
    query: AgentWorkQuery,
    enabled: boolean
): AgentTrackRecordView => {
    const { accessToken } = useAuth();
    const [view, setView] = useState<AgentTrackRecordView>({ status: "loading" });
    const queryKey = [
        query.teamId,
        query.days,
        query.projectId ?? "",
        query.agent ?? "",
        query.userId ?? "",
    ].join("|");
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!enabled) return undefined;
        const controller = new AbortController();
        setView({ status: "loading" });
        (async () => {
            try {
                const result = await loadAgentTrackRecord(getToken(), query, {
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                setView(
                    result.status === "ok"
                        ? { status: "ready", record: result.record }
                        : { status: "hidden" }
                );
            } catch (error) {
                if (!axios.isCancel(error)) setView({ status: "hidden" });
            }
        })();
        return () => controller.abort();
        // `query` is represented by `queryKey`; the object itself is rebuilt each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, getToken, sessionKey, queryKey]);
    return view;
};
