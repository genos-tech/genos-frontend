import { fmt } from "../../i18n";

// What genos-api sends when a model call gave no answer. It is for logs and the eval runner, so a
// person reads the caller's own sentence instead. Every other error message is written for them.
const FAILED_MODEL_CALL = /^(LLM call failed\b|LLM returned an empty summary\b)/;

export const readableAiError = (message: string, sentence: string): string =>
    FAILED_MODEL_CALL.test(message) ? sentence : message;

// An answer can also end in one of these. Each has its own sentence, and a crash keeps its
// reference code so support can find it.
const CRASHED = /^Agent crashed \(ref (.+)\)\.$/;
const EMPTY_RESPONSE = "Model returned an empty response.";
const STEP_LIMIT = /^Agent did not reach a final answer in \d+ steps\.$/;

type StoppedSentence =
    | "badToolCall"
    | "modelStopped"
    | "promptBlocked"
    | "lengthLimit"
    | "conversationTooLong"
    | "declined"
    | "requestTooLarge"
    | "creditsRanOut"
    | "writeTooLong";

// A run that ended without an answer, matched word for word, to the sentence that stands for it.
const STOPPED = new Map<string, StoppedSentence>([
    [
        "The AI model could not put together the request it needed in order to answer, even after a second try. Please try again, or ask in a simpler or narrower way.",
        "badToolCall",
    ],
    [
        "The AI model stopped without giving an answer, even after a second try. This is usually temporary: please try again in a moment.",
        "modelStopped",
    ],
    [
        "The AI model's safety check blocked this request before it could be answered. Try rephrasing it or asking about something more specific.",
        "promptBlocked",
    ],
    [
        "The AI model used up its length limit thinking about this and did not write an answer. Ask for a smaller part of it, or a narrower question.",
        "lengthLimit",
    ],
    [
        "This conversation has grown too long for the AI model to answer in. Start a new conversation, or ask about a smaller part of it.",
        "conversationTooLong",
    ],
    [
        "The AI model declined to answer this request. Try rephrasing it or asking about something more specific.",
        "declined",
    ],
    [
        "This request grew too large to finish. Try narrowing it to a more specific question.",
        "requestTooLarge",
    ],
    [
        "You've run out of AI credits, so this request stopped partway. Your credits reset at the start of next month — or upgrade your plan to keep going now.",
        "creditsRanOut",
    ],
    [
        "That was too long to write in one go, so nothing was proposed. Ask for it in smaller parts (for example a few tasks at a time, or one section at a time), or ask for a shorter version.",
        "writeTooLong",
    ],
]);

/** True for a run that stopped partway because the AI credits ran out. */
export const isCreditsStop = (message: string | null | undefined): boolean =>
    STOPPED.get(message ?? "") === "creditsRanOut";

export interface AgentErrorSentences extends Record<StoppedSentence, string> {
    notAnswered: string;
    // Carries `{ref}`.
    agentCrashed: string;
    emptyResponse: string;
    stepLimit: string;
}

export const readableAgentError = (message: string, sentences: AgentErrorSentences): string => {
    const ref = CRASHED.exec(message)?.[1];
    if (ref) return fmt(sentences.agentCrashed, { ref });
    if (message === EMPTY_RESPONSE) return sentences.emptyResponse;
    if (STEP_LIMIT.test(message)) return sentences.stepLimit;
    const stopped = STOPPED.get(message);
    if (stopped) return sentences[stopped];
    return readableAiError(message, sentences.notAnswered);
};

// genos-api also ends some answers with a notice of its own, inside the answer's text.
const CUT_OFF_NOTICE =
    "This reply was cut off because it reached the length limit. Ask me to continue, or, if you asked me to write something, ask for it in smaller parts.";
const STOPPED_START = "This reply was stopped early by the AI model's ";
const STOPPED_NOTICE =
    /^This reply was stopped early by the AI model's (.+), so it may be incomplete\. Try rephrasing, or ask me to continue\.$/;
// The whole of the last paragraph: `*(notice)*`.
const CLOSING_NOTICE = /\n\n\*\(([^\n]+)\)\*\s*$/;

type CheckName =
    | "checkSafety"
    | "checkRepeatedText"
    | "checkBlockedTerms"
    | "checkContentPolicy"
    | "checkPersonalData"
    | "checkContentFilter";

const CHECKS = new Map<string, CheckName>([
    ["safety check", "checkSafety"],
    ["check against repeating existing text", "checkRepeatedText"],
    ["blocked-terms check", "checkBlockedTerms"],
    ["content policy", "checkContentPolicy"],
    ["personal-data check", "checkPersonalData"],
    ["content filter", "checkContentFilter"],
]);

export interface AnswerNoticeSentences extends Record<CheckName, string> {
    cutOffNotice: string;
    // Carries `{check}`.
    stoppedNotice: string;
}

const readableNotice = (notice: string, sentences: AnswerNoticeSentences): string | null => {
    if (notice === CUT_OFF_NOTICE) return sentences.cutOffNotice;
    const check = CHECKS.get(STOPPED_NOTICE.exec(notice)?.[1] ?? "");
    return check ? fmt(sentences.stoppedNotice, { check: sentences[check] }) : null;
};

/** An answer as a person reads it: its closing notice in their language. */
export const readableAnswer = (answer: string, sentences: AnswerNoticeSentences): string => {
    const closing = CLOSING_NOTICE.exec(answer);
    const sentence = closing && readableNotice(closing[1], sentences);
    return sentence ? `${answer.slice(0, closing.index)}\n\n*(${sentence})*` : answer;
};

/** A line of a scheduled report: the closing notice is a line of its own, without emphasis. */
export const readableReportLine = (line: string, sentences: AnswerNoticeSentences): string => {
    const inner = /^\((.+)\)$/.exec(line)?.[1];
    const sentence = inner && readableNotice(inner, sentences);
    return sentence ? `(${sentence})` : line;
};

/** A short preview of an answer: one line, which may end inside the notice (`...`). */
export const readableAnswerPreview = (
    preview: string,
    sentences: AnswerNoticeSentences
): string => {
    const at = preview.lastIndexOf("*(");
    if (at < 0) return preview;
    const tail = preview.slice(at + 2);
    if (tail.endsWith(")*")) {
        const sentence = readableNotice(tail.slice(0, -2), sentences);
        return sentence ? `${preview.slice(0, at)}(${sentence})` : preview;
    }
    const clipped = tail.endsWith("...") ? tail.slice(0, -3) : "";
    const isNotice =
        clipped.startsWith("This reply was") &&
        (CUT_OFF_NOTICE.startsWith(clipped) ||
            STOPPED_START.startsWith(clipped) ||
            clipped.startsWith(STOPPED_START));
    return isNotice ? `${preview.slice(0, at).trimEnd()}...` : preview;
};
