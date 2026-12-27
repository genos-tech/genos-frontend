// Passkeys in Settings > Security (MIP-2982): thin wrappers over `/user/passkeys/*`. The rules
// (the limit, the recent confirmation, the one-time challenge) live server-side, see genos-api
// `origin/views/common/passkey_views.py`.
//
// Like `mfa.ts`, every call answers a typed result instead of throwing: the section renders its
// own wording from `code`, so none of them wants the global error toast. While the server has
// passkeys switched off every route answers 404, which `listPasskeys` reports as "off".

import {
    startRegistration,
    type PublicKeyCredentialCreationOptionsJSON,
    type RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import axios from "axios";

import { authApi } from "../../../services/api";
import { refusedWithoutSheet } from "../../../services/passkeyCeremony";
import { RECENT_AUTH_REQUIRED } from "../../../services/recentAuth";

export interface Passkey {
    id: string;
    label: string;
    createdAt: string;
    lastUsedAt: string | null;
    /** Backed up by a password manager, so it is on the person's other devices too. */
    synced: boolean;
    /** Paused by the server; it cannot sign in. */
    suspended: boolean;
    /** Why. `RESET_REVIEW` can be confirmed by its owner; any other can only be removed. */
    suspendedReason?: string | null;
}

/** Added shortly before a password reset: the owner confirms it with the new password. */
export const RESET_REVIEW = "reset_review";

export type PasskeyRefusal =
    /** Ask for the password ("Confirm it's you") and try again. */
    | "recent_auth"
    /** An account with no password: confirm with one of its passkeys and try again. */
    | "recent_passkey"
    /** An account with no password and no passkey: the sign-in is not recent enough. */
    | "recent_signin"
    | "limit"
    | "invalid_label"
    | "expired"
    | "gone"
    | "throttled"
    | "network"
    | "unknown";

export type PasskeyResult<T> = { ok: true; data: T } | { ok: false; code: PasskeyRefusal };

const BY_CODE: Record<string, PasskeyRefusal> = {
    [RECENT_AUTH_REQUIRED]: "recent_auth",
    recent_signin_required: "recent_signin",
    recent_passkey_required: "recent_passkey",
    passkey_limit_reached: "limit",
    invalid_label: "invalid_label",
    passkey_challenge_invalid: "expired",
};

const refusal = (error: unknown): { ok: false; code: PasskeyRefusal } => {
    if (!axios.isAxiosError(error) || !error.response) return { ok: false, code: "network" };
    const body = error.response.data as { code?: unknown } | undefined;
    const code = typeof body?.code === "string" ? BY_CODE[body.code] : undefined;
    if (code) return { ok: false, code };
    if (error.response.status === 404) return { ok: false, code: "gone" };
    if (error.response.status === 429) return { ok: false, code: "throttled" };
    return { ok: false, code: "unknown" };
};

const NO_TOAST = { suppressErrorToast: true } as const;

interface PasskeyWire {
    id: string;
    label: string;
    created_at: string;
    last_used_at: string | null;
    synced: boolean;
    suspended: boolean;
    suspended_reason?: string | null;
}

const fromWire = (row: PasskeyWire): Passkey => ({
    id: row.id,
    label: row.label,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at ?? null,
    synced: !!row.synced,
    suspended: !!row.suspended,
    suspendedReason: row.suspended_reason ?? null,
});

/** `off`: this server has no passkeys (switched off), so there is nothing to show. */
export type PasskeyList =
    | { status: "ok"; passkeys: Passkey[] }
    | { status: "off" }
    | { status: "error" };

export const listPasskeys = async (accessToken: string | null): Promise<PasskeyList> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        const res = await api.get<PasskeyWire[]>("/user/passkeys/", NO_TOAST);
        if (!Array.isArray(res.data)) return { status: "error" };
        return { status: "ok", passkeys: res.data.map(fromWire) };
    } catch (error) {
        return refusal(error).code === "gone" ? { status: "off" } : { status: "error" };
    }
};

export interface PasskeyChallenge {
    challengeId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
}

export const startPasskeyRegistration = async (
    accessToken: string | null,
    recentAuthToken: string | undefined
): Promise<PasskeyResult<PasskeyChallenge>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, code: "unknown" };
    try {
        const res = await api.post<{
            challenge_id: string;
            publicKey: PublicKeyCredentialCreationOptionsJSON;
        }>("/user/passkeys/register/options/", { recent_auth_token: recentAuthToken }, NO_TOAST);
        return {
            ok: true,
            data: { challengeId: res.data.challenge_id, options: res.data.publicKey },
        };
    } catch (error) {
        return refusal(error);
    }
};

