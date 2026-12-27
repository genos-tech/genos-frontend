import { useMemo, useRef, useState } from "react";
import AssignmentIcon from "@mui/icons-material/Assignment";
import EditIcon from "@mui/icons-material/Edit";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import {
    Box,
    Button,
    Card,
    FormControl,
    FormLabel,
    IconButton,
    Input,
    ListItemButton,
    Stack,
    Typography,
} from "@mui/joy";
import { useNavigate } from "react-router-dom";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { BaseAvatar } from "../../../../components/ui/avatars/BaseAvatar";
import { CopyIconButton } from "../../../../components/ui/CopyIconButton";
import { FileSizeRejectionSnackbar } from "../../../../components/ui/feedback/FileSizeRejectionSnackbar";
import { ImageUploading } from "../../../../components/ui/feedback/ImageUploading";
import { useFileSizeGuard } from "../../../../components/ui/feedback/useFileSizeGuard";
import { useImageUpload } from "../../../../components/ui/feedback/useImageUpload";
import { SearchField } from "../../../../components/ui/fields/SearchField";
import { MemberRoleControl } from "../../../../components/ui/memberRoles/MemberRoleControl";
import { useMemberRemoval } from "../../../../components/ui/memberRoles/useMemberRemoval";
import { ModalLeaveConfirm } from "../../../../components/ui/misc/ModalLeaveConfirm";
import { ModalTransferOwner } from "../../../../components/ui/misc/ModalTransferOwner";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { PROFILE_MODAL_Z_INDEX } from "../../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { noRoomError } from "../../../../services/uploadRoomText";
import { g, rem } from "../../../../theme/tokens";
import { TeamProfileProps, UserProps } from "../../../../types/admin";
import { buildAvatarSrc } from "../../../../utils/avatarSrc";
import { extractYYYYMMDD } from "../../../../utils/dateUtils";
import { canManageMembers, MemberRole, resolveMyRole } from "../../../../utils/memberRoles";
import { withoutDeletedUsers } from "../../../../utils/teamRoster";
import { forgetTeam } from "../../services/departedTeam";
import { leaveTeam } from "../../services/leaveTeam";
import { loadOpenWork, removeMember } from "../../services/removeMember";
import { setTeamMemberRole } from "../../services/setTeamMemberRole";
import { updateTeamProfile } from "../../services/updateTeamProfile";
import { ConnectedTeamsPanel } from "../team/ConnectedTeamsPanel";
import { ModalRequestOwnership } from "../team/ModalRequestOwnership";
import { SampleDataPanel } from "../team/SampleDataPanel";
import { SlackImportPanel } from "../team/SlackImportPanel";
import { TeamOwnershipClaimPanel } from "../team/TeamOwnershipClaimPanel";
import { useOwnershipClaim } from "../team/useOwnershipClaim";
import { useTeamConnections } from "../team/useTeamConnections";
import { ModalInviteMembers } from "./ModalInviteMembers";
import { PendingInvitesSection } from "./PendingInvitesSection";

const base_url = import.meta.env.VITE_API_BASE_URL;

type ModalTeamProfileProps = {
    socket: Socket | null;
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    teamProfile: TeamProfileProps;
    setTeamProfile: (value: TeamProfileProps | null) => void;
    openModalTeamProfile: boolean;
    setOpenModalTeamProfile: (value: boolean) => void;
    setAvatarUserId: (value: string) => void;
    setOpenUserProfile: (value: boolean) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};
