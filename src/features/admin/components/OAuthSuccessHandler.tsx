import { useEffect, useState } from "react";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import { Alert, Box, Button, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { SignInFormStyles } from "../../../components/ui/styles/commonStyle";
import { clearUserScopedLocalStorage, useAuth } from "../../../context/authState";
import { DatabaseUtils } from "../../../db/utils";
import { fmt, useTranslation } from "../../../i18n";
import { authApi } from "../../../services/api";
import { trackSignupCompleted } from "../../../services/marketingFunnel";
import {
    noteAccountMark,
    privateProfileFromWire,
    setPrivateProfile,
} from "../../../services/privateProfileStore";
import { refreshSession } from "../../../services/refreshSession";
import { purplePalette } from "../../../theme/purplePalette";
import { takeReturn } from "../../../utils/pendingReturn";
import {
    forgetRememberedOAuthProvider,
    peekRememberedOAuthProvider,
    signUpPathFor,
} from "../../integrations/oauthProvider";
import { signInInstead } from "../services/signInWays";

interface MeResponse {
    id: string;
    username: string;
    email: string;
    profile_image_file_name: string | null;
    is_offline_forced: boolean;
    custom_status: string | null;
    role: string | null;
    current_location: string | null;
    // Opt-out for showing location to others; optional so an older server
    // that omits it doesn't break parsing (treated as shared).
    location_shared?: boolean;
    about_me: string | null;
    ts_created_at: string;
    // No analytics for a marked account (MIP-2653); an older api omits it.
    is_internal?: boolean;
}

// The bounce page sees every Google / GitHub sign-in, new or returning, and the API does not say
// which. An account the API created moments ago is a sign-up (MIP-1778); the window is generous
// for a slow consent screen and short enough that a returning person almost never falls inside it. Not checked against a real
// Google / GitHub sign-up yet.
const NEW_ACCOUNT_WINDOW_MS = 3 * 60 * 1000;
const isNewAccount = (createdAt: string | null | undefined): boolean => {
    const created = createdAt ? Date.parse(createdAt) : NaN;
    return Number.isFinite(created) && Math.abs(Date.now() - created) < NEW_ACCOUNT_WINDOW_MS;
};

// Reasons whose remedy is "use a method this account actually signs in
// with". The backend sends `primary` (and `also`) alongside them so we can name
// them instead of leaving the user to guess.
const REMEDY_IS_ANOTHER_METHOD = new Set(["email_in_use", "not_a_login_account"]);

// Reasons whose message points at signing up with email and password, so the
// page offers the sign-up page itself, without preselecting any provider.
const OFFERS_PLAIN_SIGN_UP = new Set(["email_not_verified"]);

// A same-origin path only: "//host" and "/\\host" would leave the app.
const safeNextPath = (value: string | null): string | null =>
    value && /^\/(?![/\\])/.test(value) ? value : null;

export const OAuthSuccessHandler = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { setAccessToken } = useAuth();
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const styles = isDark ? SignInFormStyles.dark : SignInFormStyles.light;
    const palette = isDark ? purplePalette.dark : purplePalette.light;
    const [error, setError] = useState<string | null>(null);
    // Set when the refusal is "agree to the Terms first": the way forward is the
    // sign-up page, where the checkbox is, not the sign-in page.
    const [needsTerms, setNeedsTerms] = useState(false);
    // Set when the message itself says "sign up with email and password": a
    // second button next to "Back to sign in" (MIP-1773).
    const [offersSignUp, setOffersSignUp] = useState(false);
    // The provider button the person pressed on the sign-in page (the redirect
    // does not name it), so sign-up can highlight the same one. Read, not
    // taken: the click handler clears it, so a re-run reads the same value.
    const [provider, setProvider] = useState(peekRememberedOAuthProvider);
    const oauth = t.admin.auth.oauth;

    useEffect(() => {
        let cancelled = false;
        // The copy of the language this run was started for (`t` is a dependency).
        const copy = t.admin.auth.oauth;

        const failureMessage = (
            reason: string,
            primary: string | null,
            also: string | null
        ): string => {
            const reasonKey = reason as keyof typeof copy.failureReasons;
            const base = Object.prototype.hasOwnProperty.call(copy.failureReasons, reasonKey)
                ? copy.failureReasons[reasonKey]
                : copy.failureReasons.fallback;
            if (!REMEDY_IS_ANOTHER_METHOD.has(reason)) return base;

            const remedy =
                signInInstead(copy, primary, also) ??
                fmt(copy.useAnotherMethod, { method: copy.methods.fallback });
            return `${base} ${remedy}`;
        };

        const query = new URLSearchParams(window.location.search);
        const failureFromQuery = query.get("error");
        if (failureFromQuery) {
            setError(failureMessage(failureFromQuery, query.get("primary"), query.get("also")));
            setNeedsTerms(failureFromQuery === "terms_required");
            setOffersSignUp(OFFERS_PLAIN_SIGN_UP.has(failureFromQuery));
            // Any other refusal is a dead end for the hint; forget it.
            if (failureFromQuery !== "terms_required") {
                forgetRememberedOAuthProvider();
                setProvider(null);
            }
            return;
        }

        // The fragment carries only where to go next. It never carries a credential: a link
        // anyone can craft must not be able to sign this browser in as someone else (login CSRF,
        // MIP-2219). The session comes from the refresh cookie the API set on the callback, which
        // only the browser that finished the OAuth round trip holds.
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        // Mirror the email/password sign-in flow: new users go to
        // /jointeam to pick or create a team before the team-scoped
        // workspace requests fire (otherwise an empty `teamId` crashes
        // the various history endpoints).
        const next = safeNextPath(hashParams.get("next")) ?? "/jointeam";

        if (!hashParams.has("next")) {
            // Neither success-fragment nor failure-query — landed
            // here directly. Send the user back to /signin.
            navigate("/signin", { replace: true });
            return;
        }

        // Clear the hash. History replaceState is silent — no extra browser history entry.
        window.history.replaceState({}, "", window.location.pathname);
        // Read before it is forgotten: the sign-in page's button names the provider (the
        // sign-up page does not, so a sign-up reports plain "oauth").
        const providerHint = peekRememberedOAuthProvider();
        // A sign-in that worked has no use for the hint.
        forgetRememberedOAuthProvider();

        const completeSession = async () => {
            try {
                const refreshed = await refreshSession();
                if (cancelled) return;
                if (refreshed.kind === "unauthenticated") {
                    // No sign-in cookie in this browser: not a sign-in this browser made.
                    navigate("/signin", { replace: true });
                    return;
                }
                if (refreshed.kind !== "ok") {
                    setError(copy.profileFailed);
                    return;
                }
                const access = refreshed.access;
                const api = authApi(access);
                if (!api) {
                    setError(copy.apiClientFailed);
                    return;
                }
                const res = await api.get<MeResponse>("/user/me/");
                if (cancelled) return;
                const me = res.data;

                // Mirror the email/password sign-in flow's
                // localStorage handling — same keys, same
                // user-change wipe + IndexedDB clear logic.
                const previousUserId = localStorage.getItem("userId");
                const isDifferentUser = previousUserId !== me.id;
                if (isDifferentUser) {
                    clearUserScopedLocalStorage();
                }

                setAccessToken(access);
                localStorage.setItem("isSigningIn", "yes");
                localStorage.setItem("userName", me.username || "");
                localStorage.setItem("userId", me.id || "");
                localStorage.setItem("tsJoined", me.ts_created_at || "");
                localStorage.setItem("isOfflineForced", me.is_offline_forced ? "true" : "false");
                localStorage.setItem("role", me.role || "");
                localStorage.setItem(
                    "locationShared",
                    me.location_shared === false ? "false" : "true"
                );
                localStorage.setItem("customStatus", me.custom_status || "");
                localStorage.setItem("avatarImgPath", me.profile_image_file_name || "");
                // Email, country, location and bio: memory only (MIP-619).
                setPrivateProfile(privateProfileFromWire(me));
                noteAccountMark(me);

                if (isDifferentUser) {
                    await DatabaseUtils.clearTeamScopedStores();
                }

                if (isNewAccount(me.ts_created_at)) {
                    // Once per tab; no email, name or id is sent.
                    trackSignupCompleted(providerHint ?? "oauth", "oauth");
                }

                // An AI app's consent request waiting for this sign-in goes first.
                navigate(takeReturn() ?? next, { replace: true });
            } catch (err) {
                console.error("OAuth post-login user fetch failed:", err);
                if (!cancelled) setError(copy.profileFailed);
            }
        };

        void completeSession();

        return () => {
            cancelled = true;
        };
    }, [navigate, setAccessToken, t]);

    return (
        <Box
            component="main"
            sx={{
                my: "auto",
                width: { xs: "100%", md: 420 },
                mx: "auto",
                py: 4,
            }}
        >
            <Box
                sx={{
                    background: styles.cardBg,
                    border: `1px solid ${styles.cardBorder}`,
                    borderRadius: "20px",
                    boxShadow: styles.cardShadow,
                    p: 4,
                    backdropFilter: "blur(12px)",
                }}
            >
                {error ? (
                    <Stack spacing={2}>
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <ErrorOutlineRoundedIcon
                                sx={{ color: palette.dangerTintBorder, fontSize: 28 }}
                            />
                            <Typography level="h4" sx={{ fontWeight: 700 }}>
                                {oauth.title}
                            </Typography>
                        </Stack>
                        <Alert
                            color="danger"
                            sx={{
                                borderRadius: "12px",
                                border: `1px solid ${palette.dangerTintBorder}`,
                            }}
                        >
                            {error}
                        </Alert>
                        {needsTerms ? (
                            <Button
                                size="lg"
                                onClick={() => {
                                    forgetRememberedOAuthProvider();
                                    navigate(signUpPathFor(provider), { replace: true });
                                }}
                            >
                                {oauth.goToSignUp}
                            </Button>
                        ) : (
                            <>
                                {offersSignUp && (
                                    <Button
                                        size="lg"
                                        onClick={() => navigate("/signup", { replace: true })}
                                    >
                                        {oauth.goToSignUp}
                                    </Button>
                                )}
                                <Button
                                    color={offersSignUp ? "neutral" : "primary"}
                                    size="lg"
                                    variant={offersSignUp ? "outlined" : "solid"}
                                    onClick={() => navigate("/signin", { replace: true })}
                                >
                                    {oauth.backToSignIn}
                                </Button>
                            </>
                        )}
                    </Stack>
                ) : (
                    <Stack alignItems="center" spacing={2} sx={{ py: 4 }}>
                        <Spinner caption={oauth.finishing} size="lg" stacked />
                    </Stack>
                )}
            </Box>
        </Box>
    );
};
