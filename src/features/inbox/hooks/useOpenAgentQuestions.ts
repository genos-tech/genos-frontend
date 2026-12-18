import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../../context/authState";
import type { QuestionOutcome } from "../components/AgentQuestionCard";
import {
    answerAgentQuestion,
    loadOpenAgentQuestions,
    questionKey,
    type AgentQuestion,
} from "../services/agentQuestions";

/** How often an open Requests tab looks again, while the page is visible. An answer given in a
 *  terminal or a chat closes the question; this is how the card notices. */
export const QUESTIONS_REFRESH_MS = 60_000;

export type QuestionCard = { question: AgentQuestion; outcome?: QuestionOutcome };

/**
 * The agent questions for the Requests tab (MIP-3286): what to draw, and the one-tap answer.
 *
 * Reads on mount, whenever the inbox itself refreshed (`refreshKey`: the card clears with the
 * rest of the inbox), when the tab comes back to the front, and every minute while it is
 * visible. A failed read keeps what is shown, and a slow read can not bring back a question a
 * newer one already dropped.
 *
 * A question answered on its card stays on screen showing the answer, even after the server stops
 * listing it as open: the card says what was chosen, in place, instead of vanishing under the
 * finger. A question answered somewhere ELSE is simply no longer listed and its card is gone,
 * with nothing to dismiss.
 */
export const useOpenAgentQuestions = (teamId: string, refreshKey: unknown) => {
    const { accessToken } = useAuth();
    const [questions, setQuestions] = useState<AgentQuestion[]>([]);
    const [outcomes, setOutcomes] = useState<Record<string, QuestionOutcome>>({});
    // Questions answered here, so their cards stay (and keep their place) once closed.
    const kept = useRef<Map<string, AgentQuestion>>(new Map());
    const latest = useRef(0);

    const refresh = useCallback(async () => {
        if (!teamId) return;
        const ticket = ++latest.current;
        const next = await loadOpenAgentQuestions(accessToken, teamId);
        if (next === null || ticket !== latest.current) return;
        setQuestions(next);
    }, [accessToken, teamId]);

    useEffect(() => {
        void refresh();
    }, [refresh, refreshKey]);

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

    const answer = useCallback(
        async (q: AgentQuestion, choice: string) => {
            const key = questionKey(q);
            const set = (outcome: QuestionOutcome | null) =>
                setOutcomes((o) => {
                    const { [key]: _old, ...rest } = o;
                    return outcome ? { ...rest, [key]: outcome } : rest;
                });
            kept.current.set(key, q);
            set({ kind: "saving", answer: choice });
            const result = await answerAgentQuestion(accessToken, teamId, q, { choice });
            if (result.kind === "saved") {
                set({ kind: "saved", answer: result.answer });
            } else if (result.kind === "already") {
                set({
                    kind: "already",
                    answer: result.elsewhere.answer || choice,
                    where: result.elsewhere.where,
                });
            } else if (result.kind === "gone") {
                // Not there for this person any more: let the card go quietly.
                kept.current.delete(key);
                set(null);
            } else {
                kept.current.delete(key);
                set({ kind: "failed" });
                return;
            }
            void refresh();
        },
        [accessToken, teamId, refresh]
    );

    const open = new Set(questions.map(questionKey));
    const cards: QuestionCard[] = questions.map((question) => ({
        question,
        outcome: outcomes[questionKey(question)],
    }));
    for (const [key, question] of kept.current) {
        const outcome = outcomes[key];
        if (!open.has(key) && (outcome?.kind === "saved" || outcome?.kind === "already")) {
            cards.push({ question, outcome });
        }
    }
    return { cards, answer, refresh };
};
