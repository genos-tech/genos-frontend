import { ReactElement, useCallback, useEffect, useRef, useState } from "react";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import { Button, Divider, FormControl, FormLabel, Input } from "@mui/joy";

import { useAuth } from "../../../context/authState";
import { useTranslation } from "../../../i18n";
import {
    CHALLENGE_FRESH_MS,
    isFreshChallenge,
    passkeysSupported,
    startPasskeyRequest,
    type PasskeyChallenge,
} from "../../../services/passkeyCeremony";
import {
    confirmPasskey,
    confirmPassword,
    getRecentAuthToken,
    passkeyReauthChallenge,
    type RecentAuthAsk,
} from "../../../services/recentAuth";
import { ConfirmDialog } from "./ConfirmDialog";
import { ModalFrame } from "./ModalFrame";

/**
 * "Enter your password again" before an API key, a webhook or an AI-app connection is made
 * (MIP-2240). The one `ConfirmDialog` with a password field in it, so it looks, focuses and
 * dismisses like every other confirmation.
 *
 * `run(token)` is the creating call. It first runs with the token still inside its window (or
 * none); when the server refuses with "enter your password" (`isRefused`), the dialog asks, and
 * the call runs once more with the new token. Cancelling returns the refused result, so the
 * caller does what it does for any refusal (nothing, for these three).
 *
 * With passkeys on (MIP-2983) the dialog also takes a passkey, unless `passwordOnly` (MIP-3018). `isRefused` may then answer
 * `"passkey"` (an account with no password: only the passkey) or `"signin"` (neither: the
 * person is told to sign in again).
 *
 *     const { guard, dialog } = useRecentAuthPrompt();
 *     const res = await guard((token) => createApiKey(accessToken, { ...input, recentAuthToken: token }),
 *                             (r) => r.status === "recent_auth");
 *     ...
 *     return <>{page}{dialog}</>;
 */
