import React, { useEffect, useId, useRef, useState } from "react";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import GitHubIcon from "@mui/icons-material/GitHub";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import ScienceRoundedIcon from "@mui/icons-material/ScienceRounded";
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Divider,
    FormControl,
    FormLabel,
    Input,
    Link,
    Stack,
    Typography,
} from "@mui/joy";
import { useColorScheme, useTheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";

import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { SignInFormStyles } from "../../../components/ui/styles/commonStyle";
import { tallHitAreaSx, TOUCH_TARGET } from "../../../components/ui/touchTargets";
import {
    AUTH_LOCAL_STORAGE_KEYS,
    clearUserScopedLocalStorage,
    useAuth,
} from "../../../context/authState";
import { DatabaseUtils } from "../../../db/utils";
import { DEMO_WORKSPACE_PENDING_KEY } from "../../../hooks/common/useDemoWorkspaceSetup";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import { useTranslation } from "../../../i18n";
import { markDemoStarted } from "../../../services/demoFunnel";
import {
    clearPrivateProfile,
    noteAccountMark,
    privateProfileFromWire,
    setPrivateProfile,
} from "../../../services/privateProfileStore";
import { purplePalette } from "../../../theme/purplePalette";
import { g } from "../../../theme/tokens";
import type { SignInResponse } from "../../../types/admin";
import { hasDemoIntent, takeDemoIntent } from "../../../utils/demoIntent";
import { takeReturn } from "../../../utils/pendingReturn";
import { screenWhenLoaded } from "../../../utils/preloadableLazy";
import { OAUTH_INTEGRATIONS_ENABLED } from "../../integrations/featureFlags";
import {
    forgetRememberedOAuthProvider,
    rememberOAuthProvider,
} from "../../integrations/oauthProvider";
import { redirectToOAuthLogin } from "../../integrations/services/oauth";
import type { PasskeySignInRefusal } from "../../security/services/passkeySignIn";
import { usePasskeySignIn } from "../hooks/usePasskeySignIn";
import { demoSignIn } from "../services/demoSignin";
import { resendVerificationEmail } from "../services/emailVerification";
import { requestPasswordReset } from "../services/passwordReset";
import { signIn } from "../services/signin";
import { appleSignInRemembered } from "../utils/appleSignInHint";
import { turnstileSiteKey } from "../utils/turnstile";
import type { AppleSignInButtonProps } from "./AppleSignInButton";
import { DemoStarting } from "./DemoStarting";
import { GoogleIcon } from "./icons/GoogleIcon";
import { LanguageSwitchButton } from "./LanguageSwitchButton";
import { SignInCodeStep } from "./SignInCodeStep";
import { TurnstileCheck, type TurnstileHandle } from "./TurnstileCheck";

// Its place is kept for a browser that had the button last time, so the form does not move.
const AppleSignInPlace = () => (appleSignInRemembered() ? <Box sx={{ height: 45 }} /> : null);
// The page works without it: if its file cannot be loaded, there is no Apple button.
const AppleSignIn = screenWhenLoaded<AppleSignInButtonProps>(
    () => import("./AppleSignIn").then((m) => m.AppleSignIn),
    () => null,
    <AppleSignInPlace />
);

interface FormElements extends HTMLFormControlsCollection {
    email: HTMLInputElement;
    password: HTMLInputElement;
    persistent: HTMLInputElement;
}
interface SignInFormElement extends HTMLFormElement {
    readonly elements: FormElements;
}

export const SignInForm = () => {
    const navigate = useNavigate();
    const { t, locale } = useTranslation();
    useDocumentTitle(`${t.admin.auth.signIn.title} | Genos`);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [rememberEmail, setRememberEmail] = useState<boolean>(false);
    const [openForgotPassword, setOpenForgotPassword] = useState<boolean>(false);
    const [forgotEmail, setForgotEmail] = useState<string>("");
    const [forgotSubmitting, setForgotSubmitting] = useState<boolean>(false);
    const [forgotSucceeded, setForgotSucceeded] = useState<boolean>(false);
    const [forgotError, setForgotError] = useState<string | null>(null);
    // Came from a press on "Try the demo": the demo starts by itself (MIP-3256).
    const [oneClick] = useState(hasDemoIntent);
    const [demoLoading, setDemoLoading] = useState<boolean>(oneClick);
    const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
    const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent">("idle");
    // On from the click until the next screen is on screen, or the attempt fails (MIP-2773).
    // It is NOT reset on success: /jointeam renders in a transition, so this form stays up
    // until it commits. The ref stops a second Enter before React has re-rendered.
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    // Set when the password was right and the account has two-step verification on: the code
    // step shows instead of the form until it trades this token for a session (MIP-2239).
    const [mfa, setMfa] = useState<{ token: string; methods: string[] } | null>(null);
    const { setAccessToken } = useAuth();
    const { mode } = useColorScheme();
    const theme = useTheme();
    const forgotFormId = useId();
    const isDark = mode === "dark";
    const styles = isDark ? SignInFormStyles.dark : SignInFormStyles.light;
    const palette = isDark ? purplePalette.dark : purplePalette.light;

    // Which request the dialog is waiting for. Opening and closing both move it on, so
    // an answer that arrives after either is dropped: it used to land on the NEXT open
    // and show "Check your inbox" with no form (MIP-1193).
    const forgotAttemptRef = useRef(0);

    // The human check above each submit button (MIP-2294); nothing when it is off.
    const signInCheck = useRef<TurnstileHandle>(null);
    const forgotCheck = useRef<TurnstileHandle>(null);

    // Closing resets the transient dialog state, so the next open starts fresh.
    const closeForgotPassword = () => {
        forgotAttemptRef.current += 1;
        setOpenForgotPassword(false);
        setForgotSucceeded(false);
        setForgotError(null);
        setForgotSubmitting(false);
    };

    const _signin = async (email: string, password: string) => {
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        let leaving = false;
        try {
            leaving = await _attemptSignIn(email, password);
        } finally {
            if (!leaving) {
                submittingRef.current = false;
                setSubmitting(false);
            }
        }
    };

    // True when the app is on its way to the next screen.
    const _attemptSignIn = async (email: string, password: string): Promise<boolean> => {
        setErrorMessage(null);
        setUnverifiedEmail(null);
        setResendStatus("idle");
        // No await while the check is off, so the request goes out as before.
        const token = turnstileSiteKey() ? await signInCheck.current?.getToken() : undefined;
        const signInRes = await signIn(email, password, setErrorMessage, token);
        signInCheck.current?.reset();

        if (signInRes && "kind" in signInRes && signInRes.kind === "unverified") {
            setUnverifiedEmail(signInRes.email);
            setErrorMessage(null);
            return false;
        }

        if (signInRes && "kind" in signInRes && signInRes.kind === "mfa") {
            setErrorMessage(null);
            setMfa({ token: signInRes.token, methods: signInRes.methods ?? [] });
            return false;
        }

        if (signInRes && "access" in signInRes) {
            return _finishSignIn(signInRes);
        }
        return false;
    };

    // Everything after a session exists, from the password or from the code step.
    const _finishSignIn = async (signInRes: SignInResponse): Promise<boolean> => {
        // Capture the previously signed-in user before we touch
        // localStorage below, so we can decide whether to wipe the
        // previous user's caches. `userId` is intentionally preserved
        // across logout to support this comparison.
        const previousUserId = localStorage.getItem("userId");
        const isDifferentUser = previousUserId !== signInRes.user_id;

        if (isDifferentUser) {
            // Different user on this device — wipe the previous user's
            // localStorage (device-level UI prefs are preserved) so
            // their drafts / last-opened state / Spotlight history
            // don't leak into the new session.
            clearUserScopedLocalStorage();
            // Before the session shows: GuestGuard redirects as soon as it does, which
            // would open the next screen over the previous user's caches (MIP-2795).
            if (signInRes.user_id) await DatabaseUtils.clearTeamScopedStores();
        }

        setAccessToken(signInRes.access);
        localStorage.setItem("isSigningIn", "yes");
        localStorage.setItem("userName", signInRes.username || "");
        localStorage.setItem("userId", signInRes.user_id || "");
        localStorage.setItem("tsJoined", signInRes.ts_joined_at || "");
        localStorage.setItem("isOfflineForced", signInRes.is_offline_forced || "");
        localStorage.setItem("role", signInRes.role || "");
        // Store the string "false" only on an explicit opt-out; a missing
        // field (older server) leaves it shared, matching useAuth's read.
        localStorage.setItem(
            "locationShared",
            signInRes.location_shared === false ? "false" : "true"
        );
        localStorage.setItem("customStatus", signInRes.custom_status || "");
        localStorage.setItem("avatarImgPath", signInRes.profile_image_file_name || "");
        // Email, phone, country, location and bio: memory only (MIP-619).
        setPrivateProfile(privateProfileFromWire(signInRes));
        noteAccountMark(signInRes);

        if (signInRes.user_id) {
            // Someone sent here to approve an AI app goes back to that request.
            navigate(takeReturn() ?? "/jointeam");
            return true;
        }
        console.error("Failed to get userId from sign-in response:", signInRes);
        return false;
    };

    const _passkeyError = (code: PasskeySignInRefusal | null) => {
        if (code === null) {
            setErrorMessage(null);
            setUnverifiedEmail(null);
        } else if (code === "throttled") {
            setErrorMessage(t.security.errors.throttled);
        } else if (code === "network") {
            setErrorMessage(t.admin.auth.errors.network);
        } else {
            setErrorMessage(t.admin.auth.signIn.passkeyFailed);
        }
    };

    // The button under the form, and passkeys in the email field's autofill (MIP-2983).
    const passkey = usePasskeySignIn({
        active: !mfa && !submitting && !demoLoading,
        claim: () => {
            if (submittingRef.current) return false;
            submittingRef.current = true;
            return true;
        },
        release: () => {
            submittingRef.current = false;
        },
        onSignedIn: _finishSignIn,
        onError: _passkeyError,
    });

    const _resendVerification = async () => {
        if (!unverifiedEmail) return;
        setResendStatus("sending");
        const ok = await resendVerificationEmail(unverifiedEmail, setErrorMessage);
        setResendStatus(ok ? "sent" : "idle");
    };

    const _demoSignin = async () => {
        setDemoLoading(true);
        setErrorMessage(null);
        let leaving = false;
        try {
            // Clear any cached data from a prior session (real user OR
            // a previous demo). Without this, a stale userId / teamId
            // or leftover IndexedDB rows could leak into the new demo
            // session before the new values are written below.
            AUTH_LOCAL_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
            clearPrivateProfile();
            await DatabaseUtils.clearTeamScopedStores();

            // `locale` is read from the provider, not storage: the wipe above
            // deliberately preserves `genos-locale`, but reading the live
            // context value keeps this correct even if that ever changes.
            const res = await demoSignIn(setErrorMessage, locale);
            if (!res) return;

            setAccessToken(res.access);
            localStorage.setItem("isSigningIn", "yes");
            localStorage.setItem("userName", res.username || "");
            localStorage.setItem("userId", res.user_id || "");
            localStorage.setItem("tsJoined", res.ts_joined_at || "");
            localStorage.setItem("isOfflineForced", res.is_offline_forced || "");
            localStorage.setItem("role", res.role || "");
            localStorage.setItem(
                "locationShared",
                res.location_shared === false ? "false" : "true"
            );
            localStorage.setItem("customStatus", res.custom_status || "");
            localStorage.setItem("avatarImgPath", res.profile_image_file_name || "");
            setPrivateProfile(privateProfileFromWire(res));
            noteAccountMark(res);
            // Demo-specific: pre-set the team so we can skip /jointeam.
            localStorage.setItem("teamId", res.team_id);
            localStorage.setItem("teamName", res.team_name);

            // Arms the demo funnel and emits `demo_started`. Deliberately
            // here rather than beside the POST: only a signin that actually
            // produced a workspace is a funnel entry (`demoSignIn` returns
            // undefined on 429/network, and reports those separately). The
            // funnel's other half fires on the visitor's first answered ask —
            // see services/demoFunnel.ts for why arrival isn't the payoff.
            markDemoStarted(res.lang);

            // The api returns before the sample workspace content exists (MIP-1879): leave the
            // note the app's setup banner polls on.
            try {
                if (res.workspace_status === "pending") {
                    sessionStorage.setItem(DEMO_WORKSPACE_PENDING_KEY, "1");
                } else {
                    sessionStorage.removeItem(DEMO_WORKSPACE_PENDING_KEY);
                }
            } catch {
                /* storage unavailable: the workspace fills in on the next load */
            }

            leaving = true;
            navigate("/workspace");
        } finally {
            if (!leaving) setDemoLoading(false);
        }
    };

    // The same request as the button below, so the same server-side limits apply.
    useEffect(() => {
        if (takeDemoIntent()) void _demoSignin();
        // Once, on arrival: the mark is gone after the first run.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Input style
    const inputStyle = {
        "--Input-focusedThickness": "2px",
        "--Input-radius": "12px",
        background: styles.inputBg,
        border: `1px solid ${styles.inputBorder}`,
        fontSize: "15px",
        py: 1.25,
        transition: "all 0.2s ease",
        "&:hover": {
            borderColor: styles.accentColor,
        },
        "&:focus-within": {
            borderColor: styles.inputFocusBorder,
            boxShadow: styles.inputFocusShadow,
        },
    };

    return (
        <>
            <Box
                component="main"
                sx={{
                    my: "auto",
                    py: 2,
                    pb: 5,
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                    width: { xs: "100%", md: 420 },
                    maxWidth: "100%",
                    mx: "auto",
                }}
            >
                {/* Form Card */}
                <Box
                    sx={{
                        background: styles.cardBg,
                        border: `1px solid ${styles.cardBorder}`,
                        borderRadius: "20px",
                        boxShadow: styles.cardShadow,
                        p: 4,
                        backdropFilter: "blur(12px)",
                        position: "relative",
                    }}
                >
                    {oneClick && demoLoading ? (
                        <DemoStarting />
                    ) : (
                        <>
                            <Box sx={{ position: "absolute", top: 14, right: 14 }}>
                                <LanguageSwitchButton color={styles.subtitleColor} />
                            </Box>
                            <Stack sx={{ gap: 3, mb: 3 }}>
                                <Stack sx={{ gap: 1 }}>
                                    <Typography
                                        component="h1"
                                        level="h2"
                                        sx={{
                                            background: styles.titleGradient,
                                            backgroundClip: "text",
                                            WebkitBackgroundClip: "text",
                                            WebkitTextFillColor: "transparent",
                                            fontWeight: 700,
                                            letterSpacing: "-0.02em",
                                        }}
                                    >
                                        {t.admin.auth.signIn.title}
                                    </Typography>
                                    <Typography
                                        level="body-sm"
                                        sx={{ color: styles.subtitleColor }}
                                    >
                                        {t.admin.auth.signIn.newMemberPrompt}{" "}
                                        <Link
                                            component="button"
                                            level="title-sm"
                                            type="button"
                                            sx={{
                                                ...tallHitAreaSx(),
                                                color: styles.linkColor,
                                                fontWeight: 600,
                                                transition: "all 0.2s ease",
                                                "&:hover": {
                                                    color: styles.linkHover,
                                                },
                                            }}
                                            onClick={() => navigate("/signup")}
                                        >
                                            {t.admin.auth.signIn.createAccountLink}
                                        </Link>
                                    </Typography>
                                </Stack>

                                {errorMessage && (
                                    <Alert
                                        color="danger"
                                        sx={{
                                            borderRadius: "12px",
                                            border: `1px solid ${palette.dangerTintBorder}`,
                                        }}
                                    >
                                        {errorMessage}
                                    </Alert>
                                )}

                                {unverifiedEmail && (
                                    <Alert
                                        color="warning"
                                        sx={{
                                            borderRadius: "12px",
                                            flexDirection: "column",
                                            alignItems: "stretch",
                                            gap: 1,
                                        }}
                                    >
                                        <Typography level="body-sm">
                                            {resendStatus === "sent"
                                                ? t.admin.auth.signIn.emailNotVerified.resendSent
                                                : t.admin.auth.signIn.emailNotVerified.message}
                                        </Typography>
                                        {resendStatus !== "sent" && (
                                            <Button
                                                color="warning"
                                                disabled={resendStatus === "sending"}
                                                size="sm"
                                                sx={{ alignSelf: "flex-start" }}
                                                variant="soft"
                                                onClick={_resendVerification}
                                            >
                                                {resendStatus === "sending"
                                                    ? t.admin.auth.signIn.emailNotVerified
                                                          .resending
                                                    : t.admin.auth.signIn.emailNotVerified
                                                          .resendButton}
                                            </Button>
                                        )}
                                    </Alert>
                                )}
                            </Stack>

                            {mfa ? (
                                <SignInCodeStep
                                    methods={mfa.methods}
                                    palette={palette}
                                    styles={styles}
                                    token={mfa.token}
                                    onSignedIn={_finishSignIn}
                                    onBack={(expired) => {
                                        setMfa(null);
                                        setErrorMessage(
                                            expired ? t.security.signIn.expired : null
                                        );
                                    }}
                                />
                            ) : (
                                <>
                                    {OAUTH_INTEGRATIONS_ENABLED && (
                                        <>
                                            <Stack sx={{ gap: 1.25, mb: 2.5 }}>
                                                <Button
                                                    startDecorator={<GoogleIcon />}
                                                    variant="outlined"
                                                    sx={{
                                                        py: 1.25,
                                                        borderRadius: "12px",
                                                        fontWeight: 600,
                                                        fontSize: "15px",
                                                        borderColor: styles.inputBorder,
                                                        // Black on a light page, as Apple's button must be.
                                                        color: isDark
                                                            ? styles.labelColor
                                                            : "black",
                                                        background: styles.inputBg,
                                                        "&:hover": {
                                                            borderColor: styles.accentColor,
                                                            background: `rgba(${styles.accentColorRgb}, 0.063)`,
                                                        },
                                                    }}
                                                    fullWidth
                                                    onClick={() => {
                                                        rememberOAuthProvider("google");
                                                        redirectToOAuthLogin("google");
                                                    }}
                                                >
                                                    {t.admin.auth.signIn.continueWithGoogle}
                                                </Button>
                                                <Button
                                                    variant="outlined"
                                                    startDecorator={
                                                        <GitHubIcon sx={{ fontSize: 20 }} />
                                                    }
                                                    sx={{
                                                        py: 1.25,
                                                        borderRadius: "12px",
                                                        fontWeight: 600,
                                                        fontSize: "15px",
                                                        borderColor: styles.inputBorder,
                                                        color: isDark
                                                            ? styles.labelColor
                                                            : "black",
                                                        background: styles.inputBg,
                                                        "&:hover": {
                                                            borderColor: styles.accentColor,
                                                            background: `rgba(${styles.accentColorRgb}, 0.063)`,
                                                        },
                                                    }}
                                                    fullWidth
                                                    onClick={() => {
                                                        rememberOAuthProvider("github");
                                                        redirectToOAuthLogin("github");
                                                    }}
                                                >
                                                    {t.admin.auth.signIn.continueWithGithub}
                                                </Button>
                                                <AppleSignIn
                                                    borderColor={styles.inputBorder}
                                                    dark={isDark}
                                                    label={t.admin.auth.signIn.continueWithApple}
                                                    onClick={() => {
                                                        // Never signs anyone up, so there is
                                                        // nothing to carry to that page.
                                                        forgetRememberedOAuthProvider();
                                                        redirectToOAuthLogin("apple");
                                                    }}
                                                />
                                            </Stack>

                                            <Divider sx={{ mb: 2.5, color: styles.subtitleColor }}>
                                                {t.admin.auth.signIn.orDivider}
                                            </Divider>
                                        </>
                                    )}

                                    <form
                                        aria-busy={submitting}
                                        onSubmit={(
                                            event: React.SubmitEvent<SignInFormElement>
                                        ) => {
                                            event.preventDefault();
                                            const formElements = event.currentTarget.elements;
                                            const email = formElements.email.value;
                                            const password = formElements.password.value;

                                            if (!email || !password || demoLoading) {
                                                return;
                                            }

                                            _signin(email, password);

                                            if (rememberEmail) {
                                                localStorage.setItem("signInEmail", email);
                                            }
                                        }}
                                    >
                                        <Stack sx={{ gap: 2.5 }}>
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
                                                    {t.admin.auth.signIn.emailLabel}
                                                </FormLabel>
                                                <Input
                                                    // "webauthn" lets the browser offer passkeys here.
                                                    autoComplete="username webauthn"
                                                    name="email"
                                                    sx={inputStyle}
                                                    type="email"
                                                    defaultValue={
                                                        localStorage.getItem("signInEmail") || ""
                                                    }
                                                    placeholder={
                                                        t.admin.auth.signIn.emailPlaceholder
                                                    }
                                                    startDecorator={
                                                        <EmailRoundedIcon
                                                            sx={{
                                                                color: styles.accentColor,
                                                                fontSize: 20,
                                                            }}
                                                        />
                                                    }
                                                />
                                            </FormControl>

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
                                                    {t.admin.auth.signIn.passwordLabel}
                                                </FormLabel>
                                                <Input
                                                    name="password"
                                                    sx={inputStyle}
                                                    type="password"
                                                    placeholder={
                                                        t.admin.auth.signIn.passwordPlaceholder
                                                    }
                                                    startDecorator={
                                                        <LockRoundedIcon
                                                            sx={{
                                                                color: styles.accentColor,
                                                                fontSize: 20,
                                                            }}
                                                        />
                                                    }
                                                />
                                            </FormControl>

                                            <Box
                                                sx={{
                                                    display: "flex",
                                                    justifyContent: "space-between",
                                                    alignItems: "center",
                                                }}
                                            >
                                                <Checkbox
                                                    label={t.admin.auth.signIn.rememberMe}
                                                    name="persistent"
                                                    size="sm"
                                                    sx={{
                                                        "& .MuiCheckbox-checkbox": {
                                                            borderRadius: "6px",
                                                        },
                                                        // A finger: the box and its label are a 44px-high target
                                                        // (invisible, nothing moves).
                                                        "@media (pointer: coarse)": {
                                                            "& .MuiCheckbox-action": {
                                                                inset: "-13px -6px",
                                                            },
                                                            "& .MuiCheckbox-label": {
                                                                position: "relative",
                                                            },
                                                            "& .MuiCheckbox-label::after": {
                                                                content: '""',
                                                                position: "absolute",
                                                                top: "50%",
                                                                left: 0,
                                                                width: "100%",
                                                                height: TOUCH_TARGET,
                                                                transform: "translateY(-50%)",
                                                            },
                                                        },
                                                    }}
                                                    onChange={(event) => {
                                                        if (event.target.checked) {
                                                            setRememberEmail(true);
                                                        }
                                                    }}
                                                />
                                                <Link
                                                    component="button"
                                                    level="body-sm"
                                                    type="button"
                                                    sx={{
                                                        ...tallHitAreaSx(),
                                                        color: styles.linkColor,
                                                        fontWeight: 500,
                                                        transition: "all 0.2s ease",
                                                        "&:hover": {
                                                            color: styles.linkHover,
                                                        },
                                                    }}
                                                    onClick={() => {
                                                        // Seed the modal email from the
                                                        // "Remember me" localStorage so
                                                        // returning users don't retype.
                                                        setForgotEmail(
                                                            localStorage.getItem("signInEmail") ||
                                                                ""
                                                        );
                                                        forgotAttemptRef.current += 1;
                                                        setForgotSubmitting(false);
                                                        setForgotSucceeded(false);
                                                        setForgotError(null);
                                                        setOpenForgotPassword(true);
                                                    }}
                                                >
                                                    {t.admin.auth.signIn.forgotPassword}
                                                </Link>
                                            </Box>

                                            <TurnstileCheck ref={signInCheck} />

                                            <Button
                                                disabled={demoLoading || passkey.busy}
                                                loading={submitting}
                                                loadingPosition="start"
                                                size="lg"
                                                startDecorator={<LoginRoundedIcon />}
                                                sx={{ mt: 1 }}
                                                type="submit"
                                                fullWidth
                                            >
                                                {t.admin.auth.signIn.submit}
                                            </Button>

                                            {passkey.offered && (
                                                <Button
                                                    color="neutral"
                                                    disabled={demoLoading || submitting}
                                                    loading={passkey.busy}
                                                    loadingPosition="start"
                                                    size="lg"
                                                    startDecorator={<KeyRoundedIcon />}
                                                    sx={{ mt: -1 }}
                                                    type="button"
                                                    variant="outlined"
                                                    fullWidth
                                                    onClick={() => void passkey.signIn()}
                                                >
                                                    {t.admin.auth.signIn.passkeyButton}
                                                </Button>
                                            )}
                                        </Stack>
                                    </form>

                                    <Divider sx={{ my: 2.5, color: styles.subtitleColor }}>
                                        {t.admin.auth.signIn.orDivider}
                                    </Divider>

                                    <Stack sx={{ gap: 0.75 }}>
                                        <Button
                                            disabled={submitting || passkey.busy}
                                            loading={demoLoading}
                                            loadingPosition="start"
                                            startDecorator={<ScienceRoundedIcon />}
                                            variant="outlined"
                                            sx={{
                                                py: 1.5,
                                                borderRadius: "12px",
                                                fontWeight: 600,
                                                fontSize: "15px",
                                                borderColor: styles.accentColor,
                                                color: styles.linkColor,
                                                transition:
                                                    "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                                                "&:hover": {
                                                    background: `rgba(${styles.accentColorRgb}, 0.082)`,
                                                    borderColor: styles.accentColor,
                                                    transform: "translateY(-2px)",
                                                },
                                            }}
                                            fullWidth
                                            onClick={_demoSignin}
                                        >
                                            {demoLoading
                                                ? t.admin.auth.signIn.demoLoading
                                                : t.admin.auth.signIn.demoButton}
                                        </Button>
                                        <Stack sx={{ gap: 0.25, mt: 0.5 }}>
                                            <Typography
                                                level="body-xs"
                                                sx={{
                                                    textAlign: "center",
                                                    color: styles.subtitleColor,
                                                }}
                                            >
                                                {t.admin.auth.signIn.demoHint}
                                            </Typography>
                                            <Typography
                                                level="body-xs"
                                                sx={{
                                                    textAlign: "center",
                                                    fontWeight: 600,
                                                    color: styles.accentColor,
                                                }}
                                            >
                                                {t.admin.auth.signIn.demoWarning}
                                            </Typography>
                                        </Stack>
                                    </Stack>
                                </>
                            )}
                        </>
                    )}
                </Box>
            </Box>

            <ModalFrame
                open={openForgotPassword}
                size="sm"
                zIndex={theme.zIndex.modal}
                actions={
                    <>
                        <Button color="neutral" variant="plain" onClick={closeForgotPassword}>
                            {t.admin.auth.forgotPassword.close}
                        </Button>
                        {!forgotSucceeded && (
                            <Button
                                disabled={!forgotEmail}
                                form={forgotFormId}
                                loading={forgotSubmitting}
                                type="submit"
                            >
                                {t.admin.auth.forgotPassword.submit}
                            </Button>
                        )}
                    </>
                }
                description={
                    forgotSucceeded
                        ? t.admin.auth.forgotPassword.successBody
                        : t.admin.auth.forgotPassword.body
                }
                title={
                    forgotSucceeded
                        ? t.admin.auth.forgotPassword.successTitle
                        : t.admin.auth.forgotPassword.title
                }
                onClose={closeForgotPassword}
            >
                {!forgotSucceeded && (
                    <form
                        id={forgotFormId}
                        onSubmit={async (event) => {
                            event.preventDefault();
                            if (!forgotEmail) return;
                            setForgotError(null);
                            setForgotSubmitting(true);
                            const attempt = ++forgotAttemptRef.current;
                            const token = turnstileSiteKey()
                                ? await forgotCheck.current?.getToken()
                                : undefined;
                            // Closed while the check was finishing: send nothing.
                            if (attempt !== forgotAttemptRef.current) return;
                            const ok = await requestPasswordReset(
                                forgotEmail,
                                (message) => {
                                    if (attempt === forgotAttemptRef.current) {
                                        setForgotError(message);
                                    }
                                },
                                token
                            );
                            // The dialog was closed or reopened while this was in flight.
                            if (attempt !== forgotAttemptRef.current) return;
                            forgotCheck.current?.reset();
                            setForgotSubmitting(false);
                            if (ok) setForgotSucceeded(true);
                        }}
                    >
                        <FormControl required>
                            <Input
                                placeholder={t.admin.auth.forgotPassword.emailPlaceholder}
                                type="email"
                                value={forgotEmail}
                                startDecorator={
                                    <EmailRoundedIcon
                                        sx={{ color: g.accent.text, fontSize: 20 }}
                                    />
                                }
                                onChange={(e) => setForgotEmail(e.target.value)}
                            />
                        </FormControl>
                        {forgotError && (
                            <Alert color="danger" sx={{ mt: 1.5 }}>
                                {forgotError}
                            </Alert>
                        )}
                        {turnstileSiteKey() && (
                            <Box sx={{ mt: 1.5 }}>
                                <TurnstileCheck ref={forgotCheck} />
                            </Box>
                        )}
                    </form>
                )}
            </ModalFrame>
        </>
    );
};
