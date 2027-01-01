import { FormEvent, useEffect, useRef, useState } from "react";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import {
    Alert,
    Box,
    Button,
    FormControl,
    FormLabel,
    Input,
    Link,
    Stack,
    Typography,
} from "@mui/joy";

import type { SignInFormStyles } from "../../../components/ui/styles/commonStyle";
import { fmt, useTranslation } from "../../../i18n";
import {
    isFreshChallenge,
    passkeysSupported,
    startPasskeyRequest,
    type PasskeyChallenge,
} from "../../../services/passkeyCeremony";
import type { purplePalette } from "../../../theme/purplePalette";
import { rem } from "../../../theme/tokens";
import type { SignInResponse } from "../../../types/admin";
import { lockMinutes, signInWithCode } from "../../security/services/mfa";
import {
    passkeySecondStepChallenge,
    passkeySignInRefusal,
    secondStepWithPasskey,
    type PasskeySignInRefusal,
} from "../../security/services/passkeySignIn";

type Props = {
    /** The pending token from the password step. It is good for five minutes and for nothing else. */
    token: string;
    /** From the sign-in answer; "passkey" adds "Use a passkey instead" (MIP-2983). */
    methods?: string[];
    /** The session came back: finish signing in exactly as after a password. */
    /** Resolves true when the app is leaving this screen: the button then stays busy. */
    onSignedIn: (res: SignInResponse) => Promise<boolean> | boolean | void;
    /** The sign-in card's own colours, passed in so this step looks like the form it replaces. */
    styles: (typeof SignInFormStyles)["light"];
    palette: (typeof purplePalette)["light"];
    /** Back to the password form. `expired` is set when the token died, so the form says why. */
    onBack: (expired: boolean) => void;
};

/**
 * The second step of signing in with two-step verification (MIP-2239): a 6-digit code from the
 * authenticator app, one of the recovery codes, or a passkey. Shown in place of the password
 * form, inside the same card, so the person stays on one screen.
 */
