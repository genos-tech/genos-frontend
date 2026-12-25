import { useCallback, useEffect, useState } from "react";
import { Box, CssBaseline } from "@mui/joy";
import { useLocation, useNavigate } from "react-router-dom";

import { ErrorState } from "../../components/ui/feedback/ErrorState";
import { Spinner } from "../../components/ui/feedback/Skeleton";
import { I18nProvider, useTranslation } from "../../i18n";
import { authApi } from "../../services/api";
import { handOverToken } from "../../services/refreshSession";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import type { Team } from "../../types/admin";
import { loadMyTeams, membershipTeams } from "../admin/services/loadMyTeams";
import { rememberMyself, type MeResponse } from "../admin/services/rememberMyself";
import { askContentFirst, askProjectRowsFirst } from "./askContentFirst";
import { enterWebPart, tellApp, tokenFromApp } from "./webPart";
import { readWebPartAddress, type WebPartAddress } from "./webPartAddress";

/** Signs the page in as the person of the app. Throws when it cannot now. */
const signIn = async (target: WebPartAddress): Promise<void> => {
    const wantedTeam = target.team;
    const token = await tokenFromApp();
    const api = token ? authApi(token) : null;
    if (!token || !api) throw new Error("The app has no access token now");
    // The workspace starts with the same token, and what the screen draws is asked for now.
    handOverToken(token);
    if (wantedTeam) askContentFirst(target, wantedTeam, token);
    const me = (await api.get<MeResponse>("/user/me/")).data;
    const all = ((await loadMyTeams(token, me.id)) ?? []) as Team[];
    const own = membershipTeams(all);
    const wanted = all.find((one) => one.teamId === wantedTeam);
    // As in a browser, what a guest was given is opened from a team of their own.
    const team = !wantedTeam || wanted?.isGuest ? own[0] : wanted;
    if (!team) throw new Error("Not a member of the team");
    rememberMyself(me);
    localStorage.setItem("teamId", team.teamId);
    localStorage.setItem("teamName", team.teamName);
    askProjectRowsFirst(target, team.teamId, me.id, token);
};

/** The workspace starts on the last project opened: here that is the one in the address. */
const openProjectFirst = (address: string) => {
    const projectId = /^\/workspace\/tasks\/project\/([1-9]\d*)/.exec(address)?.[1];
    if (projectId) localStorage.setItem("lastProjectId", projectId);
};

const Entry = () => {
    const { t } = useTranslation();
    const { pathname, search, hash } = useLocation();
    const navigate = useNavigate();
    const [failed, setFailed] = useState(false);

    const enter = useCallback(
        async (isCurrent: () => boolean = () => true) => {
            setFailed(false);
            const target = readWebPartAddress(pathname, search, hash);
            try {
                if (!target) throw new Error("Not a page for the app");
                // Before the sign-in: the project's rows are loaded as the address says.
                openProjectFirst(target.address);
                await signIn(target);
                if (!isCurrent()) return;
                enterWebPart(target.view, target.appBar);
                navigate(target.address, { replace: true });
            } catch (error) {
                console.error("[webPart] could not open:", error);
                if (!isCurrent()) return;
                setFailed(true);
                // The page has something to show: this message.
                tellApp({ type: "ready" });
            }
        },
        [pathname, search, hash, navigate]
    );

    useEffect(() => {
        let current = true;
        void enter(() => current);
        return () => {
            current = false;
        };
    }, [enter]);

    return (
        <Box sx={{ height: "var(--app-vh)", display: "grid", placeItems: "center" }}>
            {failed ? (
                <ErrorState
                    title={t.common.feedback.screenLoadFailed}
                    onRetry={() => void enter()}
                />
            ) : (
                <Spinner />
            )}
        </Box>
    );
};

/**
 * `/app/workspace/...`: where a screen of the Genos phone app opens (MIP-3500). It asks the app
 * for a short-lived access token, writes down who is signed in, and goes on to the page itself.
 */
export default function WebPartEntry() {
    return (
        <ColorThemeProvider>
            <CssBaseline />
            <I18nProvider>
                <Entry />
            </I18nProvider>
        </ColorThemeProvider>
    );
}
