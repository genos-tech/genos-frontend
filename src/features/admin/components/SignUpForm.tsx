import React, { useEffect, useMemo, useRef, useState } from "react";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import GitHubIcon from "@mui/icons-material/GitHub";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import PersonAddRoundedIcon from "@mui/icons-material/PersonAddRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import {
    Alert,
    Box,
    Button,
    Divider,
    FormControl,
    FormLabel,
    IconButton,
    Input,
    LinearProgress,
    Link,
    Stack,
    Typography,
} from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate, useSearchParams } from "react-router-dom";

import { SignUpFormStyles } from "../../../components/ui/styles/commonStyle";
import { clearUserScopedLocalStorage, useAuth } from "../../../context/authState";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import { fmt, useTranslation } from "../../../i18n";
import { trackSignupCompleted } from "../../../services/marketingFunnel";
import {
    noteAccountMark,
    privateProfileFromWire,
    setPrivateProfile,
} from "../../../services/privateProfileStore";
import { purplePalette } from "../../../theme/purplePalette";
import { rem } from "../../../theme/tokens";
import { OAUTH_INTEGRATIONS_ENABLED } from "../../integrations/featureFlags";
import { parseOAuthProvider, type OAuthProvider } from "../../integrations/oauthProvider";
import { redirectToOAuthLogin } from "../../integrations/services/oauth";
import { resendVerificationEmail } from "../services/emailVerification";
import { signUp } from "../services/signup";
import { validatePassword } from "../utils/passwordValidation";
import { turnstileSiteKey } from "../utils/turnstile";
import { GoogleIcon } from "./icons/GoogleIcon";
import { LanguageSwitchButton } from "./LanguageSwitchButton";
import { SignUpConsent } from "./SignUpConsent";
import { TurnstileCheck, type TurnstileHandle } from "./TurnstileCheck";

const maskEmail = (email: string): string => {
    const [local, domain] = email.split("@");
    if (!domain) return email;
    const visible = local.slice(0, 1);
    return `${visible}${"*".repeat(Math.max(local.length - 1, 1))}@${domain}`;
};

interface FormElements extends HTMLFormControlsCollection {
    userName: HTMLInputElement;
    email: HTMLInputElement;
    password: HTMLInputElement;
    confirm_password: HTMLInputElement;
}
interface SignUpFormElement extends HTMLFormElement {
    readonly elements: FormElements;
}

const PROVIDER_HINT_ID = "signup-provider-hint";

