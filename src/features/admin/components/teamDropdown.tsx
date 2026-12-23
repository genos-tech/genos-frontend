import { useState } from "react";
import GroupAddRoundedIcon from "@mui/icons-material/GroupAddRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { Box, Dropdown, IconButton, MenuButton, Typography } from "@mui/joy";
import { useNavigate } from "react-router-dom";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { BaseAvatar } from "../../../components/ui/avatars/BaseAvatar";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { ModalLoadingFallback } from "../../../components/ui/modal/ModalLoadingFallback";
import {
    MenuDivider,
    MenuGroupLabel,
    MenuRow,
    MenuSurface,
} from "../../../components/ui/MoreMenu";
import { PROFILE_MODAL_Z_INDEX } from "../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../context/authState";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../i18n";
import { focusRing, g } from "../../../theme/tokens";
import { Team, TeamProfileProps, UserProps } from "../../../types/admin";
import { buildAvatarSrc } from "../../../utils/avatarSrc";
import { useTeamProfileFetch } from "../hooks/useTeamProfileFetch";
import { loadMyTeams, membershipTeams } from "../services/loadMyTeams";
import { switchTeam } from "../services/switchTeam";
import { cachedTeamList, rememberTeamList } from "../services/teamListCache";
import { TeamProfileDialog } from "./modals/teamProfileDialog";

type TeamDropdownProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    setAvatarUserId: (value: string) => void;
    setOpenUserProfile: (value: boolean) => void;
};

