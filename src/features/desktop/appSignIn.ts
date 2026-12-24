/**
 * The page's part of a sign-in (or "Connect Google" / "Connect GitHub") that the Genos desktop
 * app runs through the normal browser (MIP-3502). The app keeps the secret until the browser is
 * back, then hands code and secret to this page: the server takes the swap from a Genos page only,
 * and the session it opens is this page's cookie.
 */
import { refreshSession } from "../../services/refreshSession";

export interface SignInQuestion {
    step: string;
    kind?: string;
    code?: string;
    codeVerifier?: string;
    clientId?: string;
    redirectUri?: string;
}

export interface SignInAnswer {
    ok: boolean;
    reason?: string;
    account?: { name: string; email: string };
}

const base = () => import.meta.env.VITE_API_BASE_URL;

const post = (path: string, body: object, access?: string): Promise<Response> =>
    fetch(`${base()}/oauth/app/${path}/`, {
        method: "POST",
        // The exchange sets the session cookie.
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(access ? { Authorization: `Bearer ${access}` } : {}),
        },
        body: JSON.stringify(body),
    });

const failed: SignInAnswer = { ok: false, reason: "failed" };

/** The server's own word for a refusal. */
const refusal = async (res: Response): Promise<SignInAnswer> => {
    try {
        const { error } = (await res.json()) as { error?: unknown };
        return typeof error === "string" ? { ok: false, reason: error } : failed;
    } catch {
        return failed;
    }
};

/** An empty exchange: refused as incomplete when app sign-ins are on, not found when off. */
const check = async (): Promise<SignInAnswer> => {
    const res = await post("exchange", {});
    if (res.status === 400) return { ok: true };
    return res.status === 404 ? { ok: false, reason: "off" } : failed;
};

const signInTo = async (body: object): Promise<SignInAnswer> => {
    const res = await post("exchange", body);
    if (!res.ok) return refusal(res);
    // Signed in now. The app shows which account; not knowing it undoes nothing.
    try {
        const { access } = (await res.json()) as { access: string };
        const me = await fetch(`${base()}/user/me/`, {
            headers: { Authorization: `Bearer ${access}` },
            signal: AbortSignal.timeout(5000),
        });
        if (!me.ok) return { ok: true };
        const { username, email } = (await me.json()) as { username?: string; email?: string };
        return { ok: true, account: { name: username ?? "", email: email ?? "" } };
    } catch {
        return { ok: true };
    }
};

const connect = async (accessToken: string | null, body: object): Promise<SignInAnswer> => {
    const renewed = async (): Promise<string | null> => {
        const result = await refreshSession();
        return result.kind === "ok" ? result.access : null;
    };
    const access = accessToken ?? (await renewed());
    if (!access) return { ok: false, reason: "not_authenticated" };
    let res = await post("connect/finish", body, access);
    // Refused before the code was looked at, so it is still good.
    if (res.status === 401) {
        const next = await renewed();
        if (!next) return { ok: false, reason: "not_authenticated" };
        res = await post("connect/finish", body, next);
    }
    return res.ok ? { ok: true } : refusal(res);
};

export const answerSignIn = async (
    accessToken: string | null,
    question: SignInQuestion
): Promise<SignInAnswer> => {
    try {
        if (question.step === "check") {
            // A sign-in starts from the sign-in page; it never replaces a session by itself.
            return accessToken ? { ok: false, reason: "signed_in" } : await check();
        }
        if (question.step !== "finish") return failed;
        const body = {
            client_id: question.clientId,
            redirect_uri: question.redirectUri,
            code: question.code,
            code_verifier: question.codeVerifier,
        };
        if (question.kind === "login") return await signInTo(body);
        if (question.kind === "connect") return await connect(accessToken, body);
        return failed;
    } catch {
        return failed;
    }
};
