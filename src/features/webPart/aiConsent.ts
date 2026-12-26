/**
 * The question before a person's data first goes to an AI (MIP-3489). The server asks it of the
 * phone app's session only, so on a page the app shows; a browser never gets this refusal.
 *
 * A request that was refused for it waits here while the dialog (`AiConsentHost`) is up, and is
 * sent again when the person allows it.
 */

/**
 * The wording of the question this app shows (`settings.aiConsent`). The server counts a yes
 * only to the wording it knows, so the two change together.
 */
export const AI_CONSENT_VERSION = "2026-12-draft-1";

export const isAiConsentRefusal = (status: number | undefined, data: unknown): boolean =>
    status === 403 && (data as { code?: unknown } | null)?.code === "ai_consent_required";

type Answer = (allowed: boolean) => void;

let waiting: Answer[] = [];
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const subscribeAiConsent = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};

export const aiConsentAsked = (): boolean => waiting.length > 0;

/** True once the person has allowed it and the server has that. With no dialog to ask: false. */
export const askForAiConsent = (): Promise<boolean> =>
    new Promise((resolve) => {
        if (!listeners.size) return resolve(false);
        waiting.push(resolve);
        tell();
    });

export const answerAiConsent = (allowed: boolean): void => {
    const answered = waiting;
    waiting = [];
    tell();
    answered.forEach((resolve) => resolve(allowed));
};

/** `fetch` for a request that goes to an AI: a refusal for the missing yes asks, then sends again. */
export const fetchAskingFirst = async (url: string, init: RequestInit): Promise<Response> => {
    const response = await fetch(url, init);
    if (response.status !== 403) return response;
    let data: unknown = null;
    try {
        data = await response.clone().json();
    } catch {
        // Not JSON, or nothing to copy: not this refusal.
    }
    if (!isAiConsentRefusal(response.status, data) || !(await askForAiConsent())) return response;
    return fetch(url, init);
};
