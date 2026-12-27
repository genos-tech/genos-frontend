import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { Box, Chip, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { resolveDisplayName } from "../../../../components/ui/avatars/avatarContextHelpers";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { GMAvatar } from "../../../../components/ui/avatars/GMAvatar";
import { MDMAvatarButton } from "../../../../components/ui/avatars/MDMAvatarButton";
import { ProjectAvatar } from "../../../../components/ui/avatars/ProjectAvatar";
import { PulseDot } from "../../../../components/ui/misc/PulseDot";
import { HeaderUserNameStyles } from "../../../../components/ui/styles/commonStyle";
import { invisibleHitAreaSx } from "../../../../components/ui/touchTargets";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../../../i18n";
import { g, rem } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { ChatProps } from "../../../../types/chat";
import { ExternalChatChip } from "../shared/ExternalChatChip";

type HeaderUserNameProps = {
    useTEM: TeamManagementState;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    useUISM: UIStateManagementState;
    chat?: ChatProps;
    isYou: boolean;
    useCM: ChatManagementState;
};

export const HeaderUserName = (props: HeaderUserNameProps) => {
    const { useTEM, socket, myself, setMyself, useUISM, chat, isYou, useCM } = props;
    const { mode } = useColorScheme();
    const { t } = useTranslation();
    const isDark = mode === "dark";
    const isMobile = useIsMobile();
    const styles = isDark ? HeaderUserNameStyles.dark : HeaderUserNameStyles.light;

    const mdmMembers =
        chat?.chatType === 4
            ? useCM.allChats.find((c) => c.chatId === chat.chatId && c.chatType === 4)?.mdmMembers
            : undefined;
    const mdmDisplayName = (() => {
        if (!mdmMembers || mdmMembers.length === 0) return chat?.chatName;
        const MAX_DISPLAY = 3;
        // Resolve each member's CURRENT name so a rename shows in the header.
        const names = mdmMembers.map((m) =>
            resolveDisplayName(m.userId, m.userName, myself, useTEM.teamMemberProfiles)
        );
        if (names.length <= MAX_DISPLAY) return names.join(", ");
        return `${names.slice(0, MAX_DISPLAY).join(", ")} +${names.length - MAX_DISPLAY}`;
    })();

    // For a DM the header title is the partner's name (cached on the chat
    // row); resolve it live so a rename — including your own in a self-DM —
    // shows immediately. GM/PM keep their group/project `chatName`.
    const dmDisplayName =
        chat?.chatType === 1 && chat.dmPartnerUser?.userId
            ? resolveDisplayName(
                  chat.dmPartnerUser.userId,
                  chat.chatName ?? "",
                  myself,
                  useTEM.teamMemberProfiles
              )
            : chat?.chatName;

    // A group chat's one-line topic (MIP-1694), read off the live `allChats` row so an edit shows
    // at once; the `chat` prop is a snapshot taken when the chat was opened.
    const gmDescription =
        chat?.chatType === 2
            ? (useCM.allChats.find((c) => c.chatId === chat.chatId && c.chatType === 2)
                  ?.description ?? chat.description)
            : undefined;

    const headerUser: UserProps | undefined = chat
        ? useTEM.teamMemberProfiles[chat.dmPartnerUser.userId]
        : undefined;
    let isOnline: boolean = headerUser
        ? myself.userId === headerUser.userId
            ? myself?.isOfflineForced !== "true"
                ? true
                : false
            : headerUser.isOnline === true && headerUser.isOfflineForced !== "true"
              ? true
              : false
        : false;

    if (isYou === true) {
        isOnline = myself.isOfflineForced !== "true" ? true : false;
    }

    return (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0 }}>
            {/* Avatar with styled container */}
            <Box
                sx={{
                    p: 0.5,
                    borderRadius: "12px",
                    background: styles.avatarBg,
                    border: `1px solid ${styles.avatarBorder}`,
                    transition: "all 0.2s ease",
                    // The avatar opens the chat's profile: 38px drawn, a 44px tap on a phone.
                    ...invisibleHitAreaSx("& [role='button']"),
                    "&:hover": {
                        background: isDark
                            ? "rgba(var(--gp-brand-700-rgb), 0.15)"
                            : "rgba(var(--gp-brand-700-rgb), 0.1)",
                    },
                }}
            >
                {chat && chat.chatType === 1 ? (
                    <AvatarWithStatus
                        avatarSize={38}
                        avatarUser={headerUser}
                        chat={chat}
                        isYou={isYou}
                        myself={myself}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useUISM={useUISM}
                    />
                ) : chat && chat.chatType === 2 ? (
                    <GMAvatar
                        avatarSize={38}
                        gmChat={chat}
                        isYou={isYou}
                        myself={myself}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                    />
                ) : chat && chat.chatType === 3 ? (
                    <ProjectAvatar
                        avatarSize={38}
                        myself={myself}
                        pmChat={chat}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                    />
                ) : chat && chat.chatType === 4 ? (
                    <MDMAvatarButton
                        size="md"
                        chat={useCM.allChats.find(
                            (c) => c.chatId === chat.chatId && c.chatType === 4
                        )}
                        showPresence
                    />
                ) : null}
            </Box>

            {/* Name and status */}
            <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                    {/* Private lock icon */}
                    {chat && chat.isPrivate && (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: 22,
                                height: 22,
                                borderRadius: "6px",
                                background: styles.lockBg,
                                border: `1px solid ${styles.lockBorder}`,
                            }}
                        >
                            <LockOutlinedIcon sx={{ fontSize: 14, color: styles.lockColor }} />
                        </Box>
                    )}

                    {/* Chat name */}
                    {chat?.chatType === 4 ? (
                        <AppTooltip
                            placement="bottom"
                            title={
                                useCM.allChats
                                    .find((c) => c.chatId === chat.chatId && c.chatType === 4)
                                    ?.mdmMembers?.map((m) =>
                                        resolveDisplayName(
                                            m.userId,
                                            m.userName,
                                            myself,
                                            useTEM.teamMemberProfiles
                                        )
                                    )
                                    .join(", ") || chat?.chatName
                            }
                            arrow
                        >
                            <Typography
                                level="title-md"
                                sx={{
                                    fontWeight: 700,
                                    color: styles.textColor,
                                    letterSpacing: "-0.01em",
                                    maxWidth: 300,
                                    cursor: "default",
                                }}
                                noWrap
                            >
                                {mdmDisplayName || chat?.chatName}
                            </Typography>
                        </AppTooltip>
                    ) : (
                        <Typography
                            level="title-md"
                            sx={{
                                fontWeight: 700,
                                color: styles.textColor,
                                letterSpacing: "-0.01em",
                            }}
                            noWrap
                        >
                            {/* The name is its own bidi island; the "(you)" stays outside it (MIP-1180). */}
                            <bdi className="g-bidi-island">{dmDisplayName}</bdi>
                            {isYou ? ` ${t.chat.sidebar.youSuffix}` : ""}
                        </Typography>
                    )}

                    {/* Who else is in the room. Beside the title, not in a
                        menu: this is the one fact that changes what you are
                        willing to type here. */}
                    <ExternalChatChip
                        allChats={useCM.allChats}
                        chatId={chat?.chatId}
                        chatType={chat?.chatType}
                    />

                    {/* Online/Offline status chip */}
                    {chat && chat.chatType === 1 && !isMobile && (
                        <Chip
                            size="sm"
                            variant="soft"
                            startDecorator={
                                <PulseDot
                                    color={isOnline ? styles.onlineColor : styles.offlineColor}
                                />
                            }
                            sx={{
                                height: rem(24),
                                borderRadius: "8px",
                                background: styles.chipBg,
                                border: `1px solid ${styles.chipBorder}`,
                                fontWeight: 600,
                                fontSize: rem(11),
                                px: 0.75,
                            }}
                        >
                            <Typography
                                level="body-xs"
                                sx={{
                                    fontWeight: 600,
                                    color: isOnline ? styles.onlineColor : g.text.tertiary,
                                }}
                            >
                                {isOnline ? t.chat.headers.online : t.chat.headers.offline}
                            </Typography>
                        </Chip>
                    )}
                </Stack>

                {gmDescription && (
                    <AppTooltip placement="bottom-start" title={gmDescription}>
                        <Typography
                            level="body-xs"
                            sx={{
                                color: styles.subtitleColor,
                                fontWeight: 500,
                                maxWidth: { xs: 200, md: 420 },
                            }}
                            noWrap
                        >
                            {gmDescription}
                        </Typography>
                    </AppTooltip>
                )}

                {/* Custom status */}
                {chat && chat.dmPartnerUser.userId !== "" && (
                    <>
                        {/* Own custom status */}
                        {myself.userId === chat.dmPartnerUser.userId &&
                            myself.customStatus !== "" && (
                                <Typography
                                    level="body-xs"
                                    sx={{
                                        color: styles.subtitleColor,
                                        fontWeight: 500,
                                        fontStyle: "italic",
                                    }}
                                >
                                    {myself.customStatus}
                                </Typography>
                            )}

                        {/* Others custom status */}
                        {myself.userId !== chat.dmPartnerUser.userId &&
                            useTEM.teamMemberProfiles[chat.dmPartnerUser.userId] &&
                            useTEM.teamMemberProfiles[chat.dmPartnerUser.userId].customStatus !==
                                "" && (
                                <Typography
                                    level="body-xs"
                                    sx={{
                                        color: styles.subtitleColor,
                                        fontWeight: 500,
                                        fontStyle: "italic",
                                    }}
                                >
                                    {
                                        useTEM.teamMemberProfiles[chat.dmPartnerUser.userId]
                                            .customStatus
                                    }
                                </Typography>
                            )}
                    </>
                )}
            </Stack>
        </Stack>
    );
};
