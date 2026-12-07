import { useCallback, useEffect, useRef, useState } from "react";

import {
    CHALLENGE_FRESH_MS,
    isFreshChallenge,
    passkeyAutofillSupported,
    passkeysSupported,
    startPasskeyRequest,
    type PasskeyChallenge,
    type PasskeyCredential,
} from "../../../services/passkeyCeremony";
import type { SignInResponse } from "../../../types/admin";
import {
    passkeySignInChallenge,
    passkeySignInRefusal,
    signInWithPasskey,
    type PasskeySignInRefusal,
} from "../../security/services/passkeySignIn";

type Options = {
    /** The password form is on screen and nothing else is signing in. */
    active: boolean;
    /** Takes the form's one-sign-in-at-a-time lock; false when it is already taken. */
    claim: () => boolean;
    release: () => void;
    /** Resolves true when the app is leaving this screen. */
    onSignedIn: (res: SignInResponse) => Promise<boolean>;
    /** `null` clears the last message. */
    onError: (code: PasskeySignInRefusal | null) => void;
};

/**
 * Passkey sign-in on the password form (MIP-2983): the button, and the quiet request that puts
 * passkeys in the email field's autofill list. Nothing is offered until the server answers with
 * a challenge, so a server with passkeys off (404) or a browser without WebAuthn shows no change.
 */
export const usePasskeySignIn = ({ active, claim, release, onSignedIn, onError }: Options) => {
    const [offered, setOffered] = useState(false);
    const [busy, setBusy] = useState(false);
    // Bumped to ask again with a new challenge.
    const [round, setRound] = useState(0);
    const challenge = useRef<PasskeyChallenge | null>(null);
    const sheet = useRef<(() => void) | null>(null);
    const gone = useRef(false);
    const latest = useRef({ claim, release, onSignedIn, onError });
    latest.current = { claim, release, onSignedIn, onError };

    const stopBusy = useCallback(() => {
        latest.current.release();
        setBusy(false);
    }, []);

    // The browser signed a challenge: trade it for a session. The lock is already held.
    const verify = useCallback(
        async (used: PasskeyChallenge, credential: PasskeyCredential) => {
            challenge.current = null; // single use, whatever the answer
            let leaving = false;
            try {
                const res = await signInWithPasskey(used.challengeId, credential);
                if (res.ok) leaving = await latest.current.onSignedIn(res.data);
                else latest.current.onError(res.code);
            } finally {
                if (!leaving) stopBusy();
            }
        },
        [stopBusy]
    );

    useEffect(() => {
        if (!active || busy || !passkeysSupported()) return;
        let stopped = false;
        let cancel: (() => void) | undefined;
        let timer: number | undefined;
        const renew = () => {
            if (!isFreshChallenge(challenge.current)) setRound((n) => n + 1);
        };
        void (async () => {
            if (!isFreshChallenge(challenge.current)) {
                const res = await passkeySignInChallenge();
                if (stopped) return;
                if (res.status !== "ok") {
                    if (res.status === "off") setOffered(false);
                    return;
                }
                challenge.current = res.challenge;
            }
            const current = challenge.current;
            if (!current) return;
            setOffered(true);
            // The autofill request can wait for hours; its challenge cannot.
            timer = window.setTimeout(
                () => setRound((n) => n + 1),
                Math.max(0, current.fetchedAt + CHALLENGE_FRESH_MS - Date.now())
            );
            document.addEventListener("visibilitychange", renew);
            if (!(await passkeyAutofillSupported()) || stopped) return;
            const request = startPasskeyRequest(current.options, { autofill: true });
            cancel = request.cancel;
            const device = await request.result;
            // A browser's own refusal here is silent: the person has not asked for anything.
            if (stopped || device.status !== "ok" || !latest.current.claim()) return;
            setBusy(true);
            latest.current.onError(null);
            await verify(current, device.credential);
        })();
        return () => {
            stopped = true;
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", renew);
            cancel?.();
        };
    }, [active, busy, round, verify]);

    // Leaving the page closes the browser's sheet, and opens none afterwards.
    useEffect(() => {
        gone.current = false;
        return () => {
            gone.current = true;
            sheet.current?.();
        };
    }, []);

    const signIn = useCallback(async () => {
        if (!latest.current.claim()) return;
        setBusy(true);
        latest.current.onError(null);
        let current = challenge.current;
        // No await when the page already holds a challenge: some browsers only open their
        // sheet straight from the click.
        if (!isFreshChallenge(current)) {
            const res = await passkeySignInChallenge();
            if (gone.current) return;
            if (res.status !== "ok") {
                if (res.status === "off") setOffered(false);
                else latest.current.onError(passkeySignInRefusal(res.error).code);
                stopBusy();
                return;
            }
            current = challenge.current = res.challenge;
        }
        const request = startPasskeyRequest(current.options);
        sheet.current = request.cancel;
        const device = await request.result;
        sheet.current = null;
        if (device.status !== "ok") {
            if (device.status === "error") latest.current.onError("not_accepted");
            stopBusy();
            return;
        }
        await verify(current, device.credential);
    }, [stopBusy, verify]);

    return { offered, busy, signIn };
};
