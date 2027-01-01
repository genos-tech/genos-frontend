import React, { useEffect, useRef, useState } from "react";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import {
    Alert,
    Box,
    Button,
    FormControl,
    FormHelperText,
    FormLabel,
    Input,
    Link,
    List,
    ListItemButton,
    ListItemDecorator,
    Stack,
    Typography,
} from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useLocation, useNavigate } from "react-router-dom";
import { io, Socket } from "socket.io-client";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { SkeletonRows, Spinner } from "../../../components/ui/feedback/Skeleton";
import { LoadingDots } from "../../../components/ui/misc/LoadingIndicator";
import { JoinTeamFormStyles } from "../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../context/authState";
import { useBusyAction } from "../../../hooks/common/useBusyAction";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { useTeamSetupFields } from "../../../hooks/common/useTeamSetupFields";
import { wsJoinTeamHook } from "../../../hooks/common/useWebSocket";
import { useTranslation } from "../../../i18n";
import { ensurePrivateProfile } from "../../../services/privateProfileStore";
import { sendJoinRequest } from "../../../services/sendJoinRequest";
import { purplePalette } from "../../../theme/purplePalette";
import { g, rem } from "../../../theme/tokens";
import { CreateTeamResponse, FindTeamResponse, Team } from "../../../types/admin";
import { clearSignedOutSession } from "../../../utils/clearSignedOutSession";
import { FIRST_STEPS_PATH } from "../../../utils/firstSteps";
import { takeWorkspaceReturn } from "../../../utils/pendingReturn";
import { sleepMilliSeconds } from "../../../utils/sleep";
import { createTeam } from "../services/createTeam";
import { findTeam } from "../services/findTeam";
import { joinTeam } from "../services/joinTeam";
import { loadMyTeams, membershipTeams } from "../services/loadMyTeams";
import { startFirstWorkspace } from "../services/startFirstWorkspace";
import type { TeamCreateFailure } from "../services/teamCreateFailure";
import { acceptInvite, previewInvite } from "../services/teamInvite";
import {
    firstWorkspaceName,
    shouldStartFirstWorkspace,
    takeJustSignedIn,
    teamToOpenAfterSignIn,
} from "../utils/firstWorkspace";
import { LanguageSwitchButton } from "./LanguageSwitchButton";
import { TeamSetupFields } from "./TeamSetupFields";

interface FindTeamFormElements extends HTMLFormControlsCollection {
    teamId: HTMLInputElement;
}
interface FindTeamFormElement extends HTMLFormElement {
    readonly elements: FindTeamFormElements;
}

interface JoinTeamFormElements extends HTMLFormControlsCollection {
    teamName: HTMLInputElement;
}
interface JoinTeamFormElement extends HTMLFormElement {
    readonly elements: JoinTeamFormElements;
}

const base_url = import.meta.env.VITE_API_BASE_URL;

/** The longest the team picker stays hidden behind "Joining team…". */
const INVITE_WAIT_MAX_MS = 15_000;

/** "Back" points the way the page is read from: the other way in a right-to-left language. */
const backArrowSx = { '[dir="rtl"] &': { transform: "scaleX(-1)" } };

type PendingAction = { kind: "team"; teamId: string } | { kind: "create" } | { kind: "signout" };

