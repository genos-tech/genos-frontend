/**
 * The "what is this card ABOUT" affordance on an inbox card.
 *
 * A card names a person (a rich `mention` node in `itemBody`, hence already
 * clickable) and a thing — the project/GM/team they want to join, or that you
 * were just approved for. But that thing is baked into the body as plain bold
 * text at send time, so you could read *who* and *what* by name and open
 * neither: acting on a card meant leaving the inbox to go look it up.
 *
 * Driven by `itemOptionals` rather than the stored body, so no card needs
 * rewriting. Requests (1-3) have carried their routing ids all along, so every
 * existing request card gets the chip with no migration. Activities (0) only
 * started carrying them recently (api #76 + sockets #10) — older activity rows
 * resolve to null forever, since the data was never captured.
 *
 * Self-contained (local open-state + hosted modal), mirroring `ProjectAvatar`
 * / `GMAvatar`, so `InboxBubble` doesn't hand-roll modal state three times.
 *
 * Resolvability is never assumed — a chip that opens nothing is worse than no
 * chip. Whoever reads the card usually holds the target in their own
 * `allChats` (an approver owns it; someone just approved/added is now a
 * member), but rejections and "waiting for approval" receipts name a thing the
 * reader can't reach, and those render as plain text.
 */
import { useState } from "react";
import ChatRoundedIcon from "@mui/icons-material/ChatRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import { Socket } from "socket.io-client";

import { rememberedPerson } from "../../../components/ui/avatars/userDirectory";
import { ModalLoadingFallback } from "../../../components/ui/modal/ModalLoadingFallback";
import { PROFILE_MODAL_Z_INDEX } from "../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../context/authState";
import { ModalProjectProfile } from "../../../features/admin/components/modals/ModalProjectProfile";
import { TeamProfileDialog } from "../../../features/admin/components/modals/teamProfileDialog";
import { UserProfile } from "../../../features/admin/components/modals/userProfileDialog";
import { ModalGMProfile } from "../../../features/chat/components/modals/ModalGMProfile";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../hooks/common/useUIStateManagement";
import { TeamProfileProps, UserProps } from "../../../types/admin";
import { InboxItemProps } from "../../../types/common";
import { useTeamProfileFetch } from "../../admin/hooks/useTeamProfileFetch";
import { resolveInboxTarget } from "../utils/resolveInboxTarget";
import { InboxLinkChip } from "./InboxLinkChip";

type InboxTargetChipProps = {
    inboxItem: InboxItemProps;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    /** The kind's icon in front of the name. Off when the type's own icon is already beside it. */
    showIcon?: boolean;
};

const ICONS = {
    team: GroupsRoundedIcon,
    project: FolderRoundedIcon,
    gm: ChatRoundedIcon,
};

export const InboxTargetChip = (props: InboxTargetChipProps) => {
    const {
        inboxItem,
        myself,
        setMyself,
        socket,
        useCM,
        useTEM,
        useUISM,
        showIcon = true,
    } = props;
    const { accessToken } = useAuth();

    const [openProject, setOpenProject] = useState(false);
    const [openGM, setOpenGM] = useState(false);
    const [openTeam, setOpenTeam] = useState(false);
    const [teamProfile, setTeamProfile] = useState<TeamProfileProps | null>(null);
    const [openUserProfile, setOpenUserProfile] = useState(false);
    const [avatarUserId, setAvatarUserId] = useState<string | undefined>(undefined);

    // The team profile isn't held in state anywhere, so it's fetched on click. The modal opens
    // once it has it; until then a frame stands in (same as `teamDropdown`).
    const profileFetch = useTeamProfileFetch(
        accessToken,
        myself.userId,
        myself.teamId,
        (found) => {
            setTeamProfile(found);
            setOpenTeam(true);
        }
    );

    // `itemOptionals.team_name` is what the request actually stored; these are
    // only fallbacks for a row that predates it.
    const currentTeamName = useTEM.currentTeam?.teamName || myself.teamName || "";
    const target = resolveInboxTarget(inboxItem, useCM.allChats, currentTeamName);

    if (!target) return null;

    const handleClick = () => {
        if (target.kind === "project") setOpenProject(true);
        else if (target.kind === "gm") setOpenGM(true);
        else void profileFetch.open();
    };

    return (
        <>
            <InboxLinkChip
                Icon={showIcon ? ICONS[target.kind] : undefined}
                label={target.name}
                onClick={handleClick}
            />

            {target.kind === "project" && (
                <ModalProjectProfile
                    myself={myself}
                    openModalProjectProfile={openProject}
                    pmChat={target.pmChat}
                    setAvatarUserId={setAvatarUserId}
                    setMyself={setMyself}
                    setOpenModalProjectProfile={setOpenProject}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}

            {target.kind === "gm" && (
                <ModalGMProfile
                    gmChat={target.gmChat}
                    myself={myself}
                    openModalGMProfile={openGM}
                    setAvatarUserId={setAvatarUserId}
                    setMyself={setMyself}
                    setOpenModalGMProfile={setOpenGM}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            )}

            {profileFetch.loading && (
                <ModalLoadingFallback
                    size="profile"
                    zIndex={PROFILE_MODAL_Z_INDEX}
                    fullScreenOnMobile
                    onClose={profileFetch.cancel}
                />
            )}

            {target.kind === "team" && teamProfile && (
                <TeamProfileDialog.Component
                    myself={myself}
                    openModalTeamProfile={openTeam}
                    setAvatarUserId={setAvatarUserId}
                    setMyself={setMyself}
                    setOpenModalTeamProfile={setOpenTeam}
                    setOpenUserProfile={setOpenUserProfile}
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
                    openUserProfile={openUserProfile}
                    setMyself={setMyself}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={socket}
                    useCM={useCM}
                    useUISM={useUISM}
                    user={
                        // An invited guest is on no team's roster: the panel's own rows name them.
                        useTEM.teamMemberProfiles[avatarUserId] ?? rememberedPerson(avatarUserId)
                    }
                />
            )}
        </>
    );
};
