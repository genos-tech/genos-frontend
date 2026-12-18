/**
 * "A question was answered (or let go) here: look again" (MIP-3352).
 *
 * An agent's question is ONE record that two surfaces draw: the Inbox card (one shared read for the
 * whole app, `useOpenAgentQuestions`) and the question under its task comment (`useTaskQuestions`).
 * Whichever one a person answers on says so here, and the other reads again at once, so the card
 * and the count clear when the answer is given in the task, and the open task shows the answer
 * when it is given in the Inbox. Answers given elsewhere (a terminal, a chat, another device) are
 * found by each surface's own refresh on focus and every minute.
 *
 * Same window-event shape as `taskEvents.ts` and `inboxResyncEvent.ts`: the two readers share no
 * React tree.
 */

const EVENT_NAME = "genos:agent-questions-changed";

export type QuestionsChangedDetail = {
    taskId: number;
    /** Where the person answered; a reader does not re-read for its own announcement. */
    source: "inbox" | "task";
};

export const announceQuestionsChanged = (detail: QuestionsChangedDetail): void => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent<QuestionsChangedDetail>(EVENT_NAME, { detail }));
};

export const onQuestionsChanged = (cb: (detail: QuestionsChangedDetail) => void): (() => void) => {
    const handler = (e: Event) => {
        const detail = (e as CustomEvent<QuestionsChangedDetail>).detail;
        if (detail) cb(detail);
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
};