export const JoinTeam = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    // Someone who came here to choose (leaving a team, joining by id, adding another team) is
    // never given a workspace of their own (MIP-3427). It lives in the history entry, so it
    // survives a reload.
    const choose = (location.state as { choose?: boolean } | null)?.choose === true;
    const [searchTeamMessage, setSearchMessage] = useState<string | null>(null);
    const [moveToTeamErrorMessage, setMoveToTeamErrorMessage] = useState<string | null>(null);
    const [searchTeamErrorMessage, setSearchTeamErrorMessage] = useState<string | null>(null);
    // Where a refused create-team belongs (MIP-1841): the team name, the departments, or the form.
    const [createFailure, setCreateFailure] = useState<TeamCreateFailure | null>(null);
    // The sample data (readiness plan §3.3, default ON) and the departments (MIP-1691): the
    // same two choices the in-app Create New Team modal makes (MIP-1709).
    const setup = useTeamSetupFields();
    const { withStarter, departments, problem } = setup;
    const { accessToken, setAccessToken } = useAuth();
    const [joinedTeams, setJoinedTeams] = useState<Team[]>([]);
    // On from the first paint: after a reload the access token arrives a moment later.
    const [teamsLoading, setTeamsLoading] = useState(
        () => localStorage.getItem("userId") !== null
    );
    // The one action being waited for (MIP-2773). It stays set when the action succeeds,
    // because this page stays up until the next one commits; the ref stops a double click.
    const [pending, setPending] = useState<PendingAction | null>(null);
    const pendingRef = useRef(false);
    // Set by Sign out. An answer that arrives from then on writes nothing to the browser and
    // moves nowhere: the sign-out's clean-up has the last word.
    const signingOutRef = useRef(false);
    // A new person's own workspace is being made (MIP-3427). The team form never shows first.
    const [startingWorkspace, setStartingWorkspace] = useState(false);
    // One request per visit, whatever re-runs the effect (a renewed token, StrictMode). The
    // server makes sure of the rest: one lock per person, so two tabs still make one team.
    const startedRef = useRef(false);
    const runPending = async (action: PendingAction, run: () => Promise<boolean>) => {
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(action);
        let leaving = false;
        try {
            leaving = await run();
        } finally {
            if (!leaving) {
                pendingRef.current = false;
                setPending(null);
            }
        }
    };
    // An invite waiting to be redeemed: the team picker would only be in the way.
    const [redeemingInvite, setRedeemingInvite] = useState(
        () => !!localStorage.getItem("pendingInviteToken")
    );
    // A request that never answers must not keep the picker hidden.
    useEffect(() => {
        if (!redeemingInvite) return;
        const timer = setTimeout(() => setRedeemingInvite(false), INVITE_WAIT_MAX_MS);
        return () => clearTimeout(timer);
    }, [redeemingInvite]);
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const styles = isDark ? JoinTeamFormStyles.dark : JoinTeamFormStyles.light;
    const palette = isDark ? purplePalette.dark : purplePalette.light;

    const ws_url = import.meta.env.VITE_WS_BASE_URL;
    const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
    const socket = (accessToken: string | null): Socket => {
        return io(ws_url, {
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            timeout: 10000,
            withCredentials: true,
            // No `userEmail`: it isn't stored any more (MIP-619). The server
            // only copied it into join-request mentions, which never render
            // it (MIP-732).
            query: {
                teamId: localStorage.getItem("teamId"),
                userId: localStorage.getItem("userId"),
                userName: localStorage.getItem("userName"),
            },
            extraHeaders: {
                Authorization: accessToken || "",
            },
        });
    };

    // True when the app is on its way to the workspace.
    const moveToTeam = async (
        teamId: string,
        teamName: string,
        // Where to go when no Settings link waits; the picker's default is the workspace.
        destination = "/workspace"
    ): Promise<boolean> => {
        const userId: string | null = localStorage.getItem("userId");

        if (userId) {
            const joinTeamRes = await joinTeam(
                accessToken,
                teamId,
                userId,
                setMoveToTeamErrorMessage
            );

            // The page is on its way to the sign-in form.
            if (signingOutRef.current) return true;

            if (joinTeamRes?.refused) {
                setJoinedTeams((prev) => prev.filter((team) => team.teamId !== teamId));
            } else if (joinTeamRes) {
                // Only after the server agreed: a reload goes wherever `teamId` points.
                localStorage.setItem("teamId", teamId);
                localStorage.setItem("teamName", teamName);
                // A Settings link followed before sign-in lands on its tab (MIP-2323).
                navigate(takeWorkspaceReturn() ?? destination);
                return true;
            }
        }
        return false;
    };

    const [foundTeamDetails, setFoundTeamDetails] = useState<Team>();
    const joinRequest = useBusyAction();
    // The team whose join request was not sent; its card says so.
    const [joinRequestFailed, setJoinRequestFailed] = useState<string | null>(null);

    // Another card (or none) starts clean, also while a request is still unanswered.
    const { release: releaseJoinRequest } = joinRequest;
    const shownTeamId = foundTeamDetails?.teamId;
    useEffect(() => {
        setJoinRequestFailed(null);
        releaseJoinRequest();
    }, [shownTeamId, releaseJoinRequest]);

    const getApproveToJoinTeam = async (targetTeamDetails: Team) => {
        const userId: string | null = localStorage.getItem("userId");
        const userName: string | null = localStorage.getItem("userName");
        if (userId && userName && socketInstance !== null) {
            setSearchMessage(null);
            setJoinRequestFailed(null);
            const result = await sendJoinRequest(socketInstance, "join_team_request", {
                joiningTeamId: targetTeamDetails.teamId,
                joiningTeamName: targetTeamDetails.teamName,
            });
            if (result === "failed") {
                setJoinRequestFailed(targetTeamDetails.teamId);
                return;
            }
            setSearchMessage(t.admin.joinTeam.joinRequestSent);
            // Another team may have been searched for while this one was being asked.
            setFoundTeamDetails((shown) =>
                shown?.teamId === targetTeamDetails.teamId ? undefined : shown
            );
        } else {
            console.error("userId is not found in your localStorage");
        }
    };

    const _createTeam = async (teamName: string): Promise<boolean> => {
        const userId: string | null = localStorage.getItem("userId");
        if (userId) {
            setCreateFailure(null);
            const createTeamRes: CreateTeamResponse = await createTeam(
                accessToken,
                teamName,
                userId,
                setCreateFailure,
                withStarter,
                departments
            );
            await sleepMilliSeconds(100);
            if (createTeamRes) {
                return moveToTeam(
                    createTeamRes.teamDetails.teamId,
                    createTeamRes.teamDetails.teamName
                );
            }
        }
        navigate("/jointeam");
        return false;
    };

    const _signOut = async (): Promise<boolean> => {
        signingOutRef.current = true;
        try {
            await fetch(`${base_url}/user/signout/`, {
                method: "POST",
                credentials: "include",
            });
        } catch (error) {
            console.error("Error signing out:", error);
        }
        await clearSignedOutSession();
        setAccessToken(null);
        navigate("/signin");
        return true;
    };

    const [searching, setSearching] = useState(false);
    const getTeamInfo = async (teamId: string) => {
        if (searching) return;
        setSearching(true);
        try {
            await findAndShowTeam(teamId);
        } finally {
            setSearching(false);
        }
    };
    const findAndShowTeam = async (teamId: string) => {
        const findTeamRes: FindTeamResponse = await findTeam(
            accessToken,
            teamId,
            setSearchTeamErrorMessage
        );
        if (findTeamRes.exist === true) {
            if (joinedTeams.some((team) => team.teamId === findTeamRes.teamDetails.teamId)) {
                setSearchTeamErrorMessage(t.admin.joinTeam.alreadyJoined);
            } else {
                setFoundTeamDetails(findTeamRes.teamDetails);
            }
        } else {
            setFoundTeamDetails(undefined);
        }
    };

    // The first workspace of a person with no team (MIP-3427): made without a form, then the
    // first steps open, once (MIP-4187). A link followed before sign-in wins over them.
    // Anything but a made workspace leaves the team page as it always was, with the reason.
    const startWorkspace = async (token: string | null) => {
        const name = firstWorkspaceName(
            localStorage.getItem("userName"),
            t.admin.joinTeam.firstWorkspaceName,
            t.admin.joinTeam.firstWorkspaceFallback
        );
        const result = await startFirstWorkspace(token, name);
        if (result.kind === "created") {
            const leaving = await moveToTeam(
                result.team.teamId,
                result.team.teamName,
                FIRST_STEPS_PATH
            );
            if (leaving) return;
            // Made, but the move failed: show it in the list, never a form that makes a second.
            const userId = localStorage.getItem("userId");
            const loaded = userId ? await loadMyTeams(token, userId) : undefined;
            if (Array.isArray(loaded)) setJoinedTeams(membershipTeams(loaded));
        }
        if (result.kind !== "refused") {
            setCreateFailure({ field: "form", message: t.admin.joinTeam.startFailed });
        }
        setStartingWorkspace(false);
        setTeamsLoading(false);
    };

    // A refusal about the departments goes once they are edited (MIP-1841).
    useEffect(() => {
        setCreateFailure(null);
    }, [setup.departmentsText]);

    useEffect(() => {
        const userId: string | null = localStorage.getItem("userId");
        if (accessToken !== null && userId !== null) {
            (async () => {
                let starting = false;
                try {
                    // `undefined` is a failed load: nothing is known about the person then.
                    const loadedTeams: Team[] | undefined = await loadMyTeams(accessToken, userId);
                    const teams = Array.isArray(loadedTeams) ? membershipTeams(loadedTeams) : null;
                    if (teams) setJoinedTeams(teams);
                    const only = teamToOpenAfterSignIn({
                        teams,
                        hasPendingInvite: !!localStorage.getItem("pendingInviteToken"),
                        choose,
                        justSignedIn: takeJustSignedIn(),
                    });
                    if (only && !signingOutRef.current) {
                        // "Joining team…" with its time limit; a refusal or a failure shows
                        // the page as before.
                        setRedeemingInvite(true);
                        void runPending({ kind: "team", teamId: only.teamId }, () =>
                            moveToTeam(only.teamId, only.teamName)
                        ).finally(() => setRedeemingInvite(false));
                    } else if (
                        !startedRef.current &&
                        !signingOutRef.current &&
                        shouldStartFirstWorkspace({
                            teams,
                            hasPendingInvite: !!localStorage.getItem("pendingInviteToken"),
                            choose,
                        })
                    ) {
                        startedRef.current = true;
                        starting = true;
                        // Before the list stops loading, so the team form is never painted.
                        setStartingWorkspace(true);
                        void startWorkspace(accessToken);
                    }
                } finally {
                    if (!starting) setTeamsLoading(false);
                }
            })();
        }
        // `choose` and `startWorkspace` are read when the list has loaded; the load itself runs
        // when the token changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accessToken]);

    // Consume a pending email invite once we're authenticated. This is the
    // single funnel for ALL invite paths once a user has a token: a person
    // who signed in (password OR OAuth) or just signed up via an invite
    // link lands here, the stashed invite is redeemed, and they're routed
    // into the team. `inviteConsumedRef` guards against a double-accept if
    // the effect re-runs (re-render / StrictMode) before the async clear.
    const inviteConsumedRef = useRef(false);
    // Read inside the redeem effect, which must still run only when the token changes.
    const navigateRef = useLatestRef(navigate);
    const mismatchShortRef = useLatestRef(t.admin.acceptInvite.mismatchShort);
    // Only leaving the page abandons the redeem. A token renewal mid-accept must not:
    // the server has already added the person, and nothing else would finish (MIP-2795).
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    useEffect(() => {
        if (inviteConsumedRef.current) return;
        const token = localStorage.getItem("pendingInviteToken");
        if (!token || !accessToken) return;

        inviteConsumedRef.current = true;
        (async () => {
            let leaving = false;
            try {
                // If the stashed invite is for a different email than the
                // signed-in user — e.g. a previous user on a shared device
                // abandoned an invite — it isn't ours to redeem. Clear it
                // silently: don't redeem or show a mismatch error to someone
                // who never requested an invite. (acceptInvite also enforces the
                // match server-side, so this can't wrongly add anyone either
                // way.) Both addresses are asked for rather than read from
                // storage, which no longer holds either (MIP-619); if either is
                // unknown, the server's check decides.
                //
                // No unmounted check before the accept: a token refresh re-runs
                // this effect, the ref above stops the re-run, so this run is
                // the only one that will redeem the invite.
                const [preview, profile] = await Promise.all([
                    previewInvite(token),
                    ensurePrivateProfile(accessToken),
                ]);
                // Signing out: the invite waits for the next sign-in.
                if (signingOutRef.current) return;
                const pendingEmail = preview.valid ? preview.invited_email.toLowerCase() : "";
                const myEmail = (profile?.userEmail ?? "").toLowerCase();
                if (pendingEmail && myEmail && pendingEmail !== myEmail) {
                    localStorage.removeItem("pendingInviteToken");
                    return;
                }

                const r = await acceptInvite(accessToken, token);
                if (!mountedRef.current || signingOutRef.current) return;
                // Clear on every terminal outcome so a stale token can't leak
                // into a later, unrelated sign-in on this device.
                localStorage.removeItem("pendingInviteToken");
                if (r.ok && r.team_id) {
                    localStorage.setItem("teamId", r.team_id);
                    localStorage.setItem("teamName", r.team_name ?? "");
                    leaving = true;
                    navigateRef.current("/workspace");
                } else if (r.error === "email_mismatch") {
                    setMoveToTeamErrorMessage(mismatchShortRef.current);
                }
                // else: silently fall through to the normal team picker.
            } finally {
                if (!leaving) setRedeemingInvite(false);
            }
        })();
    }, [accessToken, navigateRef, mismatchShortRef]);

    // One socket at a time: a renewed token replaces it and closes the old one.
    const socketFactoryRef = useLatestRef(socket);
    useEffect(() => {
        if (!accessToken) return undefined;
        const instance = socketFactoryRef.current(accessToken);
        setSocketInstance(instance);
        return () => {
            instance?.disconnect();
        };
    }, [accessToken, socketFactoryRef]);

    wsJoinTeamHook({
        socket: socketInstance,
        accessToken: accessToken,
    });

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

    // Without a token there is nothing to redeem it with yet, so nothing to wait for.
    const showInviteWait = redeemingInvite && accessToken !== null;
    // The search and create forms wait until it is known who is here: a new person gets a
    // workspace instead, and never sees an empty form first (MIP-3427).
    const holdForms = startingWorkspace || teamsLoading;

    return (
        <Box
            component="main"
            sx={{
                my: "auto",
                py: 2,
                pb: 5,
                display: "flex",
                flexDirection: "column",
                gap: 3,
                width: { xs: "100%", md: 480 },
                maxWidth: "100%",
                mx: "auto",
                position: "relative",
            }}
        >
            <Box sx={{ position: "absolute", top: 0, right: 0 }}>
                <LanguageSwitchButton color={styles.subtitleColor} />
            </Box>
            {/* Main Title: not while a new person's workspace is made, "Team Management" would be a wrong word for it */}
            {!startingWorkspace && (
                <Typography
                    component="h1"
                    level="h2"
                    textAlign="center"
                    sx={{
                        background: styles.titleGradient,
                        backgroundClip: "text",
                        WebkitBackgroundClip: "text",
                        WebkitTextFillColor: "transparent",
                        fontWeight: 700,
                        letterSpacing: "-0.02em",
                    }}
                >
                    {t.admin.joinTeam.title}
                </Typography>
            )}

            {showInviteWait && (
                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                    <LoadingDots label={t.admin.joinTeam.joiningTeam} />
                </Box>
            )}

            {startingWorkspace && !showInviteWait && (
                <Box
                    data-testid="starting-workspace"
                    sx={{ display: "flex", justifyContent: "center", py: 4 }}
                >
                    <LoadingDots label={t.admin.joinTeam.settingUpWorkspace} />
                </Box>
            )}

            {/* Your Teams Section */}
            {!showInviteWait && !startingWorkspace && (teamsLoading || joinedTeams.length > 0) && (
                <Box
                    sx={{
                        background: styles.cardBg,
                        border: `1px solid ${styles.cardBorder}`,
                        borderRadius: "20px",
                        boxShadow: styles.cardShadow,
                        p: 3,
                        backdropFilter: "blur(12px)",
                    }}
                >
                    {moveToTeamErrorMessage && (
                        <Alert
                            color="danger"
                            sx={{
                                mb: 2,
                                borderRadius: "12px",
                                border: `1px solid ${palette.dangerTintBorder}`,
                            }}
                        >
                            {moveToTeamErrorMessage}
                        </Alert>
                    )}
                    <Stack alignItems="center" direction="row" gap={1.5} sx={{ mb: 2 }}>
                        <Box
                            sx={{
                                width: 36,
                                height: 36,
                                borderRadius: "10px",
                                background: `linear-gradient(135deg, ${styles.accentColor} 0%, ${palette.accentStrong} 100%)`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <GroupsRoundedIcon sx={{ color: "#fff", fontSize: 20 }} />
                        </Box>
                        <Typography
                            level="title-lg"
                            sx={{
                                color: styles.sectionTitleColor,
                                fontWeight: 600,
                            }}
                        >
                            {t.admin.joinTeam.yourTeams}
                        </Typography>
                    </Stack>

                    {teamsLoading && <SkeletonRows count={2} />}

                    <List
                        aria-busy={pending?.kind === "team"}
                        className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                        sx={{
                            maxHeight: 250,
                            overflow: "auto",
                            gap: 1,
                            px: 1,
                            "--List-gap": "8px",
                        }}
                    >
                        {joinedTeams.map((team) => (
                            <AppTooltip key={team.teamId} title={team.teamEmail}>
                                <ListItemButton
                                    disabled={pending !== null}
                                    sx={{
                                        background: styles.listItemBg,
                                        border: `1px solid ${styles.listItemBorder}`,
                                        borderRadius: "12px",
                                        py: 1.5,
                                        px: 2,
                                        transition: "all 0.2s ease",
                                        "&:hover": {
                                            background: styles.listItemHover,
                                            borderColor: styles.accentColor,
                                            transform: "translateX(4px)",
                                        },
                                    }}
                                    onClick={() => {
                                        void runPending(
                                            { kind: "team", teamId: team.teamId },
                                            () => moveToTeam(team.teamId, team.teamName)
                                        );
                                    }}
                                >
                                    <ListItemDecorator>
                                        <Box
                                            sx={{
                                                width: 32,
                                                height: 32,
                                                borderRadius: "8px",
                                                background: `linear-gradient(135deg, rgba(${styles.accentColorRgb}, 0.188) 0%, rgba(${styles.accentColorRgb}, 0.063) 100%)`,
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                mr: 1,
                                            }}
                                        >
                                            <GroupsRoundedIcon
                                                sx={{
                                                    color: styles.accentColor,
                                                    fontSize: 18,
                                                }}
                                            />
                                        </Box>
                                    </ListItemDecorator>
                                    <Typography level="title-md" sx={{ fontWeight: 500 }}>
                                        {team.teamName}
                                    </Typography>
                                    <Box sx={{ ml: "auto", display: "flex", width: 18 }}>
                                        {pending?.kind === "team" &&
                                        pending.teamId === team.teamId ? (
                                            <Spinner />
                                        ) : (
                                            <LoginRoundedIcon
                                                sx={{ color: styles.subtitleColor, fontSize: 18 }}
                                            />
                                        )}
                                    </Box>
                                </ListItemButton>
                            </AppTooltip>
                        ))}
                    </List>
                </Box>
            )}

            {/* Found Team Section */}
            {!showInviteWait && !holdForms && foundTeamDetails !== undefined && (
                <Box
                    sx={{
                        background: styles.cardBg,
                        border: `1px solid ${styles.successBorder}`,
                        borderRadius: "20px",
                        boxShadow: styles.cardShadow,
                        p: 3,
                        backdropFilter: "blur(12px)",
                    }}
                >
                    <Stack alignItems="center" direction="row" gap={1.5} sx={{ mb: 2 }}>
                        <Box
                            sx={{
                                width: 36,
                                height: 36,
                                borderRadius: "10px",
                                background: `linear-gradient(135deg, ${palette.successTint} 0%, ${palette.accentStrong} 100%)`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <GroupsRoundedIcon sx={{ color: "#fff", fontSize: 20 }} />
                        </Box>
                        <Typography
                            level="title-lg"
                            sx={{
                                color: styles.successText,
                                fontWeight: 600,
                            }}
                        >
                            {t.admin.joinTeam.teamFound}
                        </Typography>
                    </Stack>

                    {moveToTeamErrorMessage && (
                        <Alert
                            color="danger"
                            sx={{
                                mb: 2,
                                borderRadius: "12px",
                                border: `1px solid ${palette.dangerTintBorder}`,
                            }}
                        >
                            {moveToTeamErrorMessage}
                        </Alert>
                    )}

                    {joinRequestFailed === foundTeamDetails.teamId && (
                        <Alert
                            color="danger"
                            sx={{
                                mb: 2,
                                borderRadius: "12px",
                                border: `1px solid ${palette.dangerTintBorder}`,
                            }}
                        >
                            {t.common.profileEdit.claimError}
                        </Alert>
                    )}

                    <Box
                        sx={{
                            background: styles.successBg,
                            border: `1px solid ${styles.successBorder}`,
                            borderRadius: "12px",
                            p: 2,
                            mb: 2,
                        }}
                    >
                        <Typography level="title-md" sx={{ fontWeight: 600, mb: 0.5 }}>
                            {foundTeamDetails.teamName}
                        </Typography>
                        <Typography level="body-sm" sx={{ color: styles.subtitleColor }}>
                            {foundTeamDetails.teamEmail}
                        </Typography>
                    </Box>

                    <Stack direction="row" gap={2} justifyContent="center">
                        <Button
                            startDecorator={<ArrowBackRoundedIcon sx={backArrowSx} />}
                            variant="outlined"
                            sx={{
                                borderRadius: "10px",
                                borderColor: styles.secondaryButtonBorder,
                                background: styles.secondaryButtonBg,
                                "&:hover": {
                                    background: styles.secondaryButtonHover,
                                    borderColor: styles.accentColor,
                                },
                            }}
                            onClick={() => setFoundTeamDetails(undefined)}
                        >
                            {t.admin.joinTeam.searchAnother}
                        </Button>
                        <Button
                            loading={joinRequest.busy}
                            startDecorator={<SendRoundedIcon />}
                            onClick={() =>
                                void joinRequest.run(() => getApproveToJoinTeam(foundTeamDetails))
                            }
                        >
                            {t.admin.joinTeam.requestToJoin}
                        </Button>
                    </Stack>
                </Box>
            )}

            {/* Search Team Section */}
            {!showInviteWait && !holdForms && foundTeamDetails === undefined && (
                <Box
                    sx={{
                        background: styles.cardBg,
                        border: `1px solid ${styles.cardBorder}`,
                        borderRadius: "20px",
                        boxShadow: styles.cardShadow,
                        p: 3,
                        backdropFilter: "blur(12px)",
                    }}
                >
                    <Stack alignItems="center" direction="row" gap={1.5} sx={{ mb: 2 }}>
                        <Box
                            sx={{
                                width: 36,
                                height: 36,
                                borderRadius: "10px",
                                background: `linear-gradient(135deg, ${styles.accentColor} 0%, ${palette.accentStrong} 100%)`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <SearchRoundedIcon sx={{ color: "#fff", fontSize: 20 }} />
                        </Box>
                        <Typography
                            level="title-lg"
                            sx={{
                                color: styles.sectionTitleColor,
                                fontWeight: 600,
                            }}
                        >
                            {t.admin.joinTeam.searchByTeamId}
                        </Typography>
                    </Stack>

                    {searchTeamMessage && (
                        <Alert
                            color="success"
                            sx={{
                                mb: 2,
                                borderRadius: "12px",
                                background: styles.successBg,
                                border: `1px solid ${styles.successBorder}`,
                            }}
                        >
                            {searchTeamMessage}
                        </Alert>
                    )}
                    {searchTeamErrorMessage && (
                        <Alert
                            color="danger"
                            sx={{
                                mb: 2,
                                borderRadius: "12px",
                                border: `1px solid ${palette.dangerTintBorder}`,
                            }}
                        >
                            {searchTeamErrorMessage}
                        </Alert>
                    )}

                    <form
                        onSubmit={(event: React.SubmitEvent<FindTeamFormElement>) => {
                            event.preventDefault();
                            const formElements = event.currentTarget.elements;
                            const teamId = formElements.teamId.value;
                            getTeamInfo(teamId);
                        }}
                    >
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
                                {t.admin.joinTeam.teamIdLabel}
                            </FormLabel>
                            <Input
                                name="teamId"
                                placeholder={t.admin.joinTeam.teamIdPlaceholder}
                                sx={inputStyle}
                                type="text"
                                startDecorator={
                                    <SearchRoundedIcon
                                        sx={{ color: styles.accentColor, fontSize: 20 }}
                                    />
                                }
                            />
                        </FormControl>
                        <Button
                            loading={searching}
                            startDecorator={<SearchRoundedIcon />}
                            sx={{ mt: 2 }}
                            type="submit"
                            fullWidth
                        >
                            {t.admin.joinTeam.searchTeam}
                        </Button>
                    </form>
                    {searching && <SkeletonRows count={1} />}
                </Box>
            )}

            {/* Create Team Section: hidden, not unmounted, so what was typed survives. */}
            <Box
                sx={{
                    display: showInviteWait || holdForms ? "none" : undefined,
                    background: styles.cardBg,
                    border: `1px solid ${styles.cardBorder}`,
                    borderRadius: "20px",
                    boxShadow: styles.cardShadow,
                    p: 3,
                    backdropFilter: "blur(12px)",
                }}
            >
                <Stack alignItems="center" direction="row" gap={1.5} sx={{ mb: 2 }}>
                    <Box
                        sx={{
                            width: 36,
                            height: 36,
                            borderRadius: "10px",
                            background: g.accent.solid,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <AddCircleRoundedIcon sx={{ color: "#fff", fontSize: 20 }} />
                    </Box>
                    <Typography
                        level="title-lg"
                        sx={{
                            color: styles.accentColor,
                            fontWeight: 600,
                        }}
                    >
                        {t.admin.joinTeam.createNewTeam}
                    </Typography>
                </Stack>

                {createFailure?.field === "form" && (
                    <Alert
                        color="danger"
                        sx={{
                            mb: 2,
                            borderRadius: "12px",
                            border: `1px solid ${palette.dangerTintBorder}`,
                        }}
                    >
                        {createFailure.message}
                    </Alert>
                )}

                <form
                    aria-busy={pending?.kind === "create"}
                    onSubmit={(event: React.SubmitEvent<JoinTeamFormElement>) => {
                        event.preventDefault();
                        const formElements = event.currentTarget.elements;
                        const teamName = formElements.teamName.value;
                        void runPending({ kind: "create" }, () => _createTeam(teamName));
                    }}
                >
                    <FormControl error={createFailure?.field === "teamName"} required>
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
                            {t.admin.joinTeam.teamNameLabel}
                        </FormLabel>
                        <Input
                            name="teamName"
                            placeholder={t.admin.joinTeam.teamNamePlaceholder}
                            type="text"
                            startDecorator={
                                <GroupsRoundedIcon
                                    sx={{
                                        color: styles.accentColor,
                                        fontSize: 20,
                                    }}
                                />
                            }
                            sx={{
                                ...inputStyle,
                                "&:focus-within": {
                                    borderColor: palette.inputFocusBorder,
                                    boxShadow: palette.inputFocusShadow,
                                },
                            }}
                            onChange={() => {
                                if (createFailure?.field === "teamName") setCreateFailure(null);
                            }}
                        />
                        {createFailure?.field === "teamName" && (
                            <FormHelperText>{createFailure.message}</FormHelperText>
                        )}
                    </FormControl>
                    <TeamSetupFields
                        checkboxColor={styles.labelColor}
                        fields={setup}
                        hintColor={styles.subtitleColor}
                        departmentsError={
                            createFailure?.field === "departments" ? createFailure.message : null
                        }
                        labelSx={{
                            color: styles.labelColor,
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            mb: 0.75,
                        }}
                        textareaSx={{
                            ...inputStyle,
                            "&:focus-within": {
                                borderColor: palette.inputFocusBorder,
                                boxShadow: palette.inputFocusShadow,
                            },
                        }}
                    />
                    <Button
                        disabled={problem !== null || pending !== null}
                        loading={pending?.kind === "create"}
                        loadingPosition="start"
                        startDecorator={<AddCircleRoundedIcon />}
                        sx={{ mt: 2 }}
                        type="submit"
                        fullWidth
                    >
                        {t.admin.joinTeam.createTeam}
                    </Button>
                </form>
            </Box>

            {/* Sign Out */}
            <Typography level="body-sm" sx={{ color: styles.subtitleColor }} textAlign="center">
                <Link
                    component="button"
                    disabled={pending !== null}
                    level="title-sm"
                    type="button"
                    sx={{
                        color: styles.linkColor,
                        fontWeight: 600,
                        transition: "all 0.2s ease",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.5,
                        "&:hover": {
                            color: styles.linkHover,
                        },
                    }}
                    onClick={() => void runPending({ kind: "signout" }, _signOut)}
                >
                    {pending?.kind === "signout" ? (
                        <Spinner size="xs" />
                    ) : (
                        <ArrowBackRoundedIcon sx={{ fontSize: 16, ...backArrowSx }} />
                    )}
                    {t.admin.joinTeam.signOut}
                </Link>
            </Typography>
        </Box>
    );
};
