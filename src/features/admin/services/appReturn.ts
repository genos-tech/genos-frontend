/**
 * The browser half of a sign-in that a Genos app started (MIP-3495): what the page `/oauth/app`
 * has to ask, and the person's answer. An httpOnly cookie names the request, so nothing here (or in
 * the page's address) is a secret, and the page needs no session.
 */
const base_url = import.meta.env.VITE_API_BASE_URL;

export interface AppReturnRequest {
    id: string;
    kind: "login" | "connect";
    app: string;
    provider: string;
    account: { name: string; email: string };
}

export type PendingResult =
    | { kind: "ok"; request: AppReturnRequest }
    /** Nothing waits in this browser: answered, too old, or never started here. */
    | { kind: "over" }
    | { kind: "error" };

export type DecisionResult = { kind: "ok"; url: string } | { kind: "over" } | { kind: "error" };

/**
 * The addresses of the apps, the same list as `services/app_signin.py` in genos-api. The API is
 * trusted to answer one of them; this keeps a wrong answer from sending the browser anywhere else.
 */
const APP_ADDRESS = /^dev\.genosai\.(desktop|app):\/oauth\?/;
/**
 * The return over https of the Mac app (MIP-4061) and the phone app (MIP-4112). Apple's sign-in
 * window takes it before it loads and hands it to our app; `/oauth/app/return` is only shown when a
 * browser loads it after all.
 */
export const APP_RETURN_PATH = "/oauth/app/return";
const HTTPS_RETURN = `https://genosai.dev${APP_RETURN_PATH}?`;
export const isAppAddress = (url: unknown): url is string =>
    typeof url === "string" && (APP_ADDRESS.test(url) || url.startsWith(HTTPS_RETURN));

const call = async (path: string, init?: RequestInit): Promise<Response | null> => {
    try {
        return await fetch(`${base_url}/oauth/app/${path}/`, { credentials: "include", ...init });
    } catch {
        return null;
    }
};

export const getAppReturnRequest = async (): Promise<PendingResult> => {
    const res = await call("pending");
    if (res?.status === 404) return { kind: "over" };
    if (!res?.ok) return { kind: "error" };
    return { kind: "ok", request: (await res.json()) as AppReturnRequest };
};

export const decideAppReturn = async (id: string, allow: boolean): Promise<DecisionResult> => {
    const res = await call("decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, allow }),
    });
    if (res?.status === 404) return { kind: "over" };
    if (!res?.ok) return { kind: "error" };
    const { url } = (await res.json()) as { url?: unknown };
    return isAppAddress(url) ? { kind: "ok", url } : { kind: "error" };
};
