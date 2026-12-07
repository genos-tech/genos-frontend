// A recent password check, asked for before a lasting foothold is made (MIP-2240).
//
// Creating an API key, a webhook or an AI-app connection needs the password typed in the last
// few minutes: a stolen session alone must not be able to make something that outlives the
// owner's password reset. `POST /user/confirm-password/` checks the password and answers a
// short-lived token; the creating call carries it as `recent_auth_token`.
//
// The token is kept in memory only (a module variable, never storage): a reload asks again,
// and nothing here survives for a script that reads localStorage.

import { authApi } from "./api";
import {
    requestPasskeyChallenge,
    type PasskeyChallengeResult,
    type PasskeyCredential,
} from "./passkeyCeremony";

/** The server's code on the 403 that means "ask for the password". */
export const RECENT_AUTH_REQUIRED = "recent_auth_required";

/**
 * What a refusal asks for: `true` the password (or a passkey), `"passkey"` an account with no
 * password that has a passkey, `"signin"` one with neither, which has to sign in again. The last
 * two only come from a server with passkeys on (MIP-2983).
 */
export type RecentAuthAsk = true | "passkey" | "signin";

const ASK_BY_CODE: Record<string, RecentAuthAsk> = {
    [RECENT_AUTH_REQUIRED]: true,
    recent_passkey_required: "passkey",
    recent_signin_required: "signin",
};

export const recentAuthAsk = (status: number | undefined, code: unknown): RecentAuthAsk | null =>
    status === 403 && typeof code === "string" ? (ASK_BY_CODE[code] ?? null) : null;

export type ConfirmPasswordResult =
    | { status: "ok"; token: string }
    // An account with no password (signed in through Google or GitHub): nothing to ask.
    | { status: "not_required" }
    | { status: "wrong" }
    | { status: "throttled" }
    | { status: "error" };

let remembered: { token: string; until: number } | null = null;

/** Seconds shaved off the server's window so a token is never sent in its last moments. */
const MARGIN_MS = 20_000;

/** The token still inside its window, or null. */
export const getRecentAuthToken = (now: number = Date.now()): string | null => {
    if (remembered && remembered.until > now) return remembered.token;
    remembered = null;
    return null;
};

export const forgetRecentAuth = (): void => {
    remembered = null;
};

/** What `error` asks for when it is a "confirm it's you" refusal, else null. */
export const recentRefusal = (error: unknown): RecentAuthAsk | null => {
    const response = (error as { response?: { status?: number; data?: { code?: unknown } } })
        ?.response;
    return recentAuthAsk(response?.status, response?.data?.code);
};

/** True when `error` is the server's "confirm it's you" refusal. */
export const isRecentAuthRefusal = (error: unknown): boolean => recentRefusal(error) !== null;

interface ConfirmWire {
    required?: boolean;
    recent_auth_token?: string;
    expires_in?: number;
}

const remember = (data: ConfirmWire): string | null => {
    const token = data.recent_auth_token;
    if (!token) return null;
    const seconds = Number(data.expires_in);
    remembered = {
        token,
        until: Date.now() + (Number.isFinite(seconds) ? seconds * 1000 : 0) - MARGIN_MS,
    };
    return token;
};

/** A challenge for "Use a passkey". `error` covers an account with no passkey (400). */
export const passkeyReauthChallenge = async (
    accessToken: string | null
): Promise<PasskeyChallengeResult> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error", error: null };
    return requestPasskeyChallenge(api, "/user/passkeys/reauth/options/");
};

/** The passkey form of `confirmPassword`: the same short-lived token. */
export const confirmPasskey = async (
    accessToken: string | null,
    challengeId: string,
    credential: PasskeyCredential
): Promise<{ status: "ok"; token: string } | { status: "wrong" | "throttled" | "error" }> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        const res = await api.post<ConfirmWire>(
            "/user/confirm-passkey/",
            { challenge_id: challengeId, credential },
            { suppressErrorToast: true }
        );
        const token = remember(res.data);
        return token ? { status: "ok", token } : { status: "error" };
    } catch (error: unknown) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 401) return { status: "wrong" };
        if (status === 429) return { status: "throttled" };
        return { status: "error" };
    }
};

export const confirmPassword = async (
    accessToken: string | null,
    password: string
): Promise<ConfirmPasswordResult> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        const res = await api.post<ConfirmWire>(
            "/user/confirm-password/",
            { password },
            { suppressErrorToast: true }
        );
        if (res.data.required === false) return { status: "not_required" };
        const token = remember(res.data);
        return token ? { status: "ok", token } : { status: "error" };
    } catch (error: unknown) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 403) return { status: "wrong" };
        if (status === 429) return { status: "throttled" };
        return { status: "error" };
    }
};
