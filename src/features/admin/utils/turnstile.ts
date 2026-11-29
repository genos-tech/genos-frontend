// Cloudflare Turnstile (MIP-2294): the human check on sign-up, sign-in and the password-reset
// request. OFF unless the build has `VITE_TURNSTILE_SITE_KEY`: no script, no widget, no field.
// The API checks the token (`TURNSTILE_ENFORCE`). The widget's mode ("managed") is chosen on
// the site key in the Cloudflare dashboard, not here.

export const TURNSTILE_SCRIPT_URL =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export const turnstileSiteKey = (): string =>
    (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();

export interface TurnstileApi {
    render: (container: HTMLElement, options: Record<string, unknown>) => string | undefined;
    reset: (widgetId: string) => void;
    remove: (widgetId: string) => void;
}

declare global {
    interface Window {
        turnstile?: TurnstileApi;
    }
}

let loading: Promise<TurnstileApi> | null = null;

/** The script, once per page. A failed load is forgotten, so the next form tries again. */
export const loadTurnstile = (): Promise<TurnstileApi> => {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    loading ??= new Promise<TurnstileApi>((resolve, reject) => {
        const script = document.createElement("script");
        const fail = () => {
            loading = null;
            script.remove();
            reject(new Error("turnstile did not load"));
        };
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
        script.onerror = fail;
        document.head.appendChild(script);
    });
    return loading;
};

/** The API's answer when the check did not pass. */
export const isHumanCheckRefusal = (response: { status: number; data?: unknown }): boolean =>
    response.status === 400 &&
    (response.data as { code?: string } | undefined)?.code === "human_check_failed";