export const SignInCodeStep = ({ token, methods, styles, palette, onSignedIn, onBack }: Props) => {
    const { t } = useTranslation();
    const m = t.security;

    const [recovery, setRecovery] = useState(false);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [passkeyOffered, setPasskeyOffered] = useState(
        () => !!methods?.includes("passkey") && passkeysSupported()
    );
    const [passkeyBusy, setPasskeyBusy] = useState(false);
    const challenge = useRef<PasskeyChallenge | null>(null);
    const sheet = useRef<(() => void) | null>(null);
    const gone = useRef(false);

    // Fetched ahead, so the browser's sheet can open straight from the click.
    useEffect(() => {
        if (!passkeyOffered) return;
        let stopped = false;
        void passkeySecondStepChallenge(token).then((res) => {
            if (stopped) return;
            if (res.status === "ok") challenge.current = res.challenge;
            else if (res.status === "off") setPasskeyOffered(false);
        });
        return () => {
            stopped = true;
        };
    }, [token, passkeyOffered]);

    // Back to the password closes the browser's sheet, and opens none afterwards.
    useEffect(() => {
        gone.current = false;
        return () => {
            gone.current = true;
            sheet.current?.();
        };
    }, []);

    const ready = recovery
        ? code.replace(/[\s-]/g, "").length === 12
        : code.replace(/\s/g, "").length === 6;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!ready || busy || passkeyBusy) return;
        setBusy(true);
        setError(null);
        const res = await signInWithCode(token, code);
        if (res.ok) {
            let leaving = false;
            try {
                leaving = (await onSignedIn(res.data)) === true;
            } finally {
                if (!leaving) setBusy(false);
            }
            return;
        }
        setBusy(false);
        if (res.code === "mfa_token_invalid") {
            onBack(true);
            return;
        }
        setCode("");
        if (res.code === "mfa_locked") {
            setError(fmt(m.errors.locked, { minutes: lockMinutes(res.retryAfterSeconds) }));
        } else if (res.code === "invalid_code") {
            setError(m.errors.invalidCode);
        } else if (res.code === "throttled") {
            setError(m.errors.throttled);
        } else if (res.code === "network") {
            setError(m.errors.network);
        } else {
            setError(m.errors.generic);
        }
    };

    const refusePasskey = (code: PasskeySignInRefusal, retryAfterSeconds?: number) => {
        if (code === "token_invalid") {
            onBack(true);
        } else if (code === "locked") {
            setError(fmt(m.errors.locked, { minutes: lockMinutes(retryAfterSeconds) }));
        } else if (code === "throttled") {
            setError(m.errors.throttled);
        } else if (code === "network") {
            setError(m.errors.network);
        } else {
            setError(t.admin.auth.signIn.passkeyFailed);
        }
    };

    const verifyWithPasskey = async () => {
        if (busy || passkeyBusy) return;
        setPasskeyBusy(true);
        setError(null);
        let current = challenge.current;
        if (!isFreshChallenge(current)) {
            const res = await passkeySecondStepChallenge(token);
            if (gone.current) return;
            if (res.status !== "ok") {
                setPasskeyBusy(false);
                if (res.status === "off") return setPasskeyOffered(false);
                const refused = passkeySignInRefusal(res.error);
                return refusePasskey(refused.code, refused.retryAfterSeconds);
            }
            current = challenge.current = res.challenge;
        }
        const request = startPasskeyRequest(current.options);
        sheet.current = request.cancel;
        const device = await request.result;
        sheet.current = null;
        if (device.status !== "ok") {
            // A closed sheet says nothing.
            setPasskeyBusy(false);
            if (device.status === "error") refusePasskey("not_accepted");
            return;
        }
        challenge.current = null; // single use, whatever the answer
        const res = await secondStepWithPasskey(token, current.challengeId, device.credential);
        if (res.ok) {
            let leaving = false;
            try {
                leaving = (await onSignedIn(res.data)) === true;
            } finally {
                if (!leaving) setPasskeyBusy(false);
            }
            return;
        }
        setPasskeyBusy(false);
        refusePasskey(res.code, res.retryAfterSeconds);
    };

    return (
        <form data-testid="signin-code-step" noValidate onSubmit={(e) => void submit(e)}>
            <Stack sx={{ gap: 2.5 }}>
                <Stack sx={{ gap: 0.75 }}>
                    <Typography
                        component="h2"
                        level="title-lg"
                        startDecorator={<ShieldRoundedIcon sx={{ color: styles.accentColor }} />}
                    >
                        {m.signIn.title}
                    </Typography>
                    <Typography level="body-sm" sx={{ color: styles.subtitleColor }}>
                        {recovery ? m.signIn.recoveryBody : m.signIn.appBody}
                    </Typography>
                </Stack>

                {error && (
                    <Alert
                        color="danger"
                        role="alert"
                        sx={{
                            borderRadius: "12px",
                            border: `1px solid ${palette.dangerTintBorder}`,
                        }}
                    >
                        {error}
                    </Alert>
                )}

                <FormControl required>
                    <FormLabel
                        sx={{
                            color: styles.labelColor,
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            mb: 0.75,
                        }}
                    >
                        {recovery ? m.signIn.recoveryLabel : m.signIn.codeLabel}
                    </FormLabel>
                    <Input
                        key={recovery ? "recovery" : "app"}
                        autoComplete="one-time-code"
                        name="code"
                        value={code}
                        slotProps={{
                            input: recovery
                                ? {
                                      autoCapitalize: "characters",
                                      spellCheck: false,
                                      maxLength: 20,
                                  }
                                : { inputMode: "numeric", maxLength: 7, pattern: "[0-9 ]*" },
                        }}
                        sx={{
                            "--Input-radius": "12px",
                            background: styles.inputBg,
                            border: `1px solid ${styles.inputBorder}`,
                            fontSize: rem(18),
                            fontFamily: "monospace",
                            letterSpacing: recovery ? "0.1em" : "0.3em",
                            py: 1.25,
                            "&:focus-within": {
                                borderColor: styles.inputFocusBorder,
                                boxShadow: styles.inputFocusShadow,
                            },
                        }}
                        autoFocus
                        onChange={(e) =>
                            setCode(
                                recovery
                                    ? e.target.value.toUpperCase()
                                    : e.target.value.replace(/[^0-9 ]/g, "")
                            )
                        }
                    />
                </FormControl>

                <Button
                    disabled={!ready || passkeyBusy}
                    loading={busy}
                    size="lg"
                    type="submit"
                    fullWidth
                >
                    {m.signIn.submit}
                </Button>

                {passkeyOffered && (
                    <Button
                        color="neutral"
                        disabled={busy}
                        loading={passkeyBusy}
                        loadingPosition="start"
                        size="lg"
                        startDecorator={<KeyRoundedIcon />}
                        sx={{ mt: -1 }}
                        type="button"
                        variant="outlined"
                        fullWidth
                        onClick={() => void verifyWithPasskey()}
                    >
                        {m.signIn.usePasskey}
                    </Button>
                )}

                <Box
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 1,
                        flexWrap: "wrap",
                    }}
                >
                    <Link
                        component="button"
                        level="body-sm"
                        sx={{ color: styles.linkColor, fontWeight: 500 }}
                        type="button"
                        onClick={() => {
                            setRecovery((v) => !v);
                            setCode("");
                            setError(null);
                        }}
                    >
                        {recovery ? m.signIn.useApp : m.signIn.useRecovery}
                    </Link>
                    <Link
                        component="button"
                        level="body-sm"
                        sx={{ color: styles.linkColor, fontWeight: 500 }}
                        type="button"
                        onClick={() => onBack(false)}
                    >
                        {m.signIn.back}
                    </Link>
                </Box>
            </Stack>
        </form>
    );
};