export const TeamDropdown = (props: TeamDropdownProps) => {
    const {
        myself,
        setMyself,
        useTEM,
        socket,
        useCM,
        useUISM,
        setAvatarUserId,
        setOpenUserProfile,
    } = props;
    const { accessToken } = useAuth();
    // null until a list has been read: that is a different thing from "no teams".
    const [teams, setTeams] = useState<Team[] | null>(() => cachedTeamList(myself.userId));
    const [listFailed, setListFailed] = useState(false);
    const [teamProfile, setTeamProfile] = useState<TeamProfileProps | null>(null);
    const [openModalTeamProfile, setOpenModalTeamProfile] = useState<boolean>(false);
    const { t } = useTranslation();
    const navigate = useNavigate();
    const teamName = (useTEM.currentTeam.teamName || myself.teamName || "").trim();

    // The teams are read each time the menu opens. The Dropdown, not this component, owns
    // open / close: it moves focus into the menu, closes it on Escape, on a click away and on
    // an item (an `anchorEl` held here left focus on the button, so the Arrow keys did nothing
    // and Escape did not close it: MIP-1202).
    const handleOpenChange = (_event: unknown, open: boolean) => {
        if (!open || accessToken === null) return;
        setListFailed(false);
        (async () => {
            const loaded: Team[] | undefined = await loadMyTeams(accessToken, myself.userId);
            if (!loaded) {
                setListFailed(true);
                return;
            }
            const next = membershipTeams(loaded);
            rememberTeamList(myself.userId, next);
            setTeams(next);
        })();
    };

    const handleClicked = (team: Team) => {
        void switchTeam({
            accessToken,
            myself,
            setMyself,
            teamId: team.teamId,
            teamName: team.teamName,
            onRefused: () => {
                const next = (teams ?? []).filter((entry) => entry.teamId !== team.teamId);
                rememberTeamList(myself.userId, next);
                setTeams(next);
            },
        });
    };

    const profileFetch = useTeamProfileFetch(
        accessToken,
        myself.userId,
        myself.teamId,
        (found) => {
            setTeamProfile(found);
            setOpenModalTeamProfile(true);
        }
    );

    return (
        <Box sx={{ display: "flex", alignItems: "center" }}>
            {profileFetch.loading && (
                <ModalLoadingFallback
                    size="profile"
                    zIndex={PROFILE_MODAL_Z_INDEX}
                    fullScreenOnMobile
                    onClose={profileFetch.cancel}
                />
            )}
            {teamProfile && (
                <TeamProfileDialog.Component
                    myself={myself}
                    openModalTeamProfile={openModalTeamProfile}
                    setAvatarUserId={setAvatarUserId}
                    setMyself={setMyself}
                    setOpenModalTeamProfile={setOpenModalTeamProfile}
                    setOpenUserProfile={setOpenUserProfile}
                    setTeamProfile={setTeamProfile}
                    socket={socket}
                    teamProfile={teamProfile}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}

            <Dropdown onOpenChange={handleOpenChange}>
                <AppTooltip
                    placement="right-start"
                    size="sm"
                    title={t.admin.teamDropdown.openMenu}
                >
                    <MenuButton
                        aria-label={t.admin.teamDropdown.openMenu}
                        slots={{ root: IconButton }}
                        slotProps={{
                            root: {
                                variant: "plain",
                                color: "neutral",
                                sx: {
                                    p: 0.5,
                                    borderRadius: g.radius.md,
                                    // The tile is the button's whole look: no glow, no scale. Hover is the
                                    // shared tint; the keyboard ring is the app's.
                                    "&:focus-visible": focusRing,
                                },
                            },
                        }}
                    >
                        {/* The team's picture, else its first letter, else a team icon: the tile is
                            never blank (it was, when the session had no team name in storage). */}
                        <BaseAvatar
                            name={teamName || undefined}
                            shape="rounded"
                            size="lg"
                            src={buildAvatarSrc(useTEM.currentTeam.teamImgPath)}
                            tone="accent"
                            variant="soft"
                        >
                            {teamName ? undefined : <GroupsRoundedIcon />}
                        </BaseAvatar>
                    </MenuButton>
                </AppTooltip>

                <MenuSurface sx={{ maxHeight: "350px", minWidth: 240 }} zIndex={10001}>
                    <MenuGroupLabel>{t.admin.teamDropdown.management}</MenuGroupLabel>

                    {/* Show Team Profile */}
                    <MenuRow
                        icon={<VisibilityRoundedIcon />}
                        onClick={() => void profileFetch.open()}
                    >
                        {t.admin.teamDropdown.showTeamProfile}
                    </MenuRow>

                    {/* The team page: join a colleague's team by its id, or add another (MIP-3427). */}
                    <MenuRow
                        icon={<GroupAddRoundedIcon />}
                        onClick={() => navigate("/jointeam", { state: { choose: true } })}
                    >
                        {t.admin.teamDropdown.joinOrCreate}
                    </MenuRow>

                    <MenuDivider />

                    <MenuGroupLabel>
                        <Box sx={{ alignItems: "center", display: "flex", gap: 0.75 }}>
                            <GroupsRoundedIcon sx={{ fontSize: 12 }} />
                            {teams
                                ? fmt(t.admin.teamDropdown.yourTeams, { count: teams.length })
                                : t.admin.joinTeam.yourTeams}
                        </Box>
                    </MenuGroupLabel>

                    {/* Team List */}
                    {teams === null && !listFailed && <SkeletonRows count={2} />}
                    {teams?.map((team) => {
                        const isCurrentTeam = team.teamId === myself.teamId;
                        return (
                            <MenuRow
                                key={team.teamName}
                                icon={isCurrentTeam ? undefined : <OpenInNewRoundedIcon />}
                                selected={isCurrentTeam}
                                onClick={() => handleClicked(team)}
                            >
                                <Box
                                    sx={{ display: "flex", flexDirection: "column", minWidth: 0 }}
                                >
                                    {team.teamName}
                                    {isCurrentTeam && (
                                        <Typography level="body-xs" sx={{ color: g.success.text }}>
                                            {t.admin.teamDropdown.currentTeam}
                                        </Typography>
                                    )}
                                </Box>
                            </MenuRow>
                        );
                    })}
                </MenuSurface>
            </Dropdown>
        </Box>
    );
};
