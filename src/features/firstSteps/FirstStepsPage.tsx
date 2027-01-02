/**
 * The first steps of a new person (MIP-4187): where they use Claude, connecting it, a first real
 * job, and what Claude wrote. Opened once after the first workspace is made (`joinTeamFrom`), and
 * any time from Settings and the Inbox's agent tab (`utils/firstSteps`).
 *
 * The page keeps nothing of its own: where the person is lives in the address, and what has
 * happened (connected, a first record) is asked of the server. Nothing is shown that Genos does
 * not know.
 */
import { useCallback, useEffect, useState } from "react";
import { Box, CssBaseline, Typography } from "@mui/joy";
import { Link, Navigate, useLocation, useNavigate, useNavigationType } from "react-router-dom";

import { visuallyHidden } from "../../components/ui/a11y/visuallyHidden";
import { LoadingDots } from "../../components/ui/misc/LoadingIndicator";
import { useAuth } from "../../context/authState";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, I18nProvider, useTranslation } from "../../i18n";
import { withFirstSteps } from "../../i18n/sections/firstSteps";
import { withSettings } from "../../i18n/sections/settings";
import { AgentFeatures, fetchAgentFeatures } from "../../services/agentApi";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import { g } from "../../theme/tokens";
import { clearSignedOutSession } from "../../utils/clearSignedOutSession";
import { armDemoSignInPath } from "../../utils/demoIntent";
import {
    FirstStep,
    firstStepsPath,
    FirstStepsPlace,
    firstStepsWereLeft,
    forgetFirstStepsLeft,
    markFirstStepsLeft,
    readFirstStepsPlace,
} from "../../utils/firstSteps";
import { canBuyHere } from "../webPart/webPart";
import { ensureFirstProject } from "./firstProjectApi";
import { recordHref } from "./recordHref";
import { ConnectStep, DoneStep, JobStep, LookStep, WhereStep } from "./steps";
import { DONE_POLLS_MS, HELP_AFTER_MS, useFirstStepsState } from "./useFirstStepsState";

const NUMBER: Record<FirstStep, number> = { where: 1, look: 1, connect: 2, job: 3, done: 4 };
const STEPS_SHOWN = [1, 2, 3, 4];
const TRIAL_SAID_WITH_DAYS_LEFT = 23;

/** True once `key` has been the same, and not null, for `ms`. */
const useAfter = (key: string | null, ms: number): boolean => {
    const [passed, setPassed] = useState<string | null>(null);
    useEffect(() => {
        setPassed(null);
        if (key === null) return;
        const timer = window.setTimeout(() => setPassed(key), ms);
        return () => window.clearTimeout(timer);
    }, [key, ms]);
    return key !== null && passed === key;
};