export const SignUpForm = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { setAccessToken } = useAuth();
    const { t } = useTranslation();
    useDocumentTitle(`${t.admin.auth.signUp.title} | Genos`);

    // Invite context — keyed strictly off the `invite_email` query param
    // that AcceptInviteHandler always sets when routing here. We do NOT
    // fall back to localStorage for the email: a stale pendingInviteEmail
    // from an abandoned invite would otherwise lock a normal /signup
    // visit's email field. The token is only used when we're actually in
    // the invite flow (query param present), so it can't leak into a
    // plain signup either.
    const invitedEmail = searchParams.get("invite_email") ?? "";
    const inviteToken = invitedEmail ? (localStorage.getItem("pendingInviteToken") ?? "") : "";

    // `?provider=google|github`: the person just tried that button on the
    // sign-in page and was sent here to agree first. Only a known name counts;
    // anything else is ignored. It highlights a button and moves focus to the
    // box, nothing more: the box stays unticked and nothing is submitted.
    const preselected: OAuthProvider | null = OAUTH_INTEGRATIONS_ENABLED
        ? parseOAuthProvider(searchParams.get("provider"))
        : null;

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordFocused, setPasswordFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [verificationSentTo, setVerificationSentTo] = useState<string | null>(null);
    const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent">("idle");
    // The "I agree to the Terms and the Privacy Policy" box. Unchecked until the
    // person ticks it; one box covers the form and the Google/GitHub buttons.
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [consentError, setConsentError] = useState(false);
    const consentRef = useRef<HTMLInputElement>(null);
    // The human check above the submit button (MIP-2294); nothing when it is off.
    const humanCheck = useRef<TurnstileHandle>(null);
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const styles = isDark ? SignUpFormStyles.dark : SignUpFormStyles.light;
    const palette = isDark ? purplePalette.dark : purplePalette.light;

    useEffect(() => {
        if (preselected) consentRef.current?.focus();
    }, [preselected]);

    // One box, one state. Normally it sits above the submit button; when a
    // provider is preselected it moves up beside the hint and the highlighted
    // button, so on a phone "tick, then press" is one screen, not a scroll.
    const consentBox = (
        <SignUpConsent
            ref={consentRef}
            checked={acceptedTerms}
            errorColor={palette.dangerTint}
            linkColor={styles.linkColor}
            linkHover={styles.linkHover}
            showError={consentError && !acceptedTerms}
            textColor={styles.labelColor}
            onChange={(checked) => {
                setAcceptedTerms(checked);
                if (checked) setConsentError(false);
            }}
        />
    );

    // The button for the provider the person just used is the primary action;
    // the other stays the quiet outlined one. Plain sign-up: both outlined.
    const providerButtonProps = (name: OAuthProvider) => ({
        variant: preselected === name ? ("solid" as const) : ("outlined" as const),
        "aria-describedby": preselected === name ? PROVIDER_HINT_ID : undefined,
    });
    const providerButtonSx = (name: OAuthProvider) => ({
        py: 1.25,
        borderRadius: "12px",
        fontWeight: 600,
        fontSize: rem(15),
        ...(preselected === name
            ? {}
            : {
                  borderColor: styles.inputBorder,
                  color: styles.labelColor,
                  background: styles.inputBg,
                  "&:hover": {
                      borderColor: styles.accentColor,
                      background: `rgba(${styles.accentColorRgb}, 0.063)`,
                  },
              }),
    });

    const validation = useMemo(() => validatePassword(password), [password]);
    const showMeter = passwordFocused || password.length > 0;

    // Joy LinearProgress accepts these palette names; map score → color.
    const meterColor: "danger" | "warning" | "primary" | "success" | "neutral" =
        validation.score <= 1
            ? "danger"
            : validation.score === 2
              ? "warning"
              : validation.score === 3
                ? "primary"
                : validation.score === 4
                  ? "success"
                  : "neutral";
    const strengthLabel =
        validation.score <= 1
            ? t.admin.auth.signUp.passwordStrength.weak
            : validation.score === 2
              ? t.admin.auth.signUp.passwordStrength.fair
              : validation.score === 3
                ? t.admin.auth.signUp.passwordStrength.good
                : t.admin.auth.signUp.passwordStrength.strong;

    const checklistRows: { ok: boolean; label: string }[] = [
        { ok: validation.length, label: t.admin.auth.signUp.passwordRequirements.minLength },
        { ok: validation.uppercase, label: t.admin.auth.signUp.passwordRequirements.uppercase },
        { ok: validation.lowercase, label: t.admin.auth.signUp.passwordRequirements.lowercase },
        { ok: validation.number, label: t.admin.auth.signUp.passwordRequirements.number },
    ];

    // True when the box is ticked. Otherwise shows the error, moves focus to the
    // box (so a keyboard or screen-reader user lands on what to fix) and says no.
    const requireConsent = (): boolean => {
        if (acceptedTerms) return true;
        setConsentError(true);
        consentRef.current?.focus();
        consentRef.current?.scrollIntoView?.({ block: "center" });
        return false;
    };

    // On from the click until the next screen is on screen, or the attempt fails (MIP-2773).
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);

    const _signup = async (username: string, email: string, password: string) => {
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        let leaving = false;
        try {
            leaving = await _attemptSignUp(username, email, password);
        } finally {
            if (!leaving) {
                submittingRef.current = false;
                setSubmitting(false);
            }
        }
    };

    // True when the app is on its way to the next screen.
    const _attemptSignUp = async (
        username: string,
        email: string,
        password: string
    ): Promise<boolean> => {
        // No await while the check is off, so the request goes out as before.
        const token = turnstileSiteKey() ? await humanCheck.current?.getToken() : undefined;
        const signUpRes = await signUp(
            username,
            email,
            password,
            setErrorMessage,
            inviteToken || undefined,
            acceptedTerms,
            token
        );
        humanCheck.current?.reset();
        if (signUpRes && "access" in signUpRes) {
            // A new account is never marked: a mark left by an earlier account must not
            // silence it (MIP-2653).
            noteAccountMark({ is_internal: false });
            // The API created the account: count it (no email, name or id is sent; MIP-1778).
            trackSignupCompleted("invite");
            // Invite signup: the backend auto-verified the email and issued
            // a JWT. Mirror SignInForm's localStorage dance, then route to
            // /jointeam — its consume funnel redeems the (still-pending)
            // invite and enters the workspace, exactly like the
            // existing-account path. clearUserScopedLocalStorage preserves
            // pendingInviteToken (see TRANSIENT_HANDOFF_LOCAL_STORAGE_KEYS).
            const previousUserId = localStorage.getItem("userId");
            if (previousUserId !== signUpRes.user.id) {
                clearUserScopedLocalStorage();
            }
            setAccessToken(signUpRes.access);
            localStorage.setItem("isSigningIn", "yes");
            localStorage.setItem("userName", signUpRes.user.username || "");
            localStorage.setItem("userId", signUpRes.user.id || "");
            // Memory only (MIP-619); a brand-new account has no other field yet.
            setPrivateProfile(privateProfileFromWire({ email: signUpRes.user.email }));
            navigate("/jointeam");
            return true;
        }
        if (signUpRes && signUpRes.message === "verification_email_sent" && "email" in signUpRes) {
            trackSignupCompleted("email");
            setVerificationSentTo(signUpRes.email);
            setErrorMessage(null);
        }
        // Anything else: setErrorMessage has been called by the service.
        return false;
    };

    const _resendVerification = async () => {
        if (!verificationSentTo) return;
        setResendStatus("sending");
        const ok = await resendVerificationEmail(verificationSentTo, setErrorMessage);
        setResendStatus(ok ? "sent" : "idle");
    };

    // Input style
    const inputStyle = {
        "--Input-focusedThickness": "2px",
        "--Input-radius": "12px",
        background: styles.inputBg,
        border: `1px solid ${styles.inputBorder}`,
        fontSize: rem(15),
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
                            {verificationSentTo
                                ? t.admin.auth.signUp.afterSubmit.title
                                : t.admin.auth.signUp.title}
                        </Typography>
                        <Typography level="body-sm" sx={{ color: styles.subtitleColor }}>
                            {verificationSentTo
                                ? fmt(t.admin.auth.signUp.afterSubmit.body, {
                                      email: maskEmail(verificationSentTo),
                                  })
                                : t.admin.auth.signUp.subtitle}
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
                </Stack>

                {verificationSentTo ? (
                    <Stack sx={{ gap: 2 }}>
                        <Alert
                            color="success"
                            startDecorator={<MarkEmailReadRoundedIcon />}
                            sx={{
                                borderRadius: "12px",
                                border: `1px solid ${palette.successTintBorder}`,
                            }}
                        >
                            {resendStatus === "sent"
                                ? t.admin.auth.signUp.afterSubmit.resendSent
                                : t.admin.auth.signUp.afterSubmit.checkInboxHint}
                        </Alert>
                        <Button
                            disabled={resendStatus !== "idle"}
                            variant="outlined"
                            sx={{
                                py: 1.25,
                                borderRadius: "12px",
                                fontWeight: 600,
                                fontSize: rem(15),
                                borderColor: styles.inputBorder,
                                color: styles.labelColor,
                                background: styles.inputBg,
                                "&:hover": {
                                    borderColor: styles.accentColor,
                                    background: `rgba(${styles.accentColorRgb}, 0.063)`,
                                },
                            }}
                            fullWidth
                            onClick={_resendVerification}
                        >
                            {resendStatus === "sending"
                                ? t.admin.auth.signUp.afterSubmit.resending
                                : t.admin.auth.signUp.afterSubmit.resend}
                        </Button>
                        <Typography
                            level="body-sm"
                            sx={{ color: styles.subtitleColor }}
                            textAlign="center"
                        >
                            <Link
                                level="title-sm"
                                sx={{
                                    color: styles.linkColor,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                    "&:hover": { color: styles.linkHover },
                                }}
                                onClick={() => navigate("/signin")}
                            >
                                {t.admin.auth.signUp.afterSubmit.backToSignIn}
                            </Link>
                        </Typography>
                    </Stack>
                ) : (
                    <>
                        {OAUTH_INTEGRATIONS_ENABLED && (
                            <>
                                {preselected && (
                                    <Typography
                                        id={PROVIDER_HINT_ID}
                                        level="body-sm"
                                        sx={{ color: styles.labelColor, mb: 1.25 }}
                                        textAlign="center"
                                    >
                                        {fmt(t.admin.auth.signUp.providerHint, {
                                            provider: t.admin.auth.oauth.methods[preselected],
                                        })}
                                    </Typography>
                                )}
                                {preselected && <Box sx={{ mb: 1.5 }}>{consentBox}</Box>}
                                <Stack sx={{ gap: 1.25, mb: 2.5 }}>
                                    <Button
                                        startDecorator={<GoogleIcon />}
                                        sx={providerButtonSx("google")}
                                        {...providerButtonProps("google")}
                                        fullWidth
                                        onClick={() => {
                                            if (requireConsent()) {
                                                redirectToOAuthLogin("google", undefined, true);
                                            }
                                        }}
                                    >
                                        {t.admin.auth.signIn.continueWithGoogle}
                                    </Button>
                                    <Button
                                        startDecorator={<GitHubIcon sx={{ fontSize: 20 }} />}
                                        sx={providerButtonSx("github")}
                                        {...providerButtonProps("github")}
                                        fullWidth
                                        onClick={() => {
                                            if (requireConsent()) {
                                                redirectToOAuthLogin("github", undefined, true);
                                            }
                                        }}
                                    >
                                        {t.admin.auth.signIn.continueWithGithub}
                                    </Button>
                                </Stack>

                                <Divider sx={{ mb: 2.5, color: styles.subtitleColor }}>
                                    {t.admin.auth.signIn.orDivider}
                                </Divider>
                            </>
                        )}

                        <form
                            aria-busy={submitting}
                            onSubmit={(event: React.SubmitEvent<SignUpFormElement>) => {
                                event.preventDefault();
                                const formElements = event.currentTarget.elements;
                                const name = formElements.userName.value;
                                const email = formElements.email.value;

                                if (!validation.isValid) {
                                    setErrorMessage(t.admin.auth.signUp.passwordTooWeak);
                                    return;
                                }
                                if (password !== confirmPassword) {
                                    setErrorMessage(t.admin.auth.signUp.passwordMismatch);
                                    return;
                                }
                                if (!requireConsent()) return;
                                _signup(name, email, password);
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
                                        {t.admin.auth.signUp.nameLabel}
                                    </FormLabel>
                                    <Input
                                        name="userName"
                                        placeholder={t.admin.auth.signUp.namePlaceholder}
                                        sx={inputStyle}
                                        type="text"
                                        startDecorator={
                                            <BadgeRoundedIcon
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
                                        {t.admin.auth.signUp.emailLabel}
                                    </FormLabel>
                                    <Input
                                        defaultValue={invitedEmail}
                                        name="email"
                                        placeholder={t.admin.auth.signUp.emailPlaceholder}
                                        readOnly={!!invitedEmail}
                                        sx={inputStyle}
                                        type="email"
                                        startDecorator={
                                            <EmailRoundedIcon
                                                sx={{
                                                    color: styles.accentColor,
                                                    fontSize: 20,
                                                }}
                                            />
                                        }
                                    />
                                    {invitedEmail && (
                                        <Typography
                                            level="body-xs"
                                            sx={{ color: styles.subtitleColor, mt: 0.5 }}
                                        >
                                            {t.admin.auth.signUp.invitedEmailHint}
                                        </Typography>
                                    )}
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
                                        {t.admin.auth.signUp.passwordLabel}
                                    </FormLabel>
                                    <Input
                                        name="password"
                                        placeholder={t.admin.auth.signUp.passwordPlaceholder}
                                        sx={inputStyle}
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        endDecorator={
                                            <IconButton
                                                size="sm"
                                                variant="plain"
                                                aria-label={
                                                    showPassword
                                                        ? t.admin.auth.signUp.passwordVisibility
                                                              .hide
                                                        : t.admin.auth.signUp.passwordVisibility
                                                              .show
                                                }
                                                sx={{
                                                    color: styles.accentColor,
                                                    "--IconButton-size": "28px",
                                                }}
                                                onClick={() => setShowPassword((v) => !v)}
                                            >
                                                {showPassword ? (
                                                    <VisibilityOffRoundedIcon
                                                        sx={{ fontSize: 20 }}
                                                    />
                                                ) : (
                                                    <VisibilityRoundedIcon sx={{ fontSize: 20 }} />
                                                )}
                                            </IconButton>
                                        }
                                        startDecorator={
                                            <LockRoundedIcon
                                                sx={{
                                                    color: styles.accentColor,
                                                    fontSize: 20,
                                                }}
                                            />
                                        }
                                        onBlur={() => setPasswordFocused(false)}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onFocus={() => setPasswordFocused(true)}
                                    />
                                    {showMeter && (
                                        <Box sx={{ mt: 1 }}>
                                            <Stack
                                                alignItems="center"
                                                direction="row"
                                                spacing={1}
                                                sx={{ mb: 0.75 }}
                                            >
                                                <LinearProgress
                                                    color={meterColor}
                                                    value={(validation.score / 4) * 100}
                                                    sx={{
                                                        flex: 1,
                                                        "--LinearProgress-thickness": "6px",
                                                    }}
                                                    determinate
                                                />
                                                <Typography
                                                    level="body-xs"
                                                    sx={{
                                                        color: styles.subtitleColor,
                                                        minWidth: 48,
                                                        fontWeight: 600,
                                                    }}
                                                >
                                                    {strengthLabel}
                                                </Typography>
                                            </Stack>
                                            <Stack spacing={0.25}>
                                                {checklistRows.map((row) => (
                                                    <Stack
                                                        key={row.label}
                                                        alignItems="center"
                                                        direction="row"
                                                        spacing={0.75}
                                                    >
                                                        {row.ok ? (
                                                            <CheckCircleRoundedIcon
                                                                color="success"
                                                                sx={{ fontSize: 16 }}
                                                            />
                                                        ) : (
                                                            <RadioButtonUncheckedRoundedIcon
                                                                sx={{
                                                                    fontSize: 16,
                                                                    color: styles.subtitleColor,
                                                                }}
                                                            />
                                                        )}
                                                        <Typography
                                                            level="body-xs"
                                                            sx={{
                                                                color: row.ok
                                                                    ? styles.labelColor
                                                                    : styles.subtitleColor,
                                                            }}
                                                        >
                                                            {row.label}
                                                        </Typography>
                                                    </Stack>
                                                ))}
                                            </Stack>
                                        </Box>
                                    )}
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
                                        {t.admin.auth.signUp.confirmPasswordLabel}
                                    </FormLabel>
                                    <Input
                                        name="confirm_password"
                                        sx={inputStyle}
                                        type={showConfirmPassword ? "text" : "password"}
                                        value={confirmPassword}
                                        endDecorator={
                                            <IconButton
                                                size="sm"
                                                variant="plain"
                                                aria-label={
                                                    showConfirmPassword
                                                        ? t.admin.auth.signUp.passwordVisibility
                                                              .hide
                                                        : t.admin.auth.signUp.passwordVisibility
                                                              .show
                                                }
                                                sx={{
                                                    color: styles.accentColor,
                                                    "--IconButton-size": "28px",
                                                }}
                                                onClick={() => setShowConfirmPassword((v) => !v)}
                                            >
                                                {showConfirmPassword ? (
                                                    <VisibilityOffRoundedIcon
                                                        sx={{ fontSize: 20 }}
                                                    />
                                                ) : (
                                                    <VisibilityRoundedIcon sx={{ fontSize: 20 }} />
                                                )}
                                            </IconButton>
                                        }
                                        placeholder={
                                            t.admin.auth.signUp.confirmPasswordPlaceholder
                                        }
                                        startDecorator={
                                            <LockRoundedIcon
                                                sx={{
                                                    color: styles.accentColor,
                                                    fontSize: 20,
                                                }}
                                            />
                                        }
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                    />
                                </FormControl>

                                {!preselected && consentBox}

                                <TurnstileCheck ref={humanCheck} />

                                <Button
                                    loading={submitting}
                                    loadingPosition="start"
                                    size="lg"
                                    startDecorator={<PersonAddRoundedIcon />}
                                    sx={{ mt: 1 }}
                                    type="submit"
                                    fullWidth
                                >
                                    {t.admin.auth.signUp.submit}
                                </Button>

                                <Typography
                                    level="body-sm"
                                    sx={{ color: styles.subtitleColor }}
                                    textAlign="center"
                                >
                                    {t.admin.auth.signUp.haveAccountPrompt}{" "}
                                    <Link
                                        component="button"
                                        level="title-sm"
                                        type="button"
                                        sx={{
                                            color: styles.linkColor,
                                            fontWeight: 600,
                                            transition: "all 0.2s ease",
                                            "&:hover": {
                                                color: styles.linkHover,
                                            },
                                        }}
                                        onClick={() => navigate("/signin")}
                                    >
                                        {t.admin.auth.signUp.signInLink}
                                    </Link>
                                </Typography>
                            </Stack>
                        </form>
                    </>
                )}
            </Box>
        </Box>
    );
};
