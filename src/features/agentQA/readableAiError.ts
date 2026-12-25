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

export interface AgentErrorSentences {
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
    return readableAiError(message, sentences.notAnswered);
};