export const ModalTeamProfile = (props: ModalTeamProfileProps) => {
    const {
        socket,
        useTEM,
        myself,
        setMyself,
        teamProfile,
        setTeamProfile,
        openModalTeamProfile,
        setOpenModalTeamProfile,
        setAvatarUserId,
        setOpenUserProfile,
        useCM,
        useUISM,
    } = props;

    const { accessToken } = useAuth();
    const { t } = useTranslation();
    const navigate = useNavigate();

    // Member search state
    const [memberSearchQuery, setMemberSearchQuery] = useState("");

    // Leave-team flow. Owners can't leave (would orphan the team), so
    // the button is hidden when myself === teamOwnerId. After a
    // successful leave we drop the team-scoped localStorage keys and
    // route to /jointeam — same shape as the post-signup landing page,
    // which lists the user's remaining teams plus create/join forms.
    const [openLeaveConfirm, setOpenLeaveConfirm] = useState(false);
    const isTeamOwner = myself.userId === teamProfile.teamOwnerId;

    // Owner OR editor may manage: invite, rename, change the image, and
    // set other members' roles. Only the owner may transfer ownership.
    //
    // `resolveMyRole` overlays `owner` from `teamOwnerId` — the server
    // never stores "owner" on a member row, so reading `memberRole`
    // directly here would deny the actual owner.
    const myRole = resolveMyRole(myself.userId, teamProfile.teamOwnerId, teamProfile.teamMembers);
    const canManage = canManageMembers(myRole);

    // Role edits are written straight to the server; mirror the result
    // into `teamProfile` so the chip/picker re-renders without refetching
    // the whole team.
    // Removing someone else (MIP-1371): owner removes anyone, an editor only viewers.
    const removal = useMemberRemoval({
        kind: "team",
        scopeName: teamProfile.teamName,
        ownerUserId: teamProfile.teamOwnerId,
        myRole,
        myUserId: myself.userId,
        zIndex: PROFILE_MODAL_Z_INDEX + 2,
        loadOpenWork: (userId) => loadOpenWork(accessToken, "team", teamProfile.teamId, userId),
        remove: (userId, unassign) =>
            removeMember(accessToken, "team", teamProfile.teamId, userId, unassign),
        onRemoved: (userId) =>
            setTeamProfile({
                ...teamProfile,
                teamMembers: teamProfile.teamMembers.filter(
                    (m) => String(m.userId) !== String(userId)
                ),
            }),
    });

    const handleMemberRoleChange = async (
        userId: string,
        nextRole: MemberRole
    ): Promise<boolean> => {
        const ok = await setTeamMemberRole(teamProfile.teamId, userId, nextRole, accessToken);
        if (!ok) return false;
        setTeamProfile({
            ...teamProfile,
            teamMembers: teamProfile.teamMembers.map((m) =>
                String(m.userId) === String(userId) ? { ...m, memberRole: nextRole } : m
            ),
        });
        return true;
    };

    // Inline rename + transfer-ownership flow (owner-only). Both PUT
    // through the same endpoint (`updateTeamProfile`). Renames update
    // the local `teamProfile` so the modal reflects the change without
    // a refetch; the per-user my_teams cache (60s TTL) refreshes on
    // its own.
    const [nameEditMode, setNameEditMode] = useState(false);
    const [nameDraft, setNameDraft] = useState("");
    const [nameError, setNameError] = useState<string | null>(null);
    const [nameSaving, setNameSaving] = useState(false);
    const [openTransfer, setOpenTransfer] = useState(false);

    // Invite-by-email flow (owner-only). The button + sub-modal are gated
    // by isTeamOwner; the backend re-checks ownership on /team/invite/.
    const [openInvite, setOpenInvite] = useState(false);
    // Bumped when the invite dialog closes, so the pending list shows what was just sent.
    const [inviteRefresh, setInviteRefresh] = useState(0);

    // Break-glass ownership recovery. One fetch feeds two places: the
    // "Request ownership" button in the action row above, and the status
    // panel under the owner's details. Eligibility comes from the server
    // (`panel.kind === "request"`), not from `myRole` — the rules are
    // more than a role check (an open claim or a cooldown also suppress
    // it) and re-deriving them here would drift.
    const ownershipClaim = useOwnershipClaim(teamProfile.teamId, isTeamOwner, socket);
    const [openClaimRequest, setOpenClaimRequest] = useState(false);

    // Cross-team relationships. Membership one level up, so it lives in
    // the same modal as members rather than in a settings page of its own.
    // The socket only delivers a new request to the other team's open
    // inbox; the request itself is filed over HTTP either way.
    const teamConnections = useTeamConnections(teamProfile.teamId, socket);

    const handleNameSave = async () => {
        const next = nameDraft.trim();
        if (!next) {
            setNameError(t.common.profileEdit.nameEmpty);
            return;
        }
        if (next === teamProfile.teamName) {
            setNameEditMode(false);
            setNameError(null);
            return;
        }
        setNameSaving(true);
        setNameError(null);
        const ok = await updateTeamProfile(
            accessToken,
            teamProfile.teamId,
            { teamName: next },
            setNameError
        );
        setNameSaving(false);
        if (ok) {
            setTeamProfile({ ...teamProfile, teamName: next });
            setNameEditMode(false);
        }
    };

    const handleTransferConfirm = async (newOwnerId: string) => {
        const ok = await updateTeamProfile(accessToken, teamProfile.teamId, {
            ownerId: newOwnerId,
        });
        if (ok) {
            setTeamProfile({ ...teamProfile, teamOwnerId: newOwnerId });
            setOpenTransfer(false);
        }
        return ok;
    };

    // Deleted accounts are anonymised, not removed, so they still ride in
    // on the roster — drop them before anything renders or lists them.
    const visibleMembers = useMemo(
        () => withoutDeletedUsers(teamProfile.teamMembers),
        [teamProfile.teamMembers]
    );

    // Members the owner can transfer ownership to: everyone except
    // themselves. Empty when the team has only the owner.
    const transferCandidates = useMemo(
        () =>
            visibleMembers
                .filter((m) => m.userId !== myself.userId)
                .map((m) => ({
                    userId: m.userId,
                    userName: m.userName,
                    userEmail: m.userEmail,
                    avatarImgPath: m.avatarImgPath,
                })),
        [visibleMembers, myself.userId]
    );

    const handleLeaveTeam = async () => {
        const ok = await leaveTeam(accessToken, teamProfile.teamId, myself.userId);
        if (!ok) return false;
        // The /jointeam screen reads teamId/teamName fresh and the
        // workspace bootstrap re-fetches on team change, so clearing
        // the team keys is enough to force a clean re-entry.
        forgetTeam();
        setOpenModalTeamProfile(false);
        // Someone who just left chose to; the team page must not make them a workspace (MIP-3427).
        navigate("/jointeam", { state: { choose: true } });
        return true;
    };

    // Filter members based on search query
    const filteredMembers = useMemo(() => {
        if (!memberSearchQuery.trim()) {
            return visibleMembers;
        }
        const query = memberSearchQuery.toLowerCase();
        return visibleMembers.filter(
            (member) =>
                member.userName.toLowerCase().includes(query) ||
                member.userEmail.toLowerCase().includes(query)
        );
    }, [visibleMembers, memberSearchQuery]);

    // Profile image file upload manager
    const inputRef = useRef<HTMLInputElement | null>(null);
    const handleButtonClick = () => {
        inputRef.current?.click();
    };

    // Per-file size cap. Profile images are tiny by nature; the cap is
    // mostly a safety net against accidentally selecting a 4K RAW.
    const { rejection, dismissRejection, filterFiles } = useFileSizeGuard();

    const uploadSelectedFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        if (myself.teamId) {
            const selectedFiles = event.target.files;
            if (!selectedFiles || selectedFiles.length !== 1) return;

            const accepted = filterFiles(selectedFiles);
            if (accepted.length === 0) {
                event.target.value = "";
                return;
            }

            const tmpProjectProfileImage = accepted[0]; // original File

            // Create a new File instance with the existing file data but new name
            const imageFileName = "profile.jpg";
            const userProfileImage = new File([tmpProjectProfileImage], imageFileName, {
                type: tmpProjectProfileImage.type,
                lastModified: tmpProjectProfileImage.lastModified,
            });

            const formData = new FormData();
            formData.append("team_profile_image", userProfileImage);
            formData.append("team_id", myself.teamId);
            const uploadProfileImageResponse = await fetch(`${base_url}/team/profile/image/`, {
                method: "PUT",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                },
                body: formData,
            });

            const uploadProfileImageData = await uploadProfileImageResponse.json();

            if (!uploadProfileImageResponse.ok) {
                throw (
                    noRoomError(uploadProfileImageData) ??
                    new Error(t.admin.teamProfile.uploadFailed)
                );
            } else {
                localStorage.setItem(
                    "teamImgPath",
                    uploadProfileImageData.profile_image_file_name
                );
                useTEM.setCurrentTeam({
                    ...useTEM.currentTeam,
                    teamImgPath: uploadProfileImageData.profile_image_file_name,
                });
                setTeamProfile({
                    ...teamProfile,
                    teamImgPath: uploadProfileImageData.profile_image_file_name,
                });
            }
        }
    };
    const imageUpload = useImageUpload(uploadSelectedFile);

    return (
        <>
            <FileSizeRejectionSnackbar rejection={rejection} onDismiss={dismissRejection} />
            <ModalFrame
                open={openModalTeamProfile}
                size="profile"
                title={fmt(t.admin.teamProfile.title, { teamName: teamProfile.teamName })}
                zIndex={PROFILE_MODAL_Z_INDEX}
                flush
                fullScreenOnMobile
                onClose={() => setOpenModalTeamProfile(false)}
            >
                <Stack
                    spacing={4}
                    sx={{
                        display: "flex",
                        mx: "auto",
                        px: { xs: 2, md: 6 },
                        py: { xs: 2, md: 3 },
                    }}
                >
                    <Card
                        sx={{
                            background: g.surface.default,
                            border: `1px solid ${g.border.default}`,
                            borderRadius: g.radius.md,
                            boxShadow: "none",
                        }}
                    >
                        <Stack
                            alignItems={{ xs: "stretch", md: "flex-start" }}
                            direction={{ xs: "column", md: "row" }}
                            sx={{
                                display: "flex",
                                my: 1,
                                width: "100%",
                                minWidth: 0,
                            }}
                        >
                            <Box
                                sx={{
                                    pl: { xs: 0, md: "20px" },
                                    pr: { xs: 0, md: "40px" },
                                    mb: { xs: 2, md: 0 },
                                    position: "relative",
                                    display: "inline-block",
                                    alignSelf: { xs: "center", md: "auto" },
                                }}
                            >
                                <ImageUploading active={imageUpload.uploading}>
                                    <BaseAvatar
                                        size="display"
                                        src={buildAvatarSrc(teamProfile.teamImgPath)}
                                        sx={{
                                            fontSize: "50px",
                                            border: `3px solid ${g.border.default}`,
                                        }}
                                    >
                                        <AssignmentIcon sx={{ fontSize: 100 }} />
                                    </BaseAvatar>
                                </ImageUploading>

                                {canManage && (
                                    <Box
                                        sx={{
                                            position: "absolute",
                                            top: 150,
                                            right: 30,
                                        }}
                                    >
                                        <input
                                            ref={inputRef}
                                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                                            multiple={false}
                                            style={{ display: "none" }}
                                            type="file"
                                            onChange={imageUpload.onFileChange}
                                        />
                                        <AppTooltip
                                            size="sm"
                                            title={t.admin.teamProfile.editTeamImage}
                                        >
                                            <IconButton
                                                loading={imageUpload.uploading}
                                                variant="soft"
                                                sx={{
                                                    background: g.accent.subtle,
                                                    border: `1px solid ${g.border.default}`,
                                                    transition: "all 0.2s ease",
                                                    "&:hover": {
                                                        background: g.accent.border,
                                                        transform: "scale(1.1)",
                                                    },
                                                }}
                                                onClick={() => {
                                                    handleButtonClick();
                                                }}
                                            >
                                                <EditIcon
                                                    sx={{
                                                        fontSize: "30px",
                                                        color: g.accent.text,
                                                    }}
                                                />
                                            </IconButton>
                                        </AppTooltip>
                                    </Box>
                                )}
                            </Box>

                            <Stack
                                spacing={2}
                                sx={{
                                    flexGrow: 1,
                                    minWidth: 0,
                                    width: "100%",
                                    maxWidth: "100%",
                                }}
                            >
                                <Stack direction="column" spacing={1.5}>
                                    <Stack direction="row" spacing={4}>
                                        <FormControl sx={{ flex: 1 }}>
                                            <FormLabel
                                                sx={{
                                                    color: g.text.secondary,
                                                    fontSize: "0.75rem",
                                                    fontWeight: 600,
                                                    textTransform: "uppercase",
                                                    letterSpacing: "0.05em",
                                                    mb: 0.5,
                                                }}
                                            >
                                                {t.admin.teamProfile.teamName}
                                            </FormLabel>
                                            {nameEditMode ? (
                                                <Stack
                                                    alignItems="center"
                                                    direction="row"
                                                    spacing={1}
                                                >
                                                    <Input
                                                        size="sm"
                                                        value={nameDraft}
                                                        slotProps={{
                                                            input: {
                                                                onKeyDown: (e) => {
                                                                    if (e.key === "Enter") {
                                                                        e.preventDefault();
                                                                        void handleNameSave();
                                                                    }
                                                                    if (e.key === "Escape") {
                                                                        setNameEditMode(false);
                                                                        setNameError(null);
                                                                    }
                                                                },
                                                            },
                                                        }}
                                                        // Pin keydown to the inner <input>
                                                        // via slotProps so Enter/Escape
                                                        // always land on the typing
                                                        // target — Joy Input's outer
                                                        // onKeyDown wrapper can miss
                                                        // synthetic events that bubble
                                                        // through composed slots.
                                                        sx={{
                                                            flex: 1,
                                                            "--Input-radius": g.radius.md,
                                                        }}
                                                        autoFocus
                                                        onChange={(e) =>
                                                            setNameDraft(e.target.value)
                                                        }
                                                    />
                                                    <Button
                                                        loading={nameSaving}
                                                        size="sm"
                                                        variant="solid"
                                                        onClick={handleNameSave}
                                                    >
                                                        {t.common.profileEdit.save}
                                                    </Button>
                                                    <Button
                                                        color="neutral"
                                                        size="sm"
                                                        variant="plain"
                                                        onClick={() => {
                                                            setNameEditMode(false);
                                                            setNameError(null);
                                                        }}
                                                    >
                                                        {t.common.profileEdit.cancel}
                                                    </Button>
                                                </Stack>
                                            ) : (
                                                <Stack
                                                    alignItems="center"
                                                    direction="row"
                                                    spacing={1}
                                                >
                                                    <Box
                                                        sx={{
                                                            flex: 1,
                                                            px: 2,
                                                            py: 1,
                                                            borderRadius: g.radius.md,
                                                            background: g.bg.subtle,
                                                            border: `1px solid ${g.border.default}`,
                                                        }}
                                                    >
                                                        <Typography
                                                            fontWeight={600}
                                                            sx={{
                                                                userSelect: "text",
                                                                color: g.text.primary,
                                                                fontSize: rem(18),
                                                            }}
                                                        >
                                                            {teamProfile.teamName}
                                                        </Typography>
                                                    </Box>
                                                    {canManage && (
                                                        <AppTooltip
                                                            size="sm"
                                                            title={t.common.profileEdit.rename}
                                                        >
                                                            <IconButton
                                                                size="sm"
                                                                variant="plain"
                                                                onClick={() => {
                                                                    setNameDraft(
                                                                        teamProfile.teamName
                                                                    );
                                                                    setNameError(null);
                                                                    setNameEditMode(true);
                                                                }}
                                                            >
                                                                <EditIcon sx={{ fontSize: 18 }} />
                                                            </IconButton>
                                                        </AppTooltip>
                                                    )}
                                                </Stack>
                                            )}
                                            {nameError && (
                                                <Typography
                                                    level="body-xs"
                                                    sx={{
                                                        color: g.danger.text,
                                                        mt: 0.5,
                                                    }}
                                                >
                                                    {nameError}
                                                </Typography>
                                            )}
                                        </FormControl>
                                    </Stack>

                                    <FormControl>
                                        <FormLabel
                                            sx={{
                                                color: g.text.secondary,
                                                fontSize: "0.75rem",
                                                fontWeight: 600,
                                                textTransform: "uppercase",
                                                letterSpacing: "0.05em",
                                                mb: 0.5,
                                            }}
                                        >
                                            {t.admin.teamProfile.teamId}
                                        </FormLabel>
                                        <Box
                                            sx={{
                                                alignItems: "center",
                                                gap: 0.5,
                                                display: "inline-flex",
                                                px: 2,
                                                py: 0.5,
                                                borderRadius: g.radius.md,
                                                background: g.bg.subtle,
                                                border: `1px solid ${g.border.default}`,
                                                fontFamily: "monospace",
                                            }}
                                        >
                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    flex: 1,
                                                    minWidth: 0,
                                                    userSelect: "text",
                                                    color: g.text.secondary,
                                                    fontSize: rem(13),
                                                    fontFamily: "monospace",
                                                }}
                                            >
                                                {teamProfile.teamId}
                                            </Typography>
                                            <CopyIconButton
                                                sx={{ flexShrink: 0, minHeight: 22, minWidth: 22 }}
                                                thing={t.admin.teamProfile.teamId}
                                                value={teamProfile.teamId}
                                            />
                                        </Box>
                                    </FormControl>

                                    <FormControl>
                                        <FormLabel
                                            sx={{
                                                color: g.text.secondary,
                                                fontSize: "0.75rem",
                                                fontWeight: 600,
                                                textTransform: "uppercase",
                                                letterSpacing: "0.05em",
                                                mb: 0.5,
                                            }}
                                        >
                                            {t.admin.teamProfile.owner}
                                        </FormLabel>
                                        {/* Name + email on one (wrap-friendly) row,
                                                    Transfer button on its own row below,
                                                    right-aligned. Keeps long usernames from
                                                    wrapping mid-line and gives each element
                                                    breathing room. */}
                                        <Stack
                                            alignItems="center"
                                            direction="row"
                                            spacing={2}
                                            sx={{ flexWrap: "wrap", rowGap: 0.5 }}
                                        >
                                            <Button
                                                color="neutral"
                                                variant="plain"
                                                sx={{
                                                    justifyContent: "flex-start",
                                                    px: 1.5,
                                                    py: 0.5,
                                                    borderRadius: g.radius.md,
                                                    transition: "all 0.2s ease",
                                                    "&:hover": {
                                                        background: g.hover,
                                                    },
                                                }}
                                                onClick={() => {
                                                    setAvatarUserId(teamProfile.teamOwnerId);
                                                    setOpenUserProfile(true);
                                                }}
                                            >
                                                <Typography
                                                    fontWeight={600}
                                                    sx={{
                                                        userSelect: "text",
                                                        fontSize: rem(20),
                                                        color: g.text.primary,
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {
                                                        useTEM.teamMemberProfiles[
                                                            teamProfile?.teamOwnerId
                                                        ]?.userName
                                                    }
                                                </Typography>
                                            </Button>
                                            <Typography
                                                component="a"
                                                href={`mailto:${
                                                    useTEM.teamMemberProfiles[
                                                        teamProfile?.teamOwnerId
                                                    ]?.userEmail
                                                }`}
                                                startDecorator={
                                                    <EmailRoundedIcon
                                                        fontSize="small"
                                                        sx={{
                                                            color: g.accent.text,
                                                        }}
                                                    />
                                                }
                                                sx={{
                                                    textDecoration: "none",
                                                    color: g.text.primary,
                                                    cursor: "pointer",
                                                    transition: "all 0.2s ease",
                                                    "&:hover": {
                                                        color: g.accent.text,
                                                    },
                                                }}
                                            >
                                                {
                                                    useTEM.teamMemberProfiles[
                                                        teamProfile?.teamOwnerId
                                                    ]?.userEmail
                                                }
                                            </Typography>
                                        </Stack>
                                        {/* Invite is ordinary management (this was THE
                                                    bottleneck — one person for every new hire),
                                                    so editors get it. Transferring ownership is
                                                    ownership itself and stays with the owner. */}
                                        {canManage && (
                                            <Box
                                                sx={{
                                                    display: "flex",
                                                    justifyContent: "flex-end",
                                                    flexWrap: "wrap",
                                                    gap: 1,
                                                    mt: 1,
                                                    mb: 1.5,
                                                }}
                                            >
                                                <Button
                                                    size="sm"
                                                    variant="solid"
                                                    startDecorator={
                                                        <PersonAddAltRoundedIcon
                                                            sx={{ fontSize: 16 }}
                                                        />
                                                    }
                                                    sx={{
                                                        borderRadius: g.radius.md,
                                                        fontWeight: 600,
                                                        background: g.brand.gradient,
                                                        "&:hover": {
                                                            background: g.brand.gradientHover,
                                                        },
                                                    }}
                                                    onClick={() => setOpenInvite(true)}
                                                >
                                                    {t.admin.inviteMembers.openButton}
                                                </Button>
                                                {isTeamOwner && (
                                                    <Button
                                                        color="neutral"
                                                        size="sm"
                                                        sx={{ borderRadius: g.radius.md }}
                                                        variant="outlined"
                                                        startDecorator={
                                                            <SwapHorizRoundedIcon
                                                                sx={{ fontSize: 16 }}
                                                            />
                                                        }
                                                        onClick={() => setOpenTransfer(true)}
                                                    >
                                                        {t.common.profileEdit.transferOwner}
                                                    </Button>
                                                )}
                                                {/* Recovery for an absent owner —
                                                            offered only to an editor with no
                                                            claim already open. It sits beside
                                                            Transfer ownership because they're
                                                            the same act from opposite ends;
                                                            the confirm modal carries the part
                                                            that makes them different. */}
                                                {ownershipClaim.panel.kind === "request" && (
                                                    <Button
                                                        color="warning"
                                                        size="sm"
                                                        sx={{ borderRadius: g.radius.md }}
                                                        variant="outlined"
                                                        startDecorator={
                                                            <ShieldRoundedIcon
                                                                sx={{ fontSize: 16 }}
                                                            />
                                                        }
                                                        onClick={() => setOpenClaimRequest(true)}
                                                    >
                                                        {t.common.profileEdit.claimRequest}
                                                    </Button>
                                                )}
                                            </Box>
                                        )}
                                        {canManage && (
                                            <PendingInvitesSection
                                                refreshKey={inviteRefresh}
                                                teamId={teamProfile.teamId}
                                                zIndex={PROFILE_MODAL_Z_INDEX + 2}
                                            />
                                        )}
                                        {/* Recovery for an absent owner. Sits under
                                                    the owner's details because that's where
                                                    you look when you realise the person
                                                    named there has gone. Renders nothing
                                                    unless there's something to say. */}
                                        <TeamOwnershipClaimPanel
                                            claim={ownershipClaim}
                                            onOwnershipTaken={() =>
                                                setTeamProfile({
                                                    ...teamProfile,
                                                    teamOwnerId: myself.userId,
                                                })
                                            }
                                        />
                                    </FormControl>

                                    {visibleMembers.length > 0 && (
                                        // The member list is a SIBLING of the
                                        // FormControl, not a child. Joy allows only one
                                        // control component per FormControl, and the
                                        // list now holds a role <Select> per row — with
                                        // the search <Input> that was two controls in
                                        // one instance ("A FormControl can contain only
                                        // one control component" in the console).
                                        <Box
                                            sx={{
                                                display: "flex",
                                                flexDirection: "column",
                                            }}
                                        >
                                            <FormControl>
                                                <Stack
                                                    direction={{ xs: "column", sm: "row" }}
                                                    justifyContent="space-between"
                                                    spacing={{ xs: 1, sm: 0 }}
                                                    sx={{ mb: 1 }}
                                                    alignItems={{
                                                        xs: "stretch",
                                                        sm: "center",
                                                    }}
                                                >
                                                    <FormLabel
                                                        sx={{
                                                            color: g.text.secondary,
                                                            fontSize: "0.75rem",
                                                            fontWeight: 600,
                                                            textTransform: "uppercase",
                                                            letterSpacing: "0.05em",
                                                            mb: 0,
                                                        }}
                                                    >
                                                        {fmt(t.admin.teamProfile.members, {
                                                            filtered: filteredMembers.length,
                                                            total: visibleMembers.length,
                                                        })}
                                                    </FormLabel>
                                                    <SearchField
                                                        value={memberSearchQuery}
                                                        placeholder={
                                                            t.admin.teamProfile.searchMembers
                                                        }
                                                        sx={{
                                                            width: { xs: "100%", sm: "220px" },
                                                            maxWidth: "100%",
                                                        }}
                                                        onChange={setMemberSearchQuery}
                                                    />
                                                </Stack>
                                            </FormControl>
                                            <Box
                                                sx={{
                                                    maxHeight: "300px",
                                                    overflow: "auto",
                                                    background: "transparent",
                                                    borderRadius: g.radius.md,
                                                    border: `1px solid ${g.border.default}`,
                                                    p: 1,
                                                }}
                                            >
                                                {filteredMembers.length > 0 ? (
                                                    filteredMembers.map((member) => (
                                                        <ListItemButton
                                                            key={`team-member-${member.userId}`}
                                                            sx={{
                                                                ml: 1,
                                                                my: 0.3,
                                                                borderRadius: g.radius.md,
                                                                transition: "all 0.2s ease",
                                                                "&:hover": {
                                                                    background: g.hover,
                                                                },
                                                            }}
                                                            onClick={() => {
                                                                setAvatarUserId(member.userId);
                                                                setOpenUserProfile(true);
                                                            }}
                                                        >
                                                            <AvatarWithStatus
                                                                avatarUser={member}
                                                                clickable={false}
                                                                isYou={false}
                                                                myself={myself}
                                                                setMyself={setMyself}
                                                                showNameAndEmail={true}
                                                                socket={socket}
                                                                useCM={useCM}
                                                                useUISM={useUISM}
                                                            />
                                                            {/* Role sits at the row's
                                                                        trailing edge: a chip for
                                                                        everyone, a picker for
                                                                        managers. The owner always
                                                                        renders as a chip — their
                                                                        role changes by transfer,
                                                                        not by this control. */}
                                                            <Box
                                                                sx={{
                                                                    ml: "auto",
                                                                    pl: 1,
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    gap: 0.5,
                                                                }}
                                                            >
                                                                {removal.button({
                                                                    userId: member.userId,
                                                                    memberRole: member.memberRole,
                                                                    name: member.userName,
                                                                })}
                                                                <MemberRoleControl
                                                                    canManage={canManage}
                                                                    memberRole={member.memberRole}
                                                                    userId={member.userId}
                                                                    isSelf={
                                                                        member.userId ===
                                                                        myself.userId
                                                                    }
                                                                    ownerUserId={
                                                                        teamProfile.teamOwnerId
                                                                    }
                                                                    popupZIndex={
                                                                        PROFILE_MODAL_Z_INDEX + 2
                                                                    }
                                                                    onChange={
                                                                        handleMemberRoleChange
                                                                    }
                                                                />
                                                            </Box>
                                                        </ListItemButton>
                                                    ))
                                                ) : (
                                                    <Box
                                                        sx={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "center",
                                                            py: 3,
                                                            color: g.text.secondary,
                                                        }}
                                                    >
                                                        <Typography level="body-sm">
                                                            {fmt(
                                                                t.admin.teamProfile.noMembersFound,
                                                                {
                                                                    query: memberSearchQuery,
                                                                }
                                                            )}
                                                        </Typography>
                                                    </Box>
                                                )}
                                            </Box>
                                        </Box>
                                    )}

                                    {/* Sits after the member list because it
                                                is the same question one level up —
                                                who this team works with — and before
                                                the created date, which is trivia. */}
                                    <ConnectedTeamsPanel
                                        borderColor={g.border.default}
                                        canDisconnect={isTeamOwner}
                                        canManage={canManage}
                                        connections={teamConnections}
                                        labelColor={g.text.secondary}
                                        myTeamId={teamProfile.teamId}
                                        valueColor={g.text.primary}
                                    />

                                    {/* Owner only, like the server: removing the sample
                                                data deletes projects, chats and notes in bulk.
                                                The panel renders nothing for anyone else. */}
                                    <SampleDataPanel
                                        isOwner={isTeamOwner && !teamProfile.isGuest}
                                        teamId={teamProfile.teamId}
                                        zIndex={PROFILE_MODAL_Z_INDEX + 2}
                                    />

                                    {/* Owner only, like the server: the import writes
                                                messages under other members' names. */}
                                    <SlackImportPanel
                                        isOwner={isTeamOwner && !teamProfile.isGuest}
                                        teamId={teamProfile.teamId}
                                        zIndex={PROFILE_MODAL_Z_INDEX + 2}
                                    />

                                    <FormControl sx={{ mt: 1 }}>
                                        <FormLabel
                                            sx={{
                                                color: g.text.secondary,
                                                fontSize: "0.75rem",
                                                fontWeight: 600,
                                                textTransform: "uppercase",
                                                letterSpacing: "0.05em",
                                                mb: 0.5,
                                            }}
                                        >
                                            {t.admin.teamProfile.createdDate}
                                        </FormLabel>
                                        <Box
                                            sx={{
                                                display: "inline-flex",
                                                px: 2,
                                                py: 0.5,
                                                borderRadius: g.radius.md,
                                                background: g.bg.subtle,
                                                border: `1px solid ${g.border.default}`,
                                            }}
                                        >
                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    userSelect: "text",
                                                    color: g.text.primary,
                                                }}
                                            >
                                                {extractYYYYMMDD(teamProfile.tsCreatedAt)}
                                            </Typography>
                                        </Box>
                                    </FormControl>

                                    {/* Nothing to leave when there is no
                                                membership: a guest is here through a
                                                shared object, and `/team/leave/`
                                                would find no row to soft-delete. */}
                                    {!isTeamOwner && !teamProfile.isGuest && (
                                        <Box
                                            sx={{
                                                mt: 2,
                                                display: "flex",
                                                justifyContent: "flex-end",
                                            }}
                                        >
                                            <Button
                                                color="danger"
                                                variant="outlined"
                                                startDecorator={
                                                    <LogoutRoundedIcon fontSize="small" />
                                                }
                                                sx={{
                                                    borderRadius: g.radius.sm,
                                                    borderColor: g.danger.border,
                                                    color: g.danger.text,
                                                    "&:hover": {
                                                        background: g.danger.subtle,
                                                        borderColor: g.danger.border,
                                                    },
                                                }}
                                                onClick={() => setOpenLeaveConfirm(true)}
                                            >
                                                {t.common.actions.leave}
                                            </Button>
                                        </Box>
                                    )}
                                </Stack>
                            </Stack>
                        </Stack>
                    </Card>
                </Stack>
            </ModalFrame>
            {removal.dialog}
            <ModalLeaveConfirm
                description={t.common.leaveConfirm.teamDescription}
                entityName={teamProfile.teamName}
                open={openLeaveConfirm}
                title={t.common.leaveConfirm.teamTitle}
                onCancel={() => setOpenLeaveConfirm(false)}
                onConfirm={handleLeaveTeam}
            />
            <ModalTransferOwner
                candidates={transferCandidates}
                description={t.common.profileEdit.transferTeamDescription}
                open={openTransfer}
                title={t.common.profileEdit.transferTitle}
                onCancel={() => setOpenTransfer(false)}
                onConfirm={handleTransferConfirm}
            />
            <ModalInviteMembers
                open={openInvite}
                teamId={teamProfile.teamId}
                onClose={() => {
                    setOpenInvite(false);
                    setInviteRefresh((n) => n + 1);
                }}
            />
            <ModalRequestOwnership
                open={openClaimRequest}
                responseDays={ownershipClaim.responseDays}
                teamName={teamProfile.teamName}
                onCancel={() => setOpenClaimRequest(false)}
                onConfirm={ownershipClaim.request}
            />
        </>
    );
};
