// Open agent questions in the Inbox (MIP-3286). An agent asks a person something on a task
// (MIP-3285); the person may answer anywhere (terminal, chat, a plain comment), and an answer
// given there closes the question here too. This file is the whole wire: read the open ones,
// send a one-tap answer. Nothing here is required of the person: a question nobody taps stays.
//
// The read is `GET /api/v2/task/questions/open/?team_id=` (genos-api, MIP-3285). It answers
// `{questions: [], count: 0}` while the server switch is off, and 404s on a server that predates
// it: both read as "no questions", so the merge order of the two halves does not matter.
//
// The write is `POST /api/v2/task/questions/answer/`.
// TODO(MIP-3285): the answer endpoint is not published yet; this is the shape requested in the
// task comment. Until it exists a tap fails calmly (`failed`) and the question stays open.

import axios from "axios";

import { ANALYTICS_EVENTS } from "../../../services/analytics";
import { authApi } from "../../../services/api";
import { trackProductEvent } from "../../../services/productEvents";
import { checkText } from "../../safety/filterLine/checkText";
import { refusalFrom, type TextRefusal } from "../../safety/filterLine/textRefusal";
import { isSafetyOn } from "../../safety/safetySwitch";

/** One open question, as the server lists it (snake_case on the wire, mapped below). */
export type AgentQuestion = {
    taskId: number;
    displayId: string;
    taskTitle: string;
    projectId: number | null;
    /** The task comment that shows the question: with `taskId` it is the question's identity. */
    commentId: number;
    question: string;
    options: string[];
    /** The asking agent's recommendation: the text of one option, or free words. */
    recommendation: string;
    /** The option the server reads in the recommendation, by the same rule that records a tap on
     *  it as "took the recommendation". Absent on an older server. */
    recommendedOption?: string | null;
    dueDate: string | null;
    askedBy: { id: string; name: string } | null;
    askedAt: string;
    /** App path of the task the question sits on. */
    path: string;
};

export const questionKey = (q: Pick<AgentQuestion, "taskId" | "commentId">): string =>
    `${q.taskId}:${q.commentId}`;

type WireQuestion = {
    task_id?: number;
    display_id?: string;
    task_title?: string;
    project_id?: number | null;
    comment_id?: number;
    question?: string;
    options?: unknown;
    recommendation?: string | null;
    recommended_option?: string | null;
    due_date?: string | null;
    asked_by?: { id?: string; name?: string } | null;
    asked_at?: string;
    path?: string;
};

/** A row that cannot be shown (no task or comment to answer on, no question text) is dropped
 *  rather than drawn as a card that cannot be answered. */
export const mapQuestion = (w: WireQuestion): AgentQuestion | null => {
    if (typeof w.task_id !== "number" || typeof w.comment_id !== "number") return null;
    const question = (w.question ?? "").trim();
    if (question === "") return null;
    const options = Array.isArray(w.options)
        ? w.options.filter((o): o is string => typeof o === "string" && o.trim() !== "")
        : [];
    return {
        taskId: w.task_id,
        displayId: w.display_id ?? "",
        taskTitle: w.task_title ?? "",
        projectId: w.project_id ?? null,
        commentId: w.comment_id,
        question,
        options,
        recommendation: (w.recommendation ?? "").trim(),
        recommendedOption: w.recommended_option ?? null,
        dueDate: w.due_date ?? null,
        askedBy: w.asked_by?.id ? { id: w.asked_by.id, name: w.asked_by.name ?? "" } : null,
        askedAt: w.asked_at ?? "",
        path: w.path ?? "",
    };
};

/** The option the asking agent recommends: the one the server names (MIP-4314), else the one the
 *  recommendation repeats exactly (any letter case). `null` when neither is certain. */
export const recommendedOption = (
    q: Pick<AgentQuestion, "options" | "recommendation" | "recommendedOption">
) => {
    if (q.recommendedOption && q.options.includes(q.recommendedOption)) return q.recommendedOption;
    const wanted = q.recommendation.toLowerCase();
    if (wanted === "") return null;
    return q.options.find((o) => o.toLowerCase() === wanted) ?? null;
};

/** The first time one of the asker's AI apps was given the answer (MIP-4196), and which kind of
 *  app. Absent until then, and on a server that predates it. */
export type PickedUp = { app: string; at: string };

export type WirePickedUp = { app?: string | null; at?: string | null } | null | undefined;

export const mapPickedUp = (w: WirePickedUp): PickedUp | null =>
    w?.at ? { app: w.app ?? "", at: w.at } : null;

/** A question that is no longer open, as the server lists it for 14 days: the answer, where it
 *  was given (the card, a terminal, a chat...) and when. Shown as a quiet line, never a card. */
export type AnsweredQuestion = AgentQuestion & {
    /** Its task closed (MIP-3348): nobody answered, the question just stopped waiting. `at` is
     *  when the task closed. Reopening the task brings the question back as an open card. */
    closedWithTask?: { at: string };
    answer: {
        /** What was given: the chosen option or the typed text (a choice wins). */
        text: string;
        by: string | null;
        where: string | null;
        at: string;
        pickedUp?: PickedUp | null;
    };
};

type WireAnswered = WireQuestion & {
    closed_with_task?: boolean;
    closed_at?: string | null;
    answer?: {
        choice?: string | null;
        text?: string | null;
        by?: string | null;
        where?: string | null;
        at?: string | null;
        picked_up?: WirePickedUp;
    } | null;
};

