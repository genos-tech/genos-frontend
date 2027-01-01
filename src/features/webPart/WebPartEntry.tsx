import { useCallback, useEffect, useState } from "react";
import { Box, CssBaseline } from "@mui/joy";
import { useLocation, useNavigate } from "react-router-dom";

import { ErrorState } from "../../components/ui/feedback/ErrorState";
import { DEVICE_PREFERENCE_LOCAL_STORAGE_KEYS } from "../../context/authState";
import { ThemePreferenceProvider } from "../../hooks/common/useThemePreference";
import { I18nProvider, useTranslation } from "../../i18n";
import { authApi } from "../../services/api";
import { handOverToken } from "../../services/refreshSession";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import type { Team } from "../../types/admin";
import { loadMyTeams, membershipTeams } from "../admin/services/loadMyTeams";
import { rememberMyself, type MeResponse } from "../admin/services/rememberMyself";
import { UNSAVED_NOTE_BODY_PREFIX } from "../notes/common/services/unsavedNoteBody";
import { UNSAVED_TASK_BODY_PREFIX } from "../tasks/services/unsavedTaskBody";
import { AppWaiting } from "./AppWaiting";
import { askContentFirst, askProjectRowsFirst } from "./askContentFirst";
import { tellCodeFiles } from "./keptCode";
import { preloadWebPartScreens } from "./preloadScreen";
import { putStoredNote, takeStoredNoteAway } from "./storedNote";
import { stopTellingEdits, tellWhenEdited } from "./tellWhenEdited";
import { restoreViewChoices } from "./viewChoices";
import {
    enterWebPart,
    keptVisit,
    startVisit,
    tellApp,
    tokenFromApp,
    WEB_PART_IDLE,
    WEB_PART_MARK,
} from "./webPart";
import { ACCOUNT_PAGE, readWebPartAddress, type WebPartAddress } from "./webPartAddress";

/** Who the view that the app keeps has signed in as (MIP-3847). */
let signedIn: {
    wanted: string | null;
    teamId: string;
    teamName: string;
    userId: string;
} | null = null;

const rememberTeam = ({ teamId, teamName }: { teamId: string; teamName: string }) => {
    localStorage.setItem("teamId", teamId);
    localStorage.setItem("teamName", teamName);
};

/** Who is signed in, as `rememberMyself` and `rememberTeam` write it, and this view's device id. */
const WHO_KEYS = [
    "isSigningIn",
    "userId",
    "userName",
    "teamId",
    "teamName",
    "tsJoined",
    "role",
    "isOfflineForced",
    "locationShared",
    "customStatus",
    "customStatusExpiry",
    "avatarImgPath",
    "genos.deviceId",
];

/** Typed text whose save failed, by task or note: the next opening saves it if it still can. */
const UNSAVED_PREFIXES = [UNSAVED_TASK_BODY_PREFIX, UNSAVED_NOTE_BODY_PREFIX];

/**
 * A kept view starts each page from the storage of a new one, as every screen had before: what the
 * page before wrote there, such as its open note tabs, would be drawn first. Who is signed in, the
 * choices of the device, such as the language, and text that is still to be saved stay.
 */
const freshStorage = (): void => {
    const visit = keptVisit();
    if (visit === null) return;
    const unsaved = Object.keys(localStorage).filter((key) =>
        UNSAVED_PREFIXES.some((prefix) => key.startsWith(prefix))
    );
    const stay = [...WHO_KEYS, ...DEVICE_PREFERENCE_LOCAL_STORAGE_KEYS, ...unsaved].map(
        (key) => [key, localStorage.getItem(key)] as const
    );
    localStorage.clear();
    for (const [key, value] of stay) if (value !== null) localStorage.setItem(key, value);
    // The mark stays: without it, late work of the page before would take itself for a browser's.
    const part = sessionStorage.getItem(WEB_PART_MARK);
    sessionStorage.clear();
    if (part !== null) sessionStorage.setItem(WEB_PART_MARK, part);
    startVisit(visit);
};

/** Signs the page in as the person of the app. Throws when it cannot now. */
const signIn = async (wantedTeam: string | null, target?: WebPartAddress): Promise<void> => {
    // A kept view asks once: the app builds a new one for another person, team or language.
    const known = signedIn;
    if (keptVisit() !== null && known && known.wanted === wantedTeam) {
        rememberTeam(known);
        if (!target) return;
        // The workspace would ask the app for a token next: asked here, what the screen draws can
        // be on its way while the workspace starts. Without one it starts as it always did.
        const token = await tokenFromApp();
        if (!token) return;
        handOverToken(token);
        askContentFirst(target, known.teamId, token);
        askProjectRowsFirst(target, known.teamId, known.userId, token);
        return;
    }
    const token = await tokenFromApp();
    const api = token ? authApi(token) : null;
    if (!token || !api) throw new Error("The app has no access token now");
    // The workspace starts with the same token, and what the screen draws is asked for now.
    handOverToken(token);
    if (target && wantedTeam) askContentFirst(target, wantedTeam, token);
    const me = (await api.get<MeResponse>("/user/me/")).data;
    const all = ((await loadMyTeams(token, me.id)) ?? []) as Team[];
    const own = membershipTeams(all);
    const wanted = all.find((one) => one.teamId === wantedTeam);
    // As in a browser, what a guest was given is opened from a team of their own.
    const team = !wantedTeam || wanted?.isGuest ? own[0] : wanted;
    // The account's own page is for who is in no team too.
    if (!team && target?.address.split("?")[0] !== ACCOUNT_PAGE) {
        throw new Error("Not a member of the team");
    }
    rememberMyself(me);
    if (!team) return;
    rememberTeam(team);
    signedIn = {
        wanted: wantedTeam,
        teamId: team.teamId,
        teamName: team.teamName,
        userId: me.id,
    };
    if (target) askProjectRowsFirst(target, team.teamId, me.id, token);
};

const isNotePage = (target: WebPartAddress): boolean =>
    target.address.startsWith("/workspace/notes/");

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
            // The copy of the note before goes with its page.
            takeStoredNoteAway();
            stopTellingEdits();
            try {
                // Here the page before is gone, with all that it writes as it goes.
                freshStorage();
                // A kept view with no screen: ready for the next one, and showing nothing.
                if (pathname === WEB_PART_IDLE) {
                    await signIn(new URLSearchParams(search).get("team"));
                    void Promise.resolve(preloadWebPartScreens()).then(tellCodeFiles);
                    return;
                }
                if (!target) throw new Error("Not a page for the app");
                // A note the phone keeps is drawn from there while the page loads (MIP-4015).
                if (isNotePage(target)) {
                    putStoredNote();
                    tellWhenEdited();
                }
                await signIn(target.team, target);
                if (!isCurrent()) return;
                enterWebPart(target.view, target.appBar);
                openProjectFirst(target.address);
                restoreViewChoices();
                navigate(target.address, { replace: true });
            } catch (error) {
                console.error("[webPart] could not open:", error);
                if (!isCurrent()) return;
                takeStoredNoteAway();
                setFailed(true);
                if (target && isNotePage(target)) tellApp({ type: "load-failed" });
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
                <AppWaiting />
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
            {/* Light or dark, as the phone: the workspace brings its own only once it opens. */}
            <ThemePreferenceProvider>
                <CssBaseline />
                <I18nProvider>
                    <Entry />
                </I18nProvider>
            </ThemePreferenceProvider>
        </ColorThemeProvider>
    );
}
