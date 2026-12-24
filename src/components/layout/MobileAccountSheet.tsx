import { ReactNode, useEffect, useMemo, useState } from "react";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { Box, Button, Divider, Drawer, ModalClose, Sheet, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useAuth } from "../../context/authState";
import { TeamProfileDialog } from "../../features/admin/components/modals/teamProfileDialog";
import { UserProfile } from "../../features/admin/components/modals/userProfileDialog";
import { loadMyTeams, membershipTeams } from "../../features/admin/services/loadMyTeams";
import { switchTeam } from "../../features/admin/services/switchTeam";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useThemePreference } from "../../hooks/common/themePreferenceContext";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { useSignOut } from "../../hooks/common/useSignOut";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import { Team, TeamProfileProps, UserProps } from "../../types/admin";
import { UserAvatar } from "../ui/avatars/UserAvatar";
import { ConfirmDialog } from "../ui/modal/ConfirmDialog";
import { plainButtonSx } from "../ui/plainButtonStyles";
import { LazySettingsModal } from "./LazySettingsModal";
import { useOpenSettingsRequest } from "./settingsEvents";
import type { SettingsTabKey } from "./SettingsModal";

type MobileAccountSheetProps = {
    open: boolean;
    onClose: () => void;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    // The rail's History button, which the phone has no other way to reach (MIP-1277); it
    // closes this sheet first. (To-Do is a tab of the bottom bar: MIP-1687.)
    onOpenHistory: () => void;
};

const RowButton = ({
    icon,
    label,
    detail,
    danger,
    disabled,
    onClick,
}: {
    icon: ReactNode;
    label: string;
    detail?: string;
    danger?: boolean;
    disabled?: boolean;
    onClick: () => void;
}) => (
    <Button
        color={danger ? "danger" : "neutral"}
        disabled={disabled}
        size="lg"
        startDecorator={icon}
        variant="plain"
        endDecorator={
            detail ? (
                <Typography level="body-sm" sx={{ color: g.text.tertiary }}>
                    {detail}
                </Typography>
            ) : undefined
        }
        sx={{
            justifyContent: "flex-start",
            fontWeight: 500,
            // 48px is the comfortable one-handed tap target; the desktop
            // sidebar's 32px icon buttons are too small for touch.
            minHeight: 48,
            "& .MuiButton-endDecorator": { marginInlineStart: "auto" },
        }}
        onClick={onClick}
    >
        {label}
    </Button>
);

/**
 * The "More" sheet for mobile.
 *
 * Everything in here lives only in the desktop sidebar, which renders
 * `null` below 900px — so before this existed a phone user had no way to
 * reach To-Do, History, settings, notification preferences, the theme
 * toggle, their team list, or sign-out. Opened from the BottomTabBar's
 * More tab.
 */
