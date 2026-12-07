// The "use a passkey" half of WebAuthn (MIP-2983): what the sign-in page, the code step and
// "Confirm it's you" share. The server issues a one-time challenge, the browser signs it with a
// passkey (its own sheet: Face ID, Touch ID, a phone by QR code, a security key), and the server
// verifies. Creating a passkey is Settings' side, in `features/security/services/passkeys.ts`.

import {
    browserSupportsWebAuthn,
    browserSupportsWebAuthnAutofill,
    startAuthentication,
    WebAuthnAbortService,
    type AuthenticationResponseJSON,
    type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import type { AxiosInstance } from "axios";

export type PasskeyCredential = AuthenticationResponseJSON;

export interface PasskeyChallenge {
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
    fetchedAt: number;
}

export type PasskeyChallengeResult =
    | { status: "ok"; challenge: PasskeyChallenge }
    // The server has passkeys switched off: every passkey route answers 404.
    | { status: "off" }
    | { status: "error"; error: unknown };

/** The server keeps a challenge for five minutes; one older than this is not used. */
export const CHALLENGE_FRESH_MS = 4 * 60_000;

export const isFreshChallenge = (
    challenge: PasskeyChallenge | null,
    now: number = Date.now()
): challenge is PasskeyChallenge => !!challenge && now - challenge.fetchedAt < CHALLENGE_FRESH_MS;

export const requestPasskeyChallenge = async (
    api: AxiosInstance,
    path: string,
    body: Record<string, unknown> = {}
): Promise<PasskeyChallengeResult> => {
    try {
        const res = await api.post<{
            challenge_id?: string;
            publicKey?: PublicKeyCredentialRequestOptionsJSON;
        }>(path, body, { suppressErrorToast: true });
        const { challenge_id: challengeId, publicKey: options } = res.data ?? {};
        if (!challengeId || !options) return { status: "error", error: null };
        return { status: "ok", challenge: { challengeId, options, fetchedAt: Date.now() } };
    } catch (error) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        return status === 404 ? { status: "off" } : { status: "error", error };
    }
};

export const passkeysSupported = (): boolean => browserSupportsWebAuthn();

/** `PublicKeyCredential.isConditionalMediationAvailable()`: passkeys in the autofill list. */
export const passkeyAutofillSupported = async (): Promise<boolean> => {
    try {
        return await browserSupportsWebAuthnAutofill();
    } catch {
        return false;
    }
};

export type PasskeyDeviceResult =
    | { status: "ok"; credential: PasskeyCredential }
    // The person closed the browser's sheet, it timed out, or we ended it: nothing to say.
    | { status: "cancelled" }
    | { status: "error" };

let started = 0;

/**
 * Asks the browser for a passkey. `autofill` waits quietly in the email field's autofill list;
 * otherwise the browser's sheet opens at once. Only one request can be open in a page, so a new
 * one ends the one before it, and `cancel` does nothing once a newer one has started.
 */
export const startPasskeyRequest = (
    options: PublicKeyCredentialRequestOptionsJSON,
    { autofill = false }: { autofill?: boolean } = {}
): { result: Promise<PasskeyDeviceResult>; cancel: () => void } => {
    const mine = ++started;
    let ended = false;
    const ask = () => startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill });
    const result = ask()
        .catch((error: unknown) => {
            // The library starts an autofill request a moment late, which can end a sheet opened
            // in between. Nobody asked for that: open it again.
            const aborted = (error as { name?: string })?.name === "AbortError";
            if (aborted && !autofill && !ended && mine === started) return ask();
            throw error;
        })
        .then(
            (credential): PasskeyDeviceResult => ({ status: "ok", credential }),
            (error: unknown): PasskeyDeviceResult => {
                const name = (error as { name?: string })?.name;
                return name === "NotAllowedError" || name === "AbortError"
                    ? { status: "cancelled" }
                    : { status: "error" };
            }
        );
    return {
        result,
        cancel: () => {
            ended = true;
            if (mine === started) WebAuthnAbortService.cancelCeremony();
        },
    };
};
