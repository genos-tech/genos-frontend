// Why the assistant stopped: the sentences for the server's own messages
// (`features/agentQA/readableAiError.ts`).
export const agentStops = {
    declined:
        "Genos declined to answer this question. Word it differently or ask about something more specific.",
    requestTooLarge:
        "This question needed too much work for Genos to finish. Ask a more specific one.",
    creditsRanOut:
        "You've run out of AI credits, so Genos stopped partway. Your credits reset at the start of next month. To continue now, upgrade your plan.",
    writeTooLong:
        "That was too long to write in one go, so nothing was proposed. Ask for it in smaller parts (for example a few tasks or one section at a time), or ask for a shorter version.",
    cutOffNotice:
        "This reply reached the length limit and was cut off. Ask Genos to continue. If you asked it to write something, ask for smaller parts.",
    stoppedNotice:
        "This reply was stopped early, so it may be incomplete. Reason: {check}. Word your question differently, or ask Genos to continue.",
    checkSafety: "safety check",
    checkRepeatedText: "check for copied text",
    checkBlockedTerms: "blocked-terms check",
    checkContentPolicy: "content policy",
    checkPersonalData: "personal-data check",
    checkContentFilter: "content filter",
};
