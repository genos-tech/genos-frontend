// The desktop app's one-time hint that a browser may show the same notification (MIP-3502).
// Kept per person on this computer: "due" after the app raised a notification itself,
// "done" once the person closed the hint.

export const BROWSER_NOTIFY_HINT_KEY = "genos.desktopBrowserNotifyHint.v1";

type HintState = "due" | "done";

const read = (): Record<string, HintState> => {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(BROWSER_NOTIFY_HINT_KEY) ?? "{}");
        return parsed && typeof parsed === "object" ? (parsed as Record<string, HintState>) : {};
    } catch {
        return {};
    }
};

const write = (userId: string, state: HintState): void => {
    try {
        localStorage.setItem(
            BROWSER_NOTIFY_HINT_KEY,
            JSON.stringify({ ...read(), [userId]: state })
        );
    } catch {
        // Storage can be unavailable; the hint is then not shown, or returns on the next start.
    }
};

export const markBrowserNotifyHintDue = (userId: string): void => {
    if (!read()[userId]) write(userId, "due");
};

export const isBrowserNotifyHintDue = (userId: string): boolean => read()[userId] === "due";

export const dismissBrowserNotifyHint = (userId: string): void => write(userId, "done");