const FirstSteps = ({ teamId }: { teamId: string }) => {
    const { t, locale } = useTranslation(withFirstSteps, withSettings);
    const s = t.firstSteps;
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const navigate = useNavigate();
    const { search } = useLocation();
    const { step, use, work } = readFirstStepsPlace(search);

    const go = useCallback(
        (next: Partial<FirstStepsPlace> & { step: FirstStep }, replace = false) =>
            navigate(firstStepsPath({ use, work, ...next }), { replace }),
        [navigate, use, work]
    );
    /** Skipping or finishing ends it: "back" does not bring it up again. */
    const leave = useCallback(
        (to: string) => {
            markFirstStepsLeft();
            navigate(to, { replace: true });
        },
        [navigate]
    );

    // The two minutes start once there is a record to show: with no answer yet, keep asking.
    const [recordSeen, setRecordSeen] = useState(false);
    const settled = useAfter(step === "done" && recordSeen ? "done" : null, DONE_POLLS_MS);
    const polls = step === "connect" || step === "job" || (step === "done" && !settled);
    const { state, asked } = useFirstStepsState(
        getToken,
        sessionKey,
        teamId,
        polls,
        step ?? "entry"
    );
    const record = state?.record ?? null;
    const connected = state?.connected ?? false;
    useEffect(() => {
        if (record) setRecordSeen(true);
    }, [record]);

    useEffect(() => {
        if (!asked) return;
        if (step === null) {
            // From a link: someone with a record is past this; someone connected gives a job.
            // Not `leave`: nothing was shown, so there is nothing to keep "back" away from.
            if (record) navigate("/workspace", { replace: true });
            else go({ step: connected ? "job" : "where" }, true);
        } else if (record && (step === "where" || step === "connect" || step === "job")) {
            go({ step: "done" }, true);
        } else if (step === "done" && state && !record) {
            go({ step: "job" }, true);
        }
    }, [asked, step, record, connected, state, go, navigate]);

    // What the plan says about this person: the free month, or no connector on Free.
    const [features, setFeatures] = useState<AgentFeatures | null>(null);
    useEffect(() => {
        const token = getToken();
        if (!token) return;
        let cancelled = false;
        void fetchAgentFeatures(token).then((answer) => {
            if (!cancelled) setFeatures(answer);
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);
    const trialDate = features?.trial_ends_at ? new Date(features.trial_ends_at) : null;
    // "Free for 30 days" is said in the first week of the free month only: later it misleads.
    const trialEnds =
        trialDate && trialDate.getTime() - Date.now() >= TRIAL_SAID_WITH_DAYS_LEFT * 86_400_000
            ? trialDate.toLocaleDateString(locale, { month: "long", day: "numeric" })
            : null;

    const waiting = step === "connect" && !connected ? "connect" : step === "job" ? "job" : null;
    const slow = useAfter(waiting, HELP_AFTER_MS);

    // Said once when it changes: what the page waits for, and that it came.
    let announcement = "";
    if (step === "connect" && connected) {
        announcement = state?.app
            ? fmt(s.connected, { app: state.app === "claude" ? "Claude" : "ChatGPT" })
            : s.connectedAny;
    } else if (waiting === "connect") {
        const help = use === "app" ? s.helpConnectApp : s.helpConnectCode;
        announcement = slow ? help : s.waitingConnect;
    } else if (waiting === "job") {
        announcement = slow ? s.helpRecord : s.waitingRecord;
    }

    const focusHeading = useCallback((node: HTMLHeadingElement | null) => node?.focus(), []);

    useEffect(() => {
        const before = document.title;
        document.title = `${s.title} · Genos`;
        return () => {
            document.title = before;
        };
    }, [s.title]);

    const openDemo = async () => {
        try {
            await fetch(`${import.meta.env.VITE_API_BASE_URL}/user/signout/`, {
                method: "POST",
                credentials: "include",
            });
        } catch (error) {
            console.error("Error signing out:", error);
        }
        await clearSignedOutSession();
        // A full load: the demo is another account, and nothing of this one may stay.
        window.location.assign(armDemoSignInPath());
    };

    // Their own plain project, made on this press and only if they have none (MIP-4355).
    const writeFirst = async () => {
        const project = await ensureFirstProject(getToken(), teamId, s.firstProjectName);
        if (project === null) return leave("/workspace/tasks");
        localStorage.setItem("lastProjectId", String(project));
        leave(`/workspace/tasks/project/${project}?new=task`);
    };

    const number = step ? NUMBER[step] : 1;
    const ready = step !== null && (step !== "done" || record !== null);
    const isFree = features?.tier === "free" && (step === "connect" || step === "job");

    return (
        <Box
            sx={{
                bgcolor: g.bg.default,
                display: "flex",
                flexDirection: "column",
                minHeight: "var(--app-vh)",
                width: "100%",
            }}
        >
            <Box
                component="header"
                sx={{
                    alignItems: "center",
                    borderBottom: `1px solid ${g.border.subtle}`,
                    display: "flex",
                    gap: 1.5,
                    px: { xs: 2, sm: 3 },
                    py: 1.75,
                }}
            >
                <Typography level="title-lg" translate="no">
                    Genos
                </Typography>
                <Typography
                    level="body-sm"
                    sx={{ color: g.text.secondary, display: { xs: "none", sm: "block" } }}
                >
                    {s.stepNames[number - 1]}
                </Typography>
                <Box
                    aria-label={fmt(s.progressAria, { n: number, total: STEPS_SHOWN.length })}
                    role="img"
                    sx={{ display: "flex", gap: 0.625, marginInlineStart: "auto" }}
                >
                    {STEPS_SHOWN.map((n) => (
                        <Box
                            key={n}
                            sx={{
                                bgcolor: n <= number ? g.accent.solid : g.active,
                                borderRadius: g.radius.full,
                                height: 4,
                                width: 26,
                            }}
                        />
                    ))}
                </Box>
            </Box>
            <Box
                component="main"
                sx={{
                    boxSizing: "border-box",
                    maxWidth: 620,
                    mx: "auto",
                    pb: 5,
                    pt: { xs: 3.5, sm: 5.5 },
                    px: { xs: 2, sm: 3 },
                    width: "100%",
                }}
            >
                <Box aria-live="polite" role="status" sx={visuallyHidden}>
                    {announcement}
                </Box>
                {!ready && (
                    <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                        <LoadingDots label={t.common.feedback.loading} />
                    </Box>
                )}
                {isFree && (
                    <Typography
                        level="body-sm"
                        sx={{
                            bgcolor: g.warning.subtle,
                            borderRadius: g.radius.lg,
                            color: g.warning.text,
                            mb: 2,
                            px: 2,
                            py: 1.5,
                        }}
                    >
                        {canBuyHere()
                            ? t.settings.connectedApps.connectAi.freePlan
                            : t.app.snackbar.notInPlanInApp}{" "}
                        {canBuyHere() && (
                            <Box
                                component={Link}
                                sx={{ color: "inherit", textDecoration: "underline" }}
                                to="/workspace?settings=planUsage"
                            >
                                {t.settings.tabs.planUsage}
                            </Box>
                        )}
                    </Typography>
                )}
                {/* One mount per step, so each heading takes the focus as it opens. */}
                <Box key={step ?? "entry"}>
                    {step === "where" && (
                        <WhereStep
                            headingRef={focusHeading}
                            onNone={() => go({ step: "look" })}
                            onPick={(picked) => go({ step: "connect", use: picked })}
                            onSkip={() => leave("/workspace")}
                        />
                    )}
                    {step === "connect" && (
                        <ConnectStep
                            app={state?.app ?? null}
                            connected={connected}
                            headingRef={focusHeading}
                            slow={slow}
                            trialEnds={trialEnds}
                            use={use}
                            onBack={() => go({ step: "where" })}
                            onNext={() => go({ step: "job" })}
                            onSkip={() => leave("/workspace")}
                        />
                    )}
                    {step === "job" && (
                        <JobStep
                            headingRef={focusHeading}
                            slow={slow}
                            use={use}
                            work={work}
                            onSkip={() => leave("/workspace")}
                            onWork={(picked) => go({ step: "job", work: picked }, true)}
                        />
                    )}
                    {step === "done" && record && (
                        <DoneStep
                            headingRef={focusHeading}
                            href={recordHref(record)}
                            record={record}
                            onLeave={markFirstStepsLeft}
                        />
                    )}
                    {step === "look" && (
                        <LookStep
                            headingRef={focusHeading}
                            onDemo={() => void openDemo()}
                            onUseClaude={() => go({ step: "where" })}
                            onWrite={writeFirst}
                        />
                    )}
                </Box>
            </Box>
        </Box>
    );
};

export const FirstStepsPage = () => {
    const teamId = localStorage.getItem("teamId");
    const { step } = readFirstStepsPlace(useLocation().search);
    const cameBack = useNavigationType() === "POP";
    // The bare address is a link asking for the pages: whatever was left before starts again.
    useEffect(() => {
        if (step === null) forgetFirstStepsLeft();
    }, [step]);
    // "Back" (or a reload of an old address) after Skip or "Open it".
    if (step !== null && cameBack && firstStepsWereLeft()) {
        return <Navigate to="/workspace" replace />;
    }
    // No workspace yet: the team page makes one (and comes back here).
    if (!teamId) return <Navigate to="/jointeam" replace />;
    return (
        <ColorThemeProvider>
            <CssBaseline />
            <I18nProvider>
                <FirstSteps teamId={teamId} />
            </I18nProvider>
        </ColorThemeProvider>
    );
};

export default FirstStepsPage;
