// Signing in with a passkey, and a passkey as the second step (MIP-2983). Thin wrappers over
// `/user/signin/passkey/*` and `/user/signin/mfa/passkey/*`; see genos-api
// `origin/views/common/passkey_signin_views.py`. Like `mfa.ts`, every call answers a typed
// result: the screens write their own wording from `code`.

import axios from "axios";

import { nonAuthApi } from "../../../services/api";
import {
    requestPasskeyChallenge,
    type PasskeyCredential,
} from "../../../services/passkeyCeremony";
import type { SignInResponse } from "../../../types/admin";

export type PasskeySignInRefusal =
    /** The server's one answer for every failed passkey. */
    | "not_accepted"
    /** The password step expired: start over. */
    | "token_invalid"
    | "locked"
    | "throttled"
    | "network"
    | "unknown";

export type PasskeySignInResult =
    | { ok: true; data: SignInResponse }
    | { ok: false; code: PasskeySignInRefusal; retryAfterSeconds?: number };

const BY_CODE: Record<string, PasskeySignInRefusal> = {
    passkey_not_accepted: "not_accepted",
    mfa_token_invalid: "token_invalid",
    mfa_locked: "locked",
};

export const passkeySignInRefusal = (
    error: unknown
): { ok: false; code: PasskeySignInRefusal; retryAfterSeconds?: number } => {
    if (!axios.isAxiosError(error) || !error.response) return { ok: false, code: "network" };
    const body = error.response.data as { code?: unknown; retry_after?: unknown } | undefined;
    const code = typeof body?.code === "string" ? BY_CODE[body.code] : undefined;
    if (code) {
        const retry = typeof body?.retry_after === "number" ? body.retry_after : undefined;
        return { ok: false, code, retryAfterSeconds: retry };
    }
    // The per-address rate limit answers a bare 429 with no `code`.
    if (error.response.status === 429) return { ok: false, code: "throttled" };
    return { ok: false, code: "unknown" };
};

/** No email is sent and no account is looked up: the passkey itself names the account. */
export const passkeySignInChallenge = () =>
    requestPasskeyChallenge(nonAuthApi(), "/user/signin/passkey/options/");

export const passkeySecondStepChallenge = (mfaToken: string) =>
    requestPasskeyChallenge(nonAuthApi(), "/user/signin/mfa/passkey/options/", {
        mfa_token: mfaToken,
    });

const verify = async (
    path: string,
    body: Record<string, unknown>
): Promise<PasskeySignInResult> => {
    try {
        const res = await nonAuthApi().post<SignInResponse>(path, body, {
            suppressErrorToast: true,
        });
        return { ok: true, data: res.data };
    } catch (error) {
        return passkeySignInRefusal(error);
    }
};

export const signInWithPasskey = (challengeId: string, credential: PasskeyCredential) =>
    verify("/user/signin/passkey/verify/", { challenge_id: challengeId, credential });

export const secondStepWithPasskey = (
    mfaToken: string,
    challengeId: string,
    credential: PasskeyCredential
) =>
    verify("/user/signin/mfa/passkey/", {
        mfa_token: mfaToken,
        challenge_id: challengeId,
        credential,
    });