export const MobileAccountSheet = (props: MobileAccountSheetProps) => {
    const { open, onClose, myself, setMyself, socket, useCM, useTEM, useUISM } = props;
    const { onOpenHistory } = props;
    const { accessToken } = useAuth();
    const { mode } = useColorScheme();
    const { setPreference } = useThemePreference();
    const { t } = useTranslation();
    const signOut = useSignOut();
    const isMobile = useIsMobile();

    // `getMyTeams` answers with full team profiles (roster, owner, created
    // date), which is everything both the switcher and the team-profile
    // modal need — so it is fetched once and kept whole here rather than
    // narrowed on arrival and re-fetched for the modal the way the desktop
    // dropdown does it.
    const [myTeams, setMyTeams] = useState<TeamProfileProps[]>([]);
    const [teamsOpen, setTeamsOpen] = useState(false);
    const [teamProfile, setTeamProfile] = useState<TeamProfileProps | null>(null);
    const [teamProfileOpen, setTeamProfileOpen] = useState(false);
    // Opening a member (or the owner) from inside the team profile. The
    // desktop sidebar owns the same pair for the same reason: the profile
    // modal only reports which user was tapped, it doesn't show them.
    const [avatarUserId, setAvatarUserId] = useState<string | undefined>(undefined);
    const [userProfileOpen, setUserProfileOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState<SettingsTabKey | undefined>(undefined);
    // SettingsModal fires listConnections/listCalendars from mount effects
    // that don't check `open`, so mounting it eagerly would cost every
    // session those requests even if Settings is never opened. Mount on
    // first open, then keep it mounted so closing still animates.
    const [settingsMounted, setSettingsMounted] = useState(false);
    // A request to open Settings on a tab (MIP-1613: Connect Claude → Developer).
    useOpenSettingsRequest((tab) => {
        setSettingsMounted(true);
        setSettingsTab(tab as SettingsTabKey | undefined);
        setSettingsOpen(true);
    });
    const [signOutOpen, setSignOutOpen] = useState(false);
    const [signOutBusy, setSignOutBusy] = useState(false);

    const isDark = mode === "dark";

    // Load the team list lazily — only once the sheet is actually opened,
    // so the tab bar's presence doesn't cost a request on every session.
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!open || !getToken()) return;
        let cancelled = false;
        (async () => {
            try {
                const loaded: TeamProfileProps[] = await loadMyTeams(getToken(), myself.userId);
                if (!cancelled) setMyTeams(loaded ?? []);
            } catch {
                // Non-fatal: the team row just shows the current team only.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [open, getToken, sessionKey, myself.userId]);

    // The team profile's code is fetched with the sheet that offers it.
    useEffect(() => {
        if (open) void TeamProfileDialog.preload();
    }, [open]);

    // Host-team shells arrive here too (a chat or folder another
    // organization shared with us). They aren't teams you can switch into.
    const switchableTeams = useMemo(() => membershipTeams(myTeams), [myTeams]);
    const currentTeamProfile = useMemo(
        () => myTeams.find((team) => team.teamId === myself.teamId) ?? null,
        [myTeams, myself.teamId]
    );

    const handleSwitchTeam = (team: Team) => {
        void switchTeam({
            accessToken,
            myself,
            setMyself,
            teamId: team.teamId,
            teamName: team.teamName,
            onRefused: () =>
                setMyTeams((prev) => prev.filter((entry) => entry.teamId !== team.teamId)),
        });
        setTeamsOpen(false);
        onClose();
    };

    // Desktop reaches all of this through the sidebar, which owns its own
    // SettingsModal — bailing here keeps that from being mounted twice.
    if (!isMobile) return null;

    return (
        <>
            <Drawer
                anchor="bottom"
                open={open}
                slotProps={{
                    content: {
                        sx: {
                            borderTopLeftRadius: g.radius.lg,
                            borderTopRightRadius: g.radius.lg,
                            height: "auto",
                            // Clear the home-indicator strip on iPhones.
                            pb: "env(safe-area-inset-bottom, 0px)",
                        },
                    },
                }}
                onClose={onClose}
            >
                <Box sx={{ p: 2 }}>
                    <Stack alignItems="center" direction="row" spacing={1.5} sx={{ mb: 1 }}>
                        <UserAvatar size={44} userId={myself.userId} showNameAndEmail />
                        <ModalClose sx={{ position: "static", ml: "auto" }} />
                    </Stack>

                    <Divider sx={{ my: 1 }} />

                    <Stack spacing={0.5}>
                        {/* History, as the rail's second action button. To-Do, its first, is a tab of the
                            bottom bar on a phone (MIP-1687), so it is not repeated here. It opens
                            over the current page, so this sheet closes first. */}
                        <RowButton
                            icon={<HistoryRoundedIcon />}
                            label={t.sidebar.actions.history}
                            onClick={() => {
                                onClose();
                                onOpenHistory();
                            }}
                        />
                        <Divider sx={{ my: 0.5 }} />
                        {/* Same label and order as the desktop team
                            dropdown, which opens this modal from the row
                            above its team list. Disabled until the fetch
                            above lands — there is no profile to show yet,
                            and a tap that silently does nothing reads as a
                            broken button. */}
                        <RowButton
                            disabled={!currentTeamProfile}
                            icon={<VisibilityRoundedIcon />}
                            label={t.admin.teamDropdown.showTeamProfile}
                            onClick={() => {
                                setTeamProfile(currentTeamProfile);
                                setTeamProfileOpen(true);
                                // The profile is full-screen on mobile, so
                                // the sheet underneath is invisible anyway;
                                // closing it means one back-tap returns to
                                // the workspace rather than to this menu.
                                onClose();
                            }}
                        />
                        <RowButton
                            detail={myself.teamName}
                            icon={<GroupsRoundedIcon />}
                            label={t.layout.mobileAccount.switchTeam}
                            onClick={() => setTeamsOpen(true)}
                        />
                        <RowButton
                            icon={isDark ? <LightModeRoundedIcon /> : <DarkModeRoundedIcon />}
                            label={
                                isDark
                                    ? t.layout.mobileAccount.lightMode
                                    : t.layout.mobileAccount.darkMode
                            }
                            onClick={() => setPreference(isDark ? "light" : "dark")}
                        />
                        <RowButton
                            icon={<SettingsRoundedIcon />}
                            label={t.layout.mobileAccount.settings}
                            onClick={() => {
                                setSettingsMounted(true);
                                setSettingsOpen(true);
                            }}
                        />
                        <Divider sx={{ my: 0.5 }} />
                        <RowButton
                            icon={<LogoutRoundedIcon />}
                            label={t.layout.mobileAccount.signOut}
                            danger
                            onClick={() => setSignOutOpen(true)}
                        />
                    </Stack>
                </Box>
            </Drawer>

            {/* Team picker — a second sheet rather than an inline expander so
                a long team list can't push sign-out off-screen. */}
            <Drawer
                anchor="bottom"
                open={teamsOpen}
                slotProps={{
                    content: {
                        sx: {
                            borderTopLeftRadius: g.radius.lg,
                            borderTopRightRadius: g.radius.lg,
                            height: "auto",
                            maxHeight: "70dvh",
                            pb: "env(safe-area-inset-bottom, 0px)",
                        },
                    },
                }}
                onClose={() => setTeamsOpen(false)}
            >
                <Box sx={{ p: 2, overflowY: "auto" }}>
                    <Stack alignItems="center" direction="row" sx={{ mb: 1 }}>
                        <Typography level="title-md">
                            {t.layout.mobileAccount.switchTeam}
                        </Typography>
                        <ModalClose sx={{ position: "static", ml: "auto" }} />
                    </Stack>
                    <Divider sx={{ mb: 1 }} />
                    <Stack spacing={0.5}>
                        {switchableTeams.map((team) => {
                            const isCurrent = team.teamId === myself.teamId;
                            return (
                                <Sheet
                                    key={team.teamId}
                                    aria-current={isCurrent ? "true" : undefined}
                                    aria-disabled={isCurrent || undefined}
                                    component="button"
                                    type="button"
                                    variant={isCurrent ? "soft" : "plain"}
                                    sx={[
                                        plainButtonSx,
                                        {
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 1,
                                            minHeight: 48,
                                            px: 1.5,
                                            width: "100%",
                                            borderRadius: "md",
                                            cursor: isCurrent ? "default" : "pointer",
                                            "&:active": { opacity: 0.7 },
                                        },
                                    ]}
                                    onClick={() => !isCurrent && handleSwitchTeam(team)}
                                >
                                    <Typography level="body-md" sx={{ flex: 1, minWidth: 0 }}>
                                        {team.teamName}
                                    </Typography>
                                    {isCurrent && (
                                        <CheckCircleRoundedIcon
                                            sx={{ fontSize: 18, color: g.accent.text }}
                                        />
                                    )}
                                </Sheet>
                            );
                        })}
                    </Stack>
                </Box>
            </Drawer>

            {teamProfile && (
                <TeamProfileDialog.Component
                    myself={myself}
                    openModalTeamProfile={teamProfileOpen}
                    setAvatarUserId={setAvatarUserId}
                    setMyself={setMyself}
                    setOpenModalTeamProfile={setTeamProfileOpen}
                    setOpenUserProfile={setUserProfileOpen}
                    setTeamProfile={setTeamProfile}
                    socket={socket}
                    teamProfile={teamProfile}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}

            {avatarUserId && (
                <UserProfile
                    isYou={false}
                    myself={myself}
                    openUserProfile={userProfileOpen}
                    setMyself={setMyself}
                    setOpenUserProfile={setUserProfileOpen}
                    socket={socket}
                    useCM={useCM}
                    user={useTEM.teamMemberProfiles[avatarUserId]}
                    useUISM={useUISM}
                />
            )}

            {settingsMounted && (
                <LazySettingsModal
                    initialTab={settingsTab}
                    myself={myself}
                    open={settingsOpen}
                    setMyself={setMyself}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                    onClose={() => {
                        setSettingsOpen(false);
                        setSettingsTab(undefined);
                    }}
                />
            )}

            {/* Mirrors the sidebar's confirm: sign-out clears local storage,
                drafts, and history, so it must never be a single stray tap. */}
            <ConfirmDialog
                busy={signOutBusy}
                cancelLabel={t.sidebar.signOutConfirm.cancel}
                confirmLabel={t.sidebar.signOutConfirm.confirm}
                description={t.sidebar.signOutConfirm.body}
                open={signOutOpen}
                title={t.sidebar.signOutConfirm.title}
                destructive
                onClose={() => setSignOutOpen(false)}
                onConfirm={async () => {
                    setSignOutBusy(true);
                    try {
                        await signOut();
                    } finally {
                        setSignOutBusy(false);
                        setSignOutOpen(false);
                    }
                }}
            />
        </>
    );
};
