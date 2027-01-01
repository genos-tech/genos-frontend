import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../../context/authState";
import { onQuestionsChanged } from "../agentQuestionsEvent";
import { QUESTIONS_REFRESH_MS } from "../hooks/useOpenAgentQuestions";
import { loadAgentBoard, type AgentBoard } from "./agentBoard";

type State = {
    key: string;
    board: AgentBoard | null;
    /** `failed`: the last read failed; `board` is the one read before it, if any. */
    status: "loading" | "ready" | "failed" | "missing";
};

// What was shown last, in memory only: switching tabs does not blank the list.
let lastShown: { key: string; board: AgentBoard } | null = null;

const start = (key: string): State => {
    const board = lastShown?.key === key ? lastShown.board : null;
    return { key, board, status: board ? "ready" : "loading" };
};

/**
 * The board, read only while the tab is open: on opening, when something new reaches the inbox
 * (`refreshKey`), after an answer, when the page comes back to the front and every minute while
 * it is visible (as the agent questions are). A failed read keeps what is shown and says so.
 */
export const useAgentBoard = (userId: string, teamId: string, refreshKey: string) => {
    const { accessToken } = useAuth();
    const key = `${userId}:${teamId}`;
    const [state, setState] = useState<State>(() => start(key));
    const latest = useRef(0);

    const refresh = useCallback(async () => {
        if (!teamId) return;
        const ticket = ++latest.current;
        const result = await loadAgentBoard(accessToken, teamId);
        // A slow answer never replaces a newer one, nor another team's.
        if (ticket !== latest.current) return;
        if (result.status === "ok") {
            lastShown = { key, board: result.data };
            setState({ key, board: result.data, status: "ready" });
        } else if (result.status === "missing") {
            lastShown = null;
            setState({ key, board: null, status: "missing" });
        } else {
            // A new object each time: the screen draws again, so its "2 min ago" keeps counting.
            setState((current) => ({
                key,
                board: current.key === key ? current.board : null,
                status: "failed",
            }));
        }
    }, [accessToken, key, teamId]);

    useEffect(() => {
        void refresh();
    }, [refresh, refreshKey]);

    useEffect(() => onQuestionsChanged(() => void refresh()), [refresh]);

    useEffect(() => {
        const look = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        const timer = window.setInterval(look, QUESTIONS_REFRESH_MS);
        document.addEventListener("visibilitychange", look);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", look);
        };
    }, [refresh]);

    return { ...(state.key === key ? state : start(key)), refresh };
};
