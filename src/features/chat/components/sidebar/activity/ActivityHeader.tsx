import React from "react";
import { Box, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useResolvedUserName } from "../../../../../components/ui/avatars/AvatarContext";
import { ViaChip } from "../../../../../components/ui/misc/ViaChip";
import { ChatManagementState } from "../../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../hooks/common/useUIStateManagement";
import { useTranslation } from "../../../../../i18n";
import { UserProps } from "../../../../../types/admin";
import { ActivityMessageProps } from "../../../../../types/chat";
import { extractYYYYMMDDHHMM } from "../../../../../utils/dateUtils";
import { ActivityAvatar } from "./ActivityAvatar";
import { ActivityTypeChips } from "./ActivityTypeChips";
import { isClosedByGenos, isClosedByPerson } from "./isClosedByGenos";

interface ActivityHeaderProps {
    useTEM: TeamManagementState;
    activity: ActivityMessageProps;
    myself: UserProps;
    socket: Socket | null;
    setMyself: (value: UserProps) => void;
    useUISM: UIStateManagementState;
    isYou: boolean;
    chatTypeLookup: { [key: number]: string };
    useCM: ChatManagementState;
    /** Ids for the header's text, which names the row button (MIP-2605). */
    ids?: { title: string; chips: string; time: string };
}

export const ActivityHeader: React.FC<ActivityHeaderProps> = ({
    useTEM,
    activity,
    myself,
    socket,
    setMyself,
    useUISM,
    isYou,
    chatTypeLookup,
    useCM,
    ids,
}) => {
    const { mode } = useColorScheme();
    const { t } = useTranslation();
    const isDark = mode === "dark";

    // The activity payload's `chatName` is frozen when the row is adapted
    // (`v3ActivityToLegacy`): for DMs it's sender-centric, and for ANY
    // channel-backed surface it falls back to a bare "?" placeholder when
    // the source channel wasn't in the local snapshot at adapt time —
    // which is the common case in the activity feed (rows arrive before /
    // independently of the channel list). Resolve the viewer-correct
    // title from the live chat list for channel-backed types (1-4), keyed
    // by the unique channel id. Surface mentions (5-8) carry their task /
    // project / note title in the payload, so those stay as-is. Finally,
    // never surface the raw "?" — blank reads far cleaner on the row.
    // PUNCH LIST (v3 chatId migration): `AllChatProps.chatId` is `string`
    // post-flip; `ActivityMessageProps.chatId` is still `number`.
    // Stringify at the comparison.
    const resolvedFromChatList =
        activity.chatType <= 4
            ? useCM.allChats.find((chat) => chat.chatId === String(activity.chatId))?.chatName
            : undefined;
    const rawChatName = resolvedFromChatList || activity.chatName;
    const closedByPerson = isClosedByPerson(activity);
    const closerName = useResolvedUserName(
        closedByPerson ? activity.senderId : undefined,
        activity.senderName ?? ""
    );
    const resolvedChatName = isClosedByGenos(activity)
        ? t.admin.brand.name
        : closedByPerson
          ? closerName
          : rawChatName === "?"
            ? ""
            : rawChatName;

    // DM, GM and the task / note surfaces (1, 2, 5-8) have a title of their own.
    const hasTitle = activity.chatType === 1 || activity.chatType === 2 || activity.chatType >= 5;
    const title = !hasTitle
        ? ""
        : activity.chatType === 1 && isYou && resolvedChatName
          ? `${resolvedChatName} ${t.chat.sidebar.youSuffix}`
          : resolvedChatName;

    return (
        // One grid for both shapes. A card with a title gives its chips a second line, under
        // the title and time (MIP-3271): beside a title they stacked one per line.
        <Box
            sx={{
                alignItems: "center",
                columnGap: 1.25,
                display: "grid",
                gridTemplateColumns: "auto minmax(0, 1fr) auto",
                minHeight: 32,
                rowGap: 0.5,
            }}
        >
            <Box
                sx={{
                    gridColumn: 1,
                    gridRow: title ? "1 / span 2" : "1",
                    position: "relative",
                }}
            >
                <ActivityAvatar
                    activity={activity}
                    isYou={isYou}
                    myself={myself}
                    setMyself={setMyself}
                    socket={socket}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            </Box>

            {/* Surface title. For DM / GM we render the chat name +
                    "(you)" suffix on DMs to your own user. For task-body
                    and note mentions (chat_type 5-8) `chatName` is the
                    task title / note title — render it the same way so
                    the user can scan "Mentioned in: <title>" at a glance.
                    PM (3) and chat_type=4 surfaces self-label via the
                    chips and have no separate human name to show. */}
            {/* No name, no element: the chips then take the first line. */}
            {title && (
                <Typography
                    id={ids?.title}
                    level="title-sm"
                    sx={{
                        fontWeight: 600,
                        fontSize: "0.875rem",
                        color: isDark ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.85)",
                        letterSpacing: "-0.01em",
                        minWidth: 0,
                        gridColumn: 2,
                        gridRow: 1,
                    }}
                    noWrap
                >
                    {/* A person's name keeps its own direction in a right-to-left row. */}
                    {closedByPerson ? <bdi className="g-bidi-island">{title}</bdi> : title}
                </Typography>
            )}

            <Box
                id={ids?.chips}
                sx={{
                    gridColumn: title ? "2 / -1" : "2",
                    gridRow: title ? "2" : "1",
                    minWidth: 0,
                }}
            >
                <ActivityTypeChips activity={activity} chatTypeLookup={chatTypeLookup} />
            </Box>

            {/* Right-aligned timestamp and unread indicator */}
            <Stack
                alignItems="center"
                direction="row"
                id={ids?.time}
                spacing={1}
                sx={{ gridColumn: 3, gridRow: 1, ml: 0.25 }}
            >
                {/* Made through the official Claude / ChatGPT app (MIP-1573): its
                    round mark sits by the time. Only when the API named the family;
                    any other connected app, an API key and older rows show nothing
                    extra, as before. */}
                {activity.viaApp && (
                    <ViaChip source={{ kind: "mcp", name: null, app: activity.viaApp }} />
                )}
                <Typography
                    level="body-xs"
                    sx={{
                        // Shown on a phone too (MIP-1177).
                        fontSize: "0.7rem",
                        fontWeight: 500,
                        color: isDark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)",
                        letterSpacing: "0.02em",
                    }}
                    noWrap
                >
                    {extractYYYYMMDDHHMM(activity.tsSent)}
                </Typography>

                {/* Unread dot indicator */}
                {activity.isRead === false && (
                    <Box
                        sx={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: isDark
                                ? "linear-gradient(135deg, var(--gp-brandalt-400) 0%, var(--gp-brand-400) 100%)"
                                : "linear-gradient(135deg, var(--gp-brand-700) 0%, var(--gp-brand-800) 100%)",
                            boxShadow: isDark
                                ? "0 0 8px rgba(var(--gp-brandalt-400-rgb), 0.5)"
                                : "0 0 8px rgba(var(--gp-brand-700-rgb), 0.4)",
                            flexShrink: 0,
                        }}
                    />
                )}
            </Stack>
        </Box>
    );
};
