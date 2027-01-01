import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/joy";
import { useLocation } from "react-router-dom";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import {
    APP_RETURN_PATH,
    AppReturnRequest,
    decideAppReturn,
    getAppReturnRequest,
} from "../services/appReturn";
import { signInInstead } from "../services/signInWays";

type Phase =
    | { kind: "loading" }
    | { kind: "asking"; request: AppReturnRequest }
    /** The browser was sent to the app; it often stays on this page, so the page says what next. */
    | { kind: "opened"; app: string; url: string }
    | { kind: "cancelled" }
    /** A browser loaded the apps' https return address itself: the app did not receive it. */
    | { kind: "stray" }
    | { kind: "failed"; reason: string; primary?: string | null; also?: string | null }
    | { kind: "unreachable" };

const own = <T extends object>(map: T, key: string | null): T[keyof T] | undefined =>
    key && Object.prototype.hasOwnProperty.call(map, key) ? map[key as keyof T] : undefined;

/**
 * `/oauth/app`: the last step in the browser of a sign-in (or "Connect Google") that was started
 * in the Genos phone or desktop app (MIP-3495). The provider has confirmed the person; this page
 * asks whether to hand that to the app, and names the account and the app. Without this question
 * a link from somebody else could finish by itself.
 *
 * It does not sign this browser in or out: someone may be signed in here as another account.
 */
