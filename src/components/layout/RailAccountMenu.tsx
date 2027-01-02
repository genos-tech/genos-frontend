import { useState } from "react";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import { Dropdown, IconButton, MenuButton, Typography } from "@mui/joy";
import { Socket } from "socket.io-client";

import { UserProfile } from "../../features/admin/components/modals/userProfileDialog";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../i18n";
import { shortcutText } from "../../shortcuts";
import { focusRing, g } from "../../theme/tokens";
import { UserProps } from "../../types/admin";
import { AppTooltip } from "../ui/AppTooltip";
import { useUserProfile } from "../ui/avatars/AvatarContext";
import { UserAvatar } from "../ui/avatars/UserAvatar";
import { MenuDivider, MenuRow, MenuSurface } from "../ui/menu/MenuParts";

type Props = {
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    onOpenSettings: () => void;
    onOpenHistory: () => void;
    onSignOut: () => void;
};

/**
 * Your picture at the foot of the rail, and the menu behind it: My profile, Settings, History,
 * Sign out (MIP-4353). The four are used seldom, so they do not take a tile each beside the
 * services. The ring around the picture is the rail's sign for "you": green while online.
 */
export const RailAccountMenu = ({
    myself,
    setMyself,
    socket,
    useCM,
    useUISM,
    onOpenSettings,
    onOpenHistory,
    onSignOut,
}: Props) => {
    const { t } = useTranslation();
    const [profileOpen, setProfileOpen] = useState(false);
    const profile = useUserProfile(myself?.userId);
    const online = myself?.isOfflineForced !== "true";

    return (
        <>
            <Dropdown>
                <AppTooltip placement="right" size="sm" title={t.sidebar.tooltips.accountMenu}>
                    <MenuButton
                        aria-label={t.sidebar.tooltips.accountMenu}
                        slots={{ root: IconButton }}
                        slotProps={{
                            root: {
                                variant: "plain",
                                color: "neutral",
                                sx: {
                                    p: 0.25,
                                    minWidth: 0,
                                    minHeight: 0,
                                    borderRadius: g.radius.full,
                                    background: online ? g.success.solid : g.border.strong,
                                    "&:hover": {
                                        background: online ? g.success.solid : g.border.strong,
                                        boxShadow: online ? g.shadow.md : "none",
                                    },
                                    "&:focus-visible": focusRing,
                                },
                            },
                        }}
                    >
                        {/* Not clickable itself: the button around it opens the menu. */}
                        <UserAvatar
                            clickable={false}
                            fallbackName={myself?.userName}
                            size={34}
                            userId={myself?.userId}
                        />
                    </MenuButton>
                </AppTooltip>
                <MenuSurface placement="right-end" sx={{ minWidth: 200 }}>
                    <MenuRow icon={<PersonRoundedIcon />} onClick={() => setProfileOpen(true)}>
                        {t.sidebar.actions.myProfile}
                    </MenuRow>
                    <MenuRow icon={<SettingsRoundedIcon />} onClick={onOpenSettings}>
                        {t.sidebar.actions.settings}
                    </MenuRow>
                    <MenuRow
                        icon={<HistoryRoundedIcon />}
                        trailing={
                            <Typography
                                level="body-xs"
                                sx={{ color: g.text.tertiary, whiteSpace: "nowrap" }}
                            >
                                {shortcutText("global.history")}
                            </Typography>
                        }
                        onClick={onOpenHistory}
                    >
                        {t.sidebar.actions.history}
                    </MenuRow>
                    <MenuDivider />
                    <MenuRow danger icon={<LogoutRoundedIcon />} onClick={onSignOut}>
                        {t.sidebar.actions.signOut}
                    </MenuRow>
                </MenuSurface>
            </Dropdown>
            {profileOpen && (
                <UserProfile
                    isYou={true}
                    myself={myself}
                    openUserProfile={profileOpen}
                    setMyself={setMyself}
                    setOpenUserProfile={setProfileOpen}
                    socket={socket}
                    useCM={useCM}
                    user={profile}
                    useUISM={useUISM}
                />
            )}
        </>
    );
};
