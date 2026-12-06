import { useEffect, useState } from "react";

import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fetchAgentQuiet, type AgentQuiet } from "../../services/mcpConnections";

/**
 * The no-activity check (MIP-2022), read once when `enabled` turns true. `null` until it
 * answers, when it could not be read, or while `enabled` is false: every one of those shows
 * nothing (a missing answer is never a warning).
 */
export const useAgentQuiet = (accessToken: string | null, enabled: boolean): AgentQuiet | null => {
    const [state, setState] = useState<AgentQuiet | null>(null);
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!enabled || !getToken()) return;
        let cancelled = false;
        void fetchAgentQuiet(getToken()).then((res) => {
            if (!cancelled) setState(res);
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey, enabled]);
    return enabled ? state : null;
};
