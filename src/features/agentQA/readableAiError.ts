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
    | "conversationTooLong";

// A model that ended without an answer, matched word for word, to the sentence that stands for it.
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
]);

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
