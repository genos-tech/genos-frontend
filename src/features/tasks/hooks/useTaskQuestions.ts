import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { announceQuestionsChanged, onQuestionsChanged } from "../../inbox/agentQuestionsEvent";
import {
    answerAgentQuestion,
    outcomeOf,
    type QuestionOutcome,
} from "../../inbox/services/agentQuestions";
import { emitTaskTouched, onTaskTouched } from "../services/taskEvents";
import {
    loadTaskQuestions,
    NO_TASK_QUESTIONS,
    settleQuestions,
    type TaskQuestion,
} from "../services/taskQuestions";
import { parseServerTime } from "../utils/relativeAge";

/** How often an open task looks again while a question on it waits and the page is visible. An
 *  answer given in the Inbox, a terminal or a chat closes the question; this is how the comment
 *  notices when no comment announced it. The Inbox's own read uses the same beat. */

export const TASK_QUESTIONS_REFRESH_MS = 60_000;
/** How long after an answer the list keeps looking for "Picked up by …" (MIP-4196). */
export const PICK_UP_WATCH_MS = 15 * 60_000;

/** Something here may change by itself: an open question, or a fresh answer no app has yet. */
const maySettle = (q: TaskQuestion) => {
    if (q.state === "open") return true;
    if (q.state !== "answered" || !q.answer || q.answer.pickedUp) return false;
    return Date.now() - (parseServerTime(q.answer.at) ?? 0) < PICK_UP_WATCH_MS;
};

const NO_OUTCOMES: Record<number, QuestionOutcome> = {};

/**
 * The agent questions on one task, for its comment list (MIP-3352): what each question comment
 * shows under its text, and the one-tap answer.
 *
 * Reads when the task opens, when its comments change (a new comment may be a question, or the
 * "Answer" a person or an app just posted), when the tab comes back to the front, and every minute
 * while the page is visible and a question here still waits. Answering, in the task or in the
 * Inbox, announces itself (`agentQuestionsEvent`): the other reads again at once, so the Inbox card
 * and its count clear, and the open task shows the answer. A failed read keeps what is shown, and a
 * slow read can not bring back a state a newer one already replaced.
 *
 * Nothing here is required of the person, and nothing shows while the server has no questions on
 * the task (the switch off, an older server): the comments stay plain text.
 */
export const useTaskQuestions = (
    teamId: string | undefined,
    taskId: number | undefined,
    refreshKey: unknown
) => {
    // Optional: the list also mounts where no one is signed in (shared pages).
    const accessToken = useOptionalAccessToken();
    const [questions, setQuestions] = useState<TaskQuestion[]>(NO_TASK_QUESTIONS);
    const [outcomes, setOutcomes] = useState<Record<number, QuestionOutcome>>(NO_OUTCOMES);
    const latest = useRef(0);

    const refresh = useCallback(
        async (force = false) => {
            if (!teamId || !taskId) return;
            const ticket = ++latest.current;
            const next = await loadTaskQuestions(accessToken, teamId, taskId, force);
            if (next === null || ticket !== latest.current) return;
            setQuestions((prev) => settleQuestions(prev, next));
        },
        [accessToken, latest, taskId, teamId]
    );

    // Another task: nothing of the last one may stay under these comments.
    useEffect(() => {
        latest.current += 1;
        setQuestions(NO_TASK_QUESTIONS);
        setOutcomes(NO_OUTCOMES);
    }, [latest, taskId, teamId]);

    useEffect(() => {
        void refresh();
    }, [refresh, refreshKey]);

    const shown = useLatestRef(questions);
    useEffect(() => {
        const comeBack = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        const beat = () => {
            if (shown.current.some(maySettle)) comeBack();
        };
        const timer = window.setInterval(beat, TASK_QUESTIONS_REFRESH_MS);
        document.addEventListener("visibilitychange", comeBack);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", comeBack);
        };
    }, [refresh, shown]);

    // The Inbox answered one of ours, or a comment landed on this task (an "Answer" comment is how
    // an answer given in a terminal or a chat usually shows up here).
    useEffect(
        () =>
            onQuestionsChanged((detail) => {
                if (detail.taskId === taskId && detail.source !== "task") void refresh(true);
            }),
        [refresh, taskId]
    );
    useEffect(
        () =>
            onTaskTouched((detail) => {
                if (detail.taskId === taskId && detail.kind === "comment") void refresh();
            }),
        [refresh, taskId]
    );

    const answer = useCallback(
        async (q: TaskQuestion, given: string | { text: string }) => {
            if (!teamId || !taskId) return;
            const choice = typeof given === "string" ? given : given.text;
            const set = (outcome: QuestionOutcome | null) =>
                setOutcomes((o) => {
                    const { [q.commentId]: _old, ...rest } = o;
                    return outcome ? { ...rest, [q.commentId]: outcome } : rest;
                });
            set({ kind: "saving", answer: choice });
            const result = await answerAgentQuestion(
                accessToken,
                teamId,
                { taskId, commentId: q.commentId },
                typeof given === "string" ? { choice } : { answerText: choice }
            );
            set(outcomeOf(result, choice));
            if (result.kind === "failed") return;
            // Saved (or answered a moment ago elsewhere): the Inbox card and count clear, and the
            // "Answer" comment the server posted shows in this list.
            announceQuestionsChanged({ taskId, source: "task" });
            emitTaskTouched(taskId, "comment");
            void refresh(true);
        },
        [accessToken, refresh, taskId, teamId]
    );

    const byComment = useMemo(
        () => new Map(questions.map((q) => [q.commentId, q] as const)),
        [questions]
    );
    return { byComment, outcomes, answer };
};