/** A row with no answer text, or that cannot be shown as a question, is dropped. */
export const mapAnswered = (w: WireAnswered): AnsweredQuestion | null => {
    const q = mapQuestion(w);
    if (q && w.closed_with_task === true) {
        const at = w.closed_at ?? "";
        return { ...q, closedWithTask: { at }, answer: { text: "", by: null, where: null, at } };
    }
    const a = w.answer;
    if (!q || !a) return null;
    const text = (a.choice ?? a.text ?? "").trim();
    if (text === "") return null;
    return {
        ...q,
        answer: {
            text,
            by: a.by ?? null,
            where: a.where?.trim() || null,
            at: a.at ?? "",
            pickedUp: mapPickedUp(a.picked_up),
        },
    };
};

export type AgentQuestions = { open: AgentQuestion[]; answered: AnsweredQuestion[] };

const NONE: AgentQuestions = { open: [], answered: [] };

/** The open questions the caller decides, and those answered in the last 14 days (wherever they
 *  were answered). `null` means the read failed (keep what is shown). A server that predates
 *  `include_answered` simply sends no `answered`: no history, nothing wrong. */
export const loadAgentQuestions = async (
    accessToken: string | null,
    teamId: string
): Promise<AgentQuestions | null> => {
    const api = authApi(accessToken);
    if (!api || !teamId) return null;
    try {
        const res = await api.get("/task/questions/open/", {
            params: { team_id: teamId, include_answered: 1 },
            suppressErrorToast: true,
        });
        const rows: unknown = res.data?.questions;
        if (!Array.isArray(rows)) return NONE;
        const done: unknown = res.data?.answered;
        return {
            open: rows
                .map((row) => mapQuestion(row as WireQuestion))
                .filter((q): q is AgentQuestion => q !== null),
            answered: Array.isArray(done)
                ? done
                      .map((row) => mapAnswered(row as WireAnswered))
                      .filter((q): q is AnsweredQuestion => q !== null)
                : [],
        };
    } catch (error) {
        // A server that predates the endpoint: nothing to show, nothing wrong.
        if (axios.isAxiosError(error) && error.response?.status === 404) return NONE;
        return null;
    }
};

/** Just the open ones. */
export const loadOpenAgentQuestions = async (
    accessToken: string | null,
    teamId: string
): Promise<AgentQuestion[] | null> =>
    (await loadAgentQuestions(accessToken, teamId))?.open ?? null;

/** What a tap did, kept by the list so the card keeps showing it after the refresh drops the
 *  question from the open ones. */
export type QuestionOutcome =
    | { kind: "saving"; answer: string }
    | { kind: "saved"; answer: string }
    | { kind: "already"; answer: string; where: string | null }
    /** `refusal`: the content filter did not take the typed answer (MIP-3694). */
    | { kind: "failed"; refusal?: TextRefusal };

/** Who answered, and where, when somebody else got there first. */
export type AnsweredElsewhere = {
    answer: string;
    by: string | null;
    where: string | null;
};

export type AnswerResult =
    | { kind: "saved"; answer: string }
    | { kind: "already"; elsewhere: AnsweredElsewhere }
    | { kind: "gone" }
    | { kind: "failed"; refusal?: TextRefusal };

type AnswerBody = { choice: string } | { answerText: string };

/** Record the answer given on the card. A 409 is not an error: the question was answered
 *  somewhere else a moment ago, and the card says by whom. */
export const answerAgentQuestion = async (
    accessToken: string | null,
    teamId: string,
    q: Pick<AgentQuestion, "taskId" | "commentId">,
    body: AnswerBody
): Promise<AnswerResult> => {
    const api = authApi(accessToken);
    if (!api) return { kind: "failed" };
    const text = "choice" in body ? body.choice : body.answerText;
    try {
        await api.post(
            "/task/questions/answer/",
            {
                team_id: teamId,
                task_id: q.taskId,
                comment_id: q.commentId,
                ...("choice" in body ? { choice: body.choice } : { answer_text: body.answerText }),
                answered_where: "Genos",
            },
            { suppressErrorToast: true }
        );
        trackProductEvent(ANALYTICS_EVENTS.AGENT_QUESTION_ANSWERED);
        return { kind: "saved", answer: text };
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const status = error.response?.status;
            if (status === 409) {
                const a = (error.response?.data as { answer?: Record<string, unknown> })?.answer;
                const shown = String(a?.choice ?? a?.text ?? "");
                return {
                    kind: "already",
                    elsewhere: {
                        answer: shown,
                        by: typeof a?.by === "string" ? a.by : null,
                        where: typeof a?.where === "string" ? a.where : null,
                    },
                };
            }
            if (status === 404) return { kind: "gone" };
            // The API writes the answer as a task comment, and a comment the content filter did
            // not take comes back without its reason: ask for it (MIP-3694).
            const refusal =
                status === 422
                    ? refusalFrom(error.response?.data)
                    : status === 400 && isSafetyOn()
                      ? await checkText(accessToken, teamId, text)
                      : null;
            if (refusal) return { kind: "failed", refusal };
        }
        return { kind: "failed" };
    }
};

/** What the card or the task comment shows after an answer was sent. `null`: the question is not
 *  there for this person any more, so whatever showed it lets go quietly. */
export const outcomeOf = (result: AnswerResult, given: string): QuestionOutcome | null => {
    if (result.kind === "saved") return { kind: "saved", answer: result.answer };
    if (result.kind === "already") {
        return {
            kind: "already",
            answer: result.elsewhere.answer || given,
            where: result.elsewhere.where,
        };
    }
    return result.kind === "gone" ? null : result;
};