export const useRecentAuthPrompt = (
    options: { description?: string; passwordOnly?: boolean } = {}
) => {
    const { passwordOnly = false } = options;
    const { accessToken } = useAuth();
    const { t } = useTranslation();
    const m = t.common.recentAuth;
    // Which dialog is up, if any.
    const [kind, setKind] = useState<"password" | "passkey" | "signin" | null>(null);
    const open = kind === "password";
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const settle = useRef<((token: string | null) => void) | null>(null);
    const [passkeyOffered, setPasskeyOffered] = useState(false);
    const challenge = useRef<PasskeyChallenge | null>(null);
    const sheet = useRef<(() => void) | null>(null);
    // Which opening of the dialog an answer belongs to.
    const asked = useRef(0);

    // Leaving the page closes the browser's sheet, and opens none afterwards.
    useEffect(
        () => () => {
            asked.current += 1;
            sheet.current?.();
        },
        []
    );

    // A dialog left open keeps its challenge fresh, so the sheet opens straight from the click.
    useEffect(() => {
        if (!passkeyOffered) return;
        const opening = asked.current;
        const timer = window.setInterval(() => {
            void passkeyReauthChallenge(accessToken).then((res) => {
                if (opening === asked.current && res.status === "ok") {
                    challenge.current = res.challenge;
                }
            });
        }, CHALLENGE_FRESH_MS - 30_000);
        return () => window.clearInterval(timer);
    }, [passkeyOffered, accessToken]);

    const finish = useCallback((token: string | null) => {
        asked.current += 1;
        sheet.current?.();
        challenge.current = null;
        setPasskeyOffered(false);
        setKind(null);
        setPassword("");
        setError(null);
        const resolve = settle.current;
        settle.current = null;
        resolve?.(token);
    }, []);

    const ask = useCallback(
        (want: RecentAuthAsk) =>
            new Promise<string | null>((resolve) => {
                // A second ask while one is open ends the first as cancelled.
                settle.current?.(null);
                settle.current = resolve;
                setPassword("");
                setError(null);
                challenge.current = null;
                setPasskeyOffered(false);
                const attempt = ++asked.current;
                const supported = passkeysSupported();
                if (want === true) setKind("password");
                else setKind(want === "passkey" && supported ? "passkey" : "signin");
                if (want === "signin" || !supported || passwordOnly) return;
                // "Use a passkey" shows only when the account has one and the server takes it.
                void passkeyReauthChallenge(accessToken).then((res) => {
                    if (attempt !== asked.current || res.status !== "ok") return;
                    challenge.current = res.challenge;
                    setPasskeyOffered(true);
                });
            }),
        [accessToken, passwordOnly]
    );

    const verifyWithPasskey = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        const fail = (message: string) => {
            setBusy(false);
            setError(message);
        };
        let current = challenge.current;
        const opening = asked.current;
        if (!isFreshChallenge(current)) {
            const res = await passkeyReauthChallenge(accessToken);
            if (opening !== asked.current) return setBusy(false);
            if (res.status !== "ok") return fail(t.admin.auth.signIn.passkeyFailed);
            current = challenge.current = res.challenge;
        }
        const request = startPasskeyRequest(current.options);
        sheet.current = request.cancel;
        const device = await request.result;
        sheet.current = null;
        // A closed sheet says nothing.
        if (device.status === "cancelled") return setBusy(false);
        if (device.status === "error") return fail(t.admin.auth.signIn.passkeyFailed);
        challenge.current = null; // single use, whatever the answer
        const res = await confirmPasskey(accessToken, current.challengeId, device.credential);
        if (res.status !== "ok") {
            return fail(
                res.status === "throttled" ? m.tooMany : t.admin.auth.signIn.passkeyFailed
            );
        }
        setBusy(false);
        finish(res.token);
    };

    const submit = async () => {
        if (busy || !password) return;
        setBusy(true);
        setError(null);
        const res = await confirmPassword(accessToken, password);
        setBusy(false);
        if (res.status === "ok") return finish(res.token);
        // Nothing to ask for this account: the server will not have refused it, so this is
        // only reached on a race; let the caller try again without a token.
        if (res.status === "not_required") return finish("");
        setError(
            res.status === "wrong" ? m.wrong : res.status === "throttled" ? m.tooMany : m.failed
        );
    };

    const guard = useCallback(
        async <R,>(
            run: (token: string | undefined) => Promise<R>,
            isRefused: (r: R) => RecentAuthAsk | false | undefined
        ) => {
            const first = await run(getRecentAuthToken() ?? undefined);
            const want = isRefused(first);
            if (!want) return first;
            const token = await ask(want);
            if (token === null) return first;
            return run(token || undefined);
        },
        [ask]
    );

    const dialog: ReactElement = (
        <ConfirmDialog
            busy={busy}
            cancelLabel={m.cancel}
            confirmDisabled={!password}
            confirmLabel={m.confirm}
            description={options.description ?? m.description}
            error={error}
            open={open}
            title={m.title}
            onClose={() => finish(null)}
            onConfirm={submit}
        >
            <FormControl sx={{ mt: 1 }}>
                <FormLabel>{m.passwordLabel}</FormLabel>
                <Input
                    autoComplete="current-password"
                    disabled={busy}
                    name="current-password"
                    type="password"
                    value={password}
                    autoFocus
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            void submit();
                        }
                    }}
                />
            </FormControl>
            {passkeyOffered && (
                <>
                    <Divider sx={{ my: 1.5 }}>{m.orUsePasskey}</Divider>
                    <Button
                        color="neutral"
                        disabled={busy}
                        startDecorator={<KeyRoundedIcon />}
                        type="button"
                        variant="outlined"
                        fullWidth
                        onClick={() => void verifyWithPasskey()}
                    >
                        {m.usePasskey}
                    </Button>
                </>
            )}
        </ConfirmDialog>
    );

    const dialogs: ReactElement = (
        <>
            {dialog}
            <ConfirmDialog
                busy={busy}
                cancelLabel={m.cancel}
                confirmLabel={m.usePasskey}
                error={error}
                open={kind === "passkey"}
                title={m.title}
                onClose={() => finish(null)}
                onConfirm={verifyWithPasskey}
            />
            <ModalFrame
                closable={false}
                description={m.signInAgain}
                fullScreenOnMobile={false}
                open={kind === "signin"}
                size="sm"
                title={m.title}
                actions={
                    <Button color="neutral" variant="outlined" onClick={() => finish(null)}>
                        {t.common.actions.close}
                    </Button>
                }
                onClose={() => finish(null)}
            />
        </>
    );

    return { guard, dialog: dialogs };
};
