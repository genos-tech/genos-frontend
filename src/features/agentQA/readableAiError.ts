// What genos-api sends when a model call gave no answer. It is for logs and the eval runner, so a
// person reads the caller's own sentence instead. Every other error message is written for them.
const FAILED_MODEL_CALL = /^(LLM call failed\b|LLM returned an empty summary\b)/;

export const readableAiError = (message: string, sentence: string): string =>
    FAILED_MODEL_CALL.test(message) ? sentence : message;
