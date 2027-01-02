// The questions an agent asked on ONE task, for its comment list (MIP-3352).
//
// A question is a normal task comment plus a record with its options, its decider and, later, its
// answer (genos-api MIP-3285). The Inbox card reads the decider's open ones
// (`features/inbox/services/agentQuestions.ts`); this reads every one on the task, for anyone who
// can open it: the decider gets the answer controls, the others the state.
//
// The read is `GET /api/v2/task/questions/by-task/?team_id=&task_id=`. It answers
// `{questions: []}` while the server switch is off and 404s on a server that predates it: both read
// as "no questions", so the comments stay plain text and the merge order of the two halves does not
// matter. Answering is the Inbox's `answerAgentQuestion` (one endpoint for both places).

import axios from "axios";

import { authApi } from "../../../services/api";
import { createRequestCache } from "../../../services/requestCache";
import {
    mapPickedUp,
    type PickedUp,
    type WirePickedUp,
} from "../../inbox/services/agentQuestions";

export type TaskQuestionState = "open" | "answered" | "closed_with_task";

export type TaskQuestion = {
    /** The task comment that shows the question: the key the comment list looks it up by. */
    commentId: number;
    question: string;
    options: string[];
    /** The asking agent's recommendation: the text of one option, or free words. */
    recommendation: string;
    /** As on `AgentQuestion`: the option the server reads in the recommendation. */
    recommendedOption?: string | null;
    dueDate: string | null;
    decider: { id: string; name: string } | null;
    state: TaskQuestionState;
    /** Only the decider of an open question, who may post on the task. */
    canAnswer: boolean;
    /** Once answered, wherever (this comment, the Inbox, a terminal, a chat, another app). */
    answer: {
        text: string;
        by: string | null;
        where: string | null;
        at: string;
        /** When an AI app of the asker was given the answer (MIP-4196). */
        pickedUp?: PickedUp | null;
    } | null;
    /** When the task closed, for a question that closed with it. */
    closedAt: string | null;
};

type WireQuestion = {
    comment_id?: number;
    question?: string;
    options?: unknown;
    recommendation?: string | null;
    recommended_option?: string | null;
    due_date?: string | null;
    decider?: { id?: string; name?: string } | null;
    state?: string;
    can_answer?: boolean;
    answer?: {
        choice?: string | null;
        text?: string | null;
        by?: string | null;
        where?: string | null;
        at?: string | null;
        picked_up?: WirePickedUp;
    } | null;
    closed_at?: string | null;
};

const STATES: readonly string[] = ["open", "answered", "closed_with_task"];

/** A row that cannot be shown (no comment to put it under, no text, a state this app does not know)
 *  is dropped: its comment stays plain text. */
export const mapTaskQuestion = (w: WireQuestion): TaskQuestion | null => {
    if (typeof w.comment_id !== "number") return null;
    const question = (w.question ?? "").trim();
    if (question === "" || !STATES.includes(w.state ?? "")) return null;
    const state = w.state as TaskQuestionState;
    const a = w.answer;
    const answerText = (a?.choice ?? a?.text ?? "").trim();
    if (state === "answered" && answerText === "") return null;
    return {
        commentId: w.comment_id,
        question,
        options: Array.isArray(w.options)
            ? w.options.filter((o): o is string => typeof o === "string" && o.trim() !== "")
            : [],
        recommendation: (w.recommendation ?? "").trim(),
        recommendedOption: w.recommended_option ?? null,
        dueDate: w.due_date ?? null,
        decider: w.decider?.id ? { id: w.decider.id, name: w.decider.name ?? "" } : null,
        state,
        canAnswer: state === "open" && w.can_answer === true,
        answer:
            state === "answered" && a
                ? {
                      text: answerText,
                      by: a.by ?? null,
                      where: a.where?.trim() || null,
                      at: a.at ?? "",
                      pickedUp: mapPickedUp(a.picked_up),
                  }
                : null,
        closedAt: w.closed_at ?? null,
    };
};

export const NO_TASK_QUESTIONS: TaskQuestion[] = [];

// Dedup only (no TTL): several lists of the same task (the page and a preview over it) share one
// request, and every later read goes to the server.
const reads = createRequestCache<TaskQuestion[] | null>({ ttlMs: 0 });

/** The questions on this task. `null` means the read failed (keep what is shown). `force` skips
 *  a read already on its way: it started before the change the caller just made. */
export const loadTaskQuestions = (
    accessToken: string | null,
    teamId: string,
    taskId: number,
    force = false
): Promise<TaskQuestion[] | null> => {
    const api = authApi(accessToken);
    if (!api || !teamId || !taskId) return Promise.resolve(null);
    return reads.get(
        `${teamId}:${taskId}`,
        async () => {
            try {
                const res = await api.get("/task/questions/by-task/", {
                    params: { team_id: teamId, task_id: taskId },
                    suppressErrorToast: true,
                });
                const rows: unknown = res.data?.questions;
                if (!Array.isArray(rows)) return NO_TASK_QUESTIONS;
                return rows
                    .map((row) => mapTaskQuestion(row as WireQuestion))
                    .filter((q): q is TaskQuestion => q !== null);
            } catch (error) {
                // A server that predates the endpoint, or a task this person can not open any
                // more: nothing to show, nothing wrong.
                if (axios.isAxiosError(error) && error.response?.status === 404) {
                    return NO_TASK_QUESTIONS;
                }
                return null;
            }
        },
        { forceRefresh: force }
    );
};

/** The same list again, reusing the objects that did not change, so a poll that found nothing new
 *  re-renders nothing (the bubbles compare their question by reference). */
export const settleQuestions = (prev: TaskQuestion[], next: TaskQuestion[]): TaskQuestion[] => {
    const before = new Map(prev.map((q) => [q.commentId, q]));
    const merged = next.map((q) => {
        const old = before.get(q.commentId);
        return old && JSON.stringify(old) === JSON.stringify(q) ? old : q;
    });
    const same = merged.length === prev.length && merged.every((q, i) => q === prev[i]);
    return same ? prev : merged.length === 0 ? NO_TASK_QUESTIONS : merged;
};
