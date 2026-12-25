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

// A run that ended without an answer, matched by the server's opening words to the sentence that
// stands for it. Opening words, not the whole text: this file is on the first screen's path.
const STOPPED: [string, StoppedSentence][] = [
    ["The AI model could not put together the request", "badToolCall"],
    ["The AI model stopped without giving an answer", "modelStopped"],
    ["The AI model's safety check blocked this request", "promptBlocked"],
    ["The AI model used up its length limit", "lengthLimit"],
    ["This conversation has grown too long", "conversationTooLong"],
    ["The AI model declined to answer", "declined"],
    ["This request grew too large", "requestTooLarge"],
    ["You've run out of AI credits, so this request", "creditsRanOut"],
    ["That was too long to write in one go", "writeTooLong"],
];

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
    const stopped = STOPPED.find(([opening]) => message.startsWith(opening));
    if (stopped) return sentences[stopped[1]];
    return readableAiError(message, sentences.notAnswered);
};

// genos-api also ends some answers with a notice of its own, inside the answer's text.
const CUT_OFF_NOTICE = "This reply was cut off because it reached the length limit.";
const STOPPED_NOTICE =
    /^This reply was stopped early by the AI model's (.+), so it may be incomplete\./;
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
    if (notice.startsWith(CUT_OFF_NOTICE)) return sentences.cutOffNotice;
    const check = CHECKS.get(STOPPED_NOTICE.exec(notice)?.[1] ?? "");
    return check ? fmt(sentences.stoppedNotice, { check: sentences[check] }) : null;
};

/** An answer as a person reads it: its closing notice in their language. */
export const readableAnswer = (answer: string, sentences: AnswerNoticeSentences): string => {
    const closing = CLOSING_NOTICE.exec(answer);
    const sentence = closing && readableNotice(closing[1], sentences);
    return sentence ? `${answer.slice(0, closing.index)}\n\n*(${sentence})*` : answer;
};
