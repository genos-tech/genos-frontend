import { useEffect, useState } from "react";
import { Box } from "@mui/joy";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { LoadingDots } from "../../components/ui/misc/LoadingIndicator";
import { useAuth } from "../../context/authState";
import { useTranslation } from "../../i18n";
import { resolveLoggedInLandingPath } from "../../utils/lastWorkspacePath";
import { rememberReturn } from "../../utils/pendingReturn";
import {
    readSettingsParam,
    resolveSettingsTab,
    SETTINGS_PARAM,
} from "../../utils/settingsDeepLink";
import { asSkillsList, SKILLS_LIST_PARAM } from "../genos/skills/openSkillsList";

// Shown for the one commit before the guard decides. The dots stay invisible for their first
// 150 ms, so a normal navigation paints nothing instead of an unstyled line of text (MIP-2773).
const GuardLoading = () => {
    const { t } = useTranslation();
    return (
        <Box sx={{ display: "flex", justifyContent: "center", my: "auto", py: 4 }}>
            <LoadingDots label={t.common.feedback.loading} />
        </Box>
    );
};

export const AuthGuard = () => {
    const { accessToken, signedOutElsewhere } = useAuth();
    const { pathname, search } = useLocation();
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(false);
    }, [accessToken]);

    const isSignedIn = localStorage.getItem("isSigningIn") === "yes";
    // Another tab signed this one out, and somebody has signed in there since. This page holds
    // nothing of the new session, so it starts again (MIP-3664).
    const isStale = isSignedIn && signedOutElsewhere === true;
    useEffect(() => {
        if (isStale) window.location.reload();
    }, [isStale]);

    if (loading || isStale) return <GuardLoading />;

    if (isSignedIn) return <Outlet />;
    // A signed-out visit to a Settings link keeps its tab through sign-in (MIP-2323).
    const settings = readSettingsParam(search);
    if (pathname.startsWith("/workspace") && settings !== null) {
        const list = asSkillsList(new URLSearchParams(search).get(SKILLS_LIST_PARAM));
        const skills = list ? `&${SKILLS_LIST_PARAM}=${list}` : "";
        rememberReturn(`/workspace?${SETTINGS_PARAM}=${resolveSettingsTab(settings)}${skills}`);
    }
    return <Navigate to="/signin" />;
};

export const GuestGuard = () => {
    const { accessToken } = useAuth();
    const { pathname } = useLocation();
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(false);
    }, [accessToken]);

    if (loading) return <GuardLoading />;

    // Still signed in → restore last workspace page (or Genos home).
    // No team yet → /jointeam so they can pick/create one. Signed out
    // or expired session → show the guest route (signin/signup).
    // A form that has just signed the person in may already have sent the browser on (back to
    // the AI-app consent page, say) while the router still renders the old address. Redirecting
    // from there would replace where it went.
    return localStorage.getItem("isSigningIn") === "yes" &&
        window.location.pathname === pathname ? (
        <Navigate to={resolveLoggedInLandingPath()} replace />
    ) : (
        <Outlet />
    );
};
