import { useCallback, useEffect, useRef, useState } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { emitTaskTouched } from "../../tasks/services/taskEvents";
import { inWebPart } from "../../webPart/webPart";
import { announceQuestionsChanged, onQuestionsChanged } from "../agentQuestionsEvent";
import {
    answerAgentQuestion,
    loadAgentQuestions,
    outcomeOf,
    questionKey,
    type AgentQuestion,
    type AnsweredQuestion,
    type QuestionOutcome,
} from "../services/agentQuestions";

/** How often an open Requests tab looks again, while the page is visible. An answer given in a
 *  terminal or a chat closes the question; this is how the card notices. */
export const QUESTIONS_REFRESH_MS = 60_000;

export type QuestionCard = {
    question: AgentQuestion;
    outcome?: QuestionOutcome;
    /** When this device learned the answer (epoch ms), for a card answered here. */
    answeredAt?: number;
};

/**
 * The agent questions for the Requests tab (MIP-3286): what to draw, and the one-tap answer.
 *
 * Reads on mount, whenever something new reached the inbox (`refreshKey`, which must keep its
 * value while nothing did: a new value is another request), when the tab comes back to the front, and every minute while it is
 * visible. A failed read keeps what is shown, and a slow read can not bring back a question a
 * newer one already dropped.
 *
 * `openCount` is the number the badges show (MIP-3311).
 * `history` is what was answered in the last 14 days, wherever (this card, a terminal, a chat,
 * another app), for the quiet "Answered" lines below the cards.
 *
 * A question answered on its card stays on screen showing the answer, even after the server stops
 * listing it as open: the card says what was chosen, in place, instead of vanishing under the
 * finger. A question answered somewhere ELSE is simply no longer listed and its card is gone,
 * with nothing to dismiss.
 */
export const useOpenAgentQuestions = (teamId: string, refreshKey: unknown) => {
    // Optional: this runs for the whole app now (the badge), including where no one is signed in.
    const accessToken = useOptionalAccessToken();
    const [questions, setQuestions] = useState<AgentQuestion[]>([]);
    const [answered, setAnswered] = useState<AnsweredQuestion[]>([]);
    const [outcomes, setOutcomes] = useState<Record<string, QuestionOutcome>>({});
    // Questions answered here, so their cards stay (and keep their place) once closed.
    const kept = useRef<Map<string, AgentQuestion>>(new Map());
    const settledAt = useRef<Map<string, number>>(new Map());
    const latest = useRef(0);

    const refresh = useCallback(async () => {
        // A screen of the phone app has no inbox, nor its badge (MIP-3743).
        if (!teamId || inWebPart()) return;
        const ticket = ++latest.current;
        const next = await loadAgentQuestions(accessToken, teamId);
        if (next === null || ticket !== latest.current) return;
        setQuestions(next.open);
        setAnswered(next.answered);
    }, [accessToken, teamId]);

    // Another team: nothing of the last one may stay on screen or in the count.
    useEffect(() => {
        latest.current += 1;
        kept.current.clear();
        settledAt.current.clear();
        setQuestions([]);
        setAnswered([]);
        setOutcomes({});
    }, [teamId]);

    useEffect(() => {
        void refresh();
    }, [refresh, refreshKey]);

    // The same question answered under its task comment (MIP-3352): the card and the count clear now.
    useEffect(
        () =>
            onQuestionsChanged((detail) => {
                if (detail.source === "task") void refresh();
            }),
        [refresh]
    );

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
        async (q: AgentQuestion, given: string | { text: string }) => {
            const choice = typeof given === "string" ? given : given.text;
            const key = questionKey(q);
            const set = (outcome: QuestionOutcome | null) =>
                setOutcomes((o) => {
                    const { [key]: _old, ...rest } = o;
                    return outcome ? { ...rest, [key]: outcome } : rest;
                });
            kept.current.set(key, q);
            set({ kind: "saving", answer: choice });
            const result = await answerAgentQuestion(
                accessToken,
                teamId,
                q,
                typeof given === "string" ? { choice } : { answerText: choice }
            );
            const outcome = outcomeOf(result, choice);
            if (result.kind === "failed") {
                kept.current.delete(key);
                set(outcome);
                return;
            }
            // Not there for this person any more ("gone"): let the card go quietly.
            if (outcome === null) kept.current.delete(key);
            if (outcome !== null) settledAt.current.set(key, Date.now());
            set(outcome);
            // The open task shows the answer, and the "Answer" comment the server posted (MIP-3352).
            announceQuestionsChanged({ taskId: q.taskId, source: "inbox" });
            emitTaskTouched(q.taskId, "comment");
            void refresh();
        },
        [accessToken, teamId, refresh]
    );

    const open = new Set(questions.map(questionKey));
    const cards: QuestionCard[] = questions.map((question) => ({
        question,
        outcome: outcomes[questionKey(question)],
        answeredAt: settledAt.current.get(questionKey(question)),
    }));
    for (const [key, question] of kept.current) {
        const outcome = outcomes[key];
        if (!open.has(key) && (outcome?.kind === "saved" || outcome?.kind === "already")) {
            cards.push({ question, outcome, answeredAt: settledAt.current.get(key) });
        }
    }
    // The quiet history: answered anywhere in the last 14 days, newest first. A card answered on
    // this device is already on screen as a card, so its line waits for it to go.
    const shown = new Set(cards.map((c) => questionKey(c.question)));
    const history = answered.filter((a) => !shown.has(questionKey(a)));
    // What the Inbox icon and the Requests tab count (MIP-3311): the questions still waiting on
    // the person. One answered or being saved on this device is already off the count, so the
    // number drops under the finger; a failed save is still waiting.
    const openCount = questions.filter((q) => {
        const kind = outcomes[questionKey(q)]?.kind;
        return kind === undefined || kind === "failed";
    }).length;
    return { cards, history, openCount, answer, refresh };
};

export type AgentQuestionsState = ReturnType<typeof useOpenAgentQuestions>;