export const AppReturnPage = () => {
    const { t } = useTranslation();
    const c = t.admin.appReturn;
    const oauth = t.admin.auth.oauth;
    const { pathname, search } = useLocation();
    const [phase, setPhase] = useState<Phase>({ kind: "loading" });
    const [busy, setBusy] = useState<"continue" | "cancel" | null>(null);
    const [problem, setProblem] = useState(false);
    const headingRef = useRef<HTMLHeadingElement>(null);

    const load = useCallback(async (isCurrent: () => boolean = () => true) => {
        const res = await getAppReturnRequest();
        if (!isCurrent()) return;
        if (res.kind === "ok") setPhase({ kind: "asking", request: res.request });
        else if (res.kind === "over") setPhase({ kind: "failed", reason: "over" });
        else setPhase({ kind: "unreachable" });
    }, []);

    const stray = pathname === APP_RETURN_PATH;

    useEffect(() => {
        if (stray) {
            // The one-time code is of no use without the app: out of the address bar and history.
            window.history.replaceState(window.history.state, "", APP_RETURN_PATH);
            setPhase({ kind: "stray" });
            return;
        }
        const query = new URLSearchParams(search);
        const reason = query.get("error");
        if (reason) {
            setPhase({
                kind: "failed",
                reason,
                primary: query.get("primary"),
                also: query.get("also"),
            });
            return;
        }
        let current = true;
        void load(() => current);
        return () => {
            current = false;
        };
    }, [stray, search, load]);

    // The buttons that had the focus are gone after an answer: a screen reader hears the outcome.
    useEffect(() => {
        if (phase.kind === "opened" || phase.kind === "cancelled") headingRef.current?.focus();
    }, [phase.kind]);

    const decide = async (request: AppReturnRequest, allow: boolean) => {
        setBusy(allow ? "continue" : "cancel");
        setProblem(false);
        const res = await decideAppReturn(request.id, allow);
        setBusy(null);
        if (res.kind === "over") {
            setPhase({ kind: "failed", reason: "over" });
            return;
        }
        if (res.kind === "error") {
            setProblem(true);
            return;
        }
        setPhase(
            allow ? { kind: "opened", app: request.app, url: res.url } : { kind: "cancelled" }
        );
        // An app's address: the system opens the app and this page stays.
        window.location.assign(res.url);
    };

    const providerName = (provider: string) => own(oauth.methods, provider) ?? provider;
    const appName = (app: string) => own(c.apps, app) ?? c.apps.fallback;
    const failureText = ({ reason, primary, also }: Extract<Phase, { kind: "failed" }>) => {
        const text =
            own(c.reasons, reason) ??
            own(oauth.failureReasons, reason) ??
            oauth.failureReasons.fallback;
        const remedy =
            reason === "email_in_use" || reason === "not_a_login_account"
                ? signInInstead(oauth, primary ?? null, also ?? null)
                : null;
        return remedy ? `${text} ${remedy}` : text;
    };

    const heading = (text: string) => (
        <Typography
            ref={headingRef}
            component="h1"
            level="h3"
            sx={{ fontWeight: 600, color: g.text.primary, wordBreak: "break-word", outline: 0 }}
            tabIndex={-1}
        >
            {text}
        </Typography>
    );
    const note = (text: ReactNode) => (
        <Typography level="body-sm" sx={{ color: g.text.secondary }}>
            {text}
        </Typography>
    );

    return (
        <Box
            component="main"
            sx={{
                my: "auto",
                mx: "auto",
                py: 4,
                width: { xs: "100%", md: 440 },
                maxWidth: "100%",
            }}
        >
            <Box
                sx={{
                    background: g.surface.default,
                    border: `1px solid ${g.border.default}`,
                    borderRadius: "20px",
                    boxShadow: g.shadow.md,
                    p: { xs: 2.5, md: 4 },
                    minWidth: 0,
                }}
            >
                {phase.kind === "loading" && (
                    <Stack alignItems="center" sx={{ py: 4 }}>
                        <Spinner caption={c.loading} size="lg" stacked />
                    </Stack>
                )}

                {phase.kind === "asking" && (
                    <Stack sx={{ gap: 2.5 }}>
                        <Stack sx={{ gap: 0.75 }}>
                            {heading(
                                phase.request.kind === "login"
                                    ? fmt(c.loginTitle, { app: appName(phase.request.app) })
                                    : fmt(c.connectTitle, {
                                          provider: providerName(phase.request.provider),
                                      })
                            )}
                            {note(
                                phase.request.kind === "login"
                                    ? c.loginBody
                                    : fmt(c.connectBody, {
                                          provider: providerName(phase.request.provider),
                                      })
                            )}
                        </Stack>
                        <Box
                            sx={{
                                background: g.bg.subtle,
                                border: `1px solid ${g.border.subtle}`,
                                borderRadius: g.radius.lg,
                                px: 2,
                                py: 1.5,
                                overflowWrap: "anywhere",
                            }}
                        >
                            <Typography level="title-sm" sx={{ color: g.text.primary }}>
                                <bdi>{phase.request.account.name}</bdi>
                            </Typography>
                            {note(<bdi>{phase.request.account.email}</bdi>)}
                        </Box>
                        <Alert
                            color="warning"
                            role="note"
                            sx={{ borderRadius: g.radius.lg }}
                            variant="soft"
                        >
                            {c.onlyIfYouStarted}
                        </Alert>
                        {problem && (
                            <Alert color="danger" role="alert" sx={{ borderRadius: g.radius.lg }}>
                                {c.tryAgain}
                            </Alert>
                        )}
                        <Stack direction={{ xs: "column-reverse", sm: "row" }} sx={{ gap: 1.5 }}>
                            <Button
                                color="neutral"
                                disabled={busy !== null}
                                loading={busy === "cancel"}
                                size="lg"
                                variant="outlined"
                                fullWidth
                                onClick={() => void decide(phase.request, false)}
                            >
                                {c.cancel}
                            </Button>
                            <Button
                                disabled={busy !== null}
                                loading={busy === "continue"}
                                size="lg"
                                fullWidth
                                onClick={() => void decide(phase.request, true)}
                            >
                                {c.continue}
                            </Button>
                        </Stack>
                    </Stack>
                )}

                {phase.kind === "opened" && (
                    <Stack sx={{ gap: 2 }}>
                        {heading(fmt(c.openedTitle, { app: appName(phase.app) }))}
                        {note(c.openedBody)}
                        {/* The address holds a one-time code, so it is not a link in the page. */}
                        <Button
                            size="lg"
                            variant="outlined"
                            onClick={() => window.location.assign(phase.url)}
                        >
                            {c.openAgain}
                        </Button>
                    </Stack>
                )}

                {phase.kind === "cancelled" && (
                    <Stack sx={{ gap: 2 }}>
                        {heading(c.cancelledTitle)}
                        {note(c.cancelledBody)}
                    </Stack>
                )}

                {phase.kind === "stray" && (
                    <Stack sx={{ gap: 2 }}>
                        {heading(c.strayTitle)}
                        {note(c.strayBody)}
                    </Stack>
                )}

                {phase.kind === "failed" && (
                    <Stack sx={{ gap: 2 }}>
                        {heading(c.failedTitle)}
                        <Alert color="danger" role="alert" sx={{ borderRadius: g.radius.lg }}>
                            {failureText(phase)}
                        </Alert>
                        {note(c.failedBody)}
                    </Stack>
                )}

                {phase.kind === "unreachable" && (
                    <Stack sx={{ gap: 2 }}>
                        {heading(c.failedTitle)}
                        <Alert color="danger" role="alert" sx={{ borderRadius: g.radius.lg }}>
                            {c.tryAgain}
                        </Alert>
                        <Button
                            size="lg"
                            onClick={() => {
                                setPhase({ kind: "loading" });
                                void load();
                            }}
                        >
                            {c.retry}
                        </Button>
                    </Stack>
                )}
            </Box>
        </Box>
    );
};
