// The "use a passkey" half of WebAuthn (MIP-2983): what the sign-in page, the code step and
// "Confirm it's you" share. The server issues a one-time challenge, the browser signs it with a
// passkey (its own sheet: Face ID, Touch ID, a phone by QR code, a security key), and the server
// verifies. Creating a passkey is Settings' side, in `features/security/services/passkeys.ts`.

import type {
    AuthenticationResponseJSON,
    PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import type { AxiosInstance } from "axios";

import { inMacApp } from "../features/desktop/macApp";
import { inWebPart } from "../features/webPart/webPart";

// The library is not part of the first download. It is fetched with the first challenge, so it
// is already here by the time a click has to open the browser's sheet.
type Library = typeof import("@simplewebauthn/browser");
let library: Library | null = null;
const loadLibrary = async (): Promise<Library> =>
    (library ??= await import("@simplewebauthn/browser"));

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
        const [res] = await Promise.all([
            api.post<{
                challenge_id?: string;
                publicKey?: PublicKeyCredentialRequestOptionsJSON;
            }>(path, body, { suppressErrorToast: true }),
            loadLibrary(),
        ]);
        const { challenge_id: challengeId, publicKey: options } = res.data ?? {};
        if (!challengeId || !options) return { status: "error", error: null };
        return { status: "ok", challenge: { challengeId, options, fetchedAt: Date.now() } };
    } catch (error) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        return status === 404 ? { status: "off" } : { status: "error", error };
    }
};

/** The library's `browserSupportsWebAuthn`, which screens need before it has loaded. */
export const passkeysSupported = (): boolean =>
    // A view inside the phone app may not use the passkeys of the site (MIP-3500), and the Mac
    // app has the browser's functions but no passkey sheet: a request there never ends.
    typeof globalThis.PublicKeyCredential === "function" && !inWebPart() && !inMacApp();

/** `PublicKeyCredential.isConditionalMediationAvailable()`: passkeys in the autofill list. */
export const passkeyAutofillSupported = async (): Promise<boolean> => {
    try {
        return await (await loadLibrary()).browserSupportsWebAuthnAutofill();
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
    const open = ({ startAuthentication }: Library) =>
        startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill });
    // No await when the library is here, which it is for options from `requestPasskeyChallenge`:
    // some browsers only open their sheet straight from the click.
    const ask = () => (library ? open(library) : loadLibrary().then(open));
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
            if (mine === started) library?.WebAuthnAbortService.cancelCeremony();
        },
    };
};