export type CeremonyResult =
    | { status: "ok"; credential: RegistrationResponseJSON }
    // The person closed the browser's sheet (or let it time out): nothing to say.
    | { status: "cancelled" }
    | { status: "already_registered" }
    | { status: "error" };

/** The browser's own sheet (Face ID, Touch ID, a phone by QR code, a security key). */
export const createPasskeyOnDevice = async (
    options: PublicKeyCredentialCreationOptionsJSON
): Promise<CeremonyResult> => {
    const askedAt = Date.now();
    try {
        return { status: "ok", credential: await startRegistration({ optionsJSON: options }) };
    } catch (error) {
        const name = (error as { name?: string })?.name;
        if (name === "NotAllowedError" && refusedWithoutSheet(askedAt)) return { status: "error" };
        if (name === "NotAllowedError" || name === "AbortError") return { status: "cancelled" };
        if (name === "InvalidStateError") return { status: "already_registered" };
        return { status: "error" };
    }
};

export const finishPasskeyRegistration = async (
    accessToken: string | null,
    challengeId: string,
    credential: RegistrationResponseJSON
): Promise<PasskeyResult<Passkey>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, code: "unknown" };
    try {
        const res = await api.post<PasskeyWire>(
            "/user/passkeys/register/verify/",
            { challenge_id: challengeId, credential },
            NO_TOAST
        );
        return { ok: true, data: fromWire(res.data) };
    } catch (error) {
        return refusal(error);
    }
};

export const renamePasskey = async (
    accessToken: string | null,
    id: string,
    label: string
): Promise<PasskeyResult<Passkey>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, code: "unknown" };
    try {
        const res = await api.patch<PasskeyWire>(`/user/passkeys/${id}/`, { label }, NO_TOAST);
        return { ok: true, data: fromWire(res.data) };
    } catch (error) {
        return refusal(error);
    }
};

/** What `PublicKeyCredential.signalAllAcceptedCredentials` takes (all ids base64url). */
interface AcceptedCredentials {
    rpId: string;
    userId: string;
    allAcceptedCredentialIds: string[];
}

/**
 * Tells the password manager which passkeys the account still has, so it stops offering a removed
 * one. Best effort: not every browser has the call, and no failure matters to the removal.
 */
const signalAcceptedPasskeys = async (accepted: AcceptedCredentials | undefined) => {
    // A missing list must never become an empty one: that would drop every passkey.
    if (!Array.isArray(accepted?.allAcceptedCredentialIds)) return;
    try {
        const credentials = window.PublicKeyCredential as unknown as
            | { signalAllAcceptedCredentials?: (a: AcceptedCredentials) => Promise<void> }
            | undefined;
        await credentials?.signalAllAcceptedCredentials?.(accepted);
    } catch {
        // Refused or unsupported: the removed passkey is still refused at sign-in.
    }
};

export const removePasskey = async (
    accessToken: string | null,
    id: string,
    recentAuthToken: string | undefined
): Promise<PasskeyResult<true>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, code: "unknown" };
    try {
        const res = await api.delete<{ accepted?: AcceptedCredentials } | undefined>(
            `/user/passkeys/${id}/`,
            { ...NO_TOAST, data: { recent_auth_token: recentAuthToken } }
        );
        // Not awaited: the screen does not wait for the password manager.
        void signalAcceptedPasskeys(res?.data?.accepted);
        return { ok: true, data: true };
    } catch (error) {
        return refusal(error);
    }
};

/** Turns a passkey paused by a password reset back on. Takes the typed password only. */
export const confirmPausedPasskey = async (
    accessToken: string | null,
    id: string,
    recentAuthToken: string | undefined
): Promise<PasskeyResult<Passkey>> => {
    const api = authApi(accessToken);
    if (!api) return { ok: false, code: "unknown" };
    try {
        const res = await api.post<PasskeyWire>(
            `/user/passkeys/${id}/confirm/`,
            { recent_auth_token: recentAuthToken },
            NO_TOAST
        );
        return { ok: true, data: fromWire(res.data) };
    } catch (error) {
        return refusal(error);
    }
};
