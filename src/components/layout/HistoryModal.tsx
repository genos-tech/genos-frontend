import { useId, useState } from "react";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import ForumRoundedIcon from "@mui/icons-material/ForumRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import NoteAltRoundedIcon from "@mui/icons-material/NoteAltRounded";
import { Box, Button, Chip, Stack, Tab, TabList, TabPanel, Tabs, Typography } from "@mui/joy";
import { useColorScheme, useTheme } from "@mui/joy/styles";

import { derivePreviewMediaKind, MEDIA_LABEL_KEYS } from "../../features/chat/utils/common";
import { mdmChatName } from "../../features/chat/utils/mdmChatName";
import { ruleMovePreviewText } from "../../features/chat/utils/ruleMovePreview";
import { HtmlNoteChipFor } from "../../features/notes/common/components/HtmlNoteChip";
import { NoteOriginIcon } from "../../features/notes/common/components/noteOrigin";
import { isHtmlNote } from "../../features/notes/common/utils/htmlNote";
import { useFoldedPreview } from "../../features/safety/fold/useFoldedPreview";
import { StatusLabel } from "../../features/tasks/components/meta/StatusLabel";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import {
    ChatHistoryEntry,
    HistoryEntry,
    MilestoneHistoryEntry,
    NoteHistoryEntry,
    TaskHistoryEntry,
    ThreadHistoryEntry,
    useHistory,
} from "../../hooks/common/historyState";
import { ProjectManagementState } from "../../hooks/common/useProjectManagement";
import { SprintMilestoneManagementState } from "../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../i18n";
import { withHistory } from "../../i18n/sections/history";
import { AllChatProps } from "../../types/chat";
import { useAvatarContext } from "../ui/avatars/AvatarContext";
import { BaseAvatar } from "../ui/avatars/BaseAvatar";
import { MDMAvatarButton } from "../ui/avatars/MDMAvatarButton";
import { UserAvatar } from "../ui/avatars/UserAvatar";
import { Clickable } from "../ui/Clickable";
import { EmojiText } from "../ui/emoji/EmojiText";
import { EmptyState } from "../ui/feedback/EmptyState";
import { ModalFrame } from "../ui/modal/ModalFrame";

const MEDIA_URL = import.meta.env.VITE_MEDIA_ROOT_DJANGO;

type HistoryTabKey = "chats" | "tasks" | "notes";

type Props = {
    open: boolean;
    onClose: () => void;
    useCM: ChatManagementState;
    useTM: TaskManagementState;
    useSM: SprintMilestoneManagementState;
    usePM: ProjectManagementState;
    onOpenChat: (entry: ChatHistoryEntry) => void;
    onOpenThread: (entry: ThreadHistoryEntry) => void;
    onOpenTask: (entry: TaskHistoryEntry) => void;
    onOpenMilestone: (entry: MilestoneHistoryEntry) => void;
    onOpenNote: (entry: NoteHistoryEntry) => void;
};

// Small relative-time formatter. Avoids pulling in dayjs's relativeTime
// plugin just for this surface; values render once per modal open so a
// passive helper is fine.
type HistoryMessages = ReturnType<typeof withHistory>["history"];

const formatRelative = (ts: number, messages: HistoryMessages["relative"]): string => {
    const diffMs = Date.now() - ts;
    if (diffMs < 0) return messages.justNow;
    const sec = Math.floor(diffMs / 1000);
    if (sec < 60) return messages.justNow;
    const min = Math.floor(sec / 60);
    if (min < 60) return fmt(messages.minutes, { count: min });
    const hr = Math.floor(min / 60);
    if (hr < 24) return fmt(messages.hours, { count: hr });
    const days = Math.floor(hr / 24);
    if (days < 7) return fmt(messages.days, { count: days });
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return fmt(messages.weeks, { count: weeks });
    const months = Math.floor(days / 30);
    if (months < 12) return fmt(messages.months, { count: months });
    const years = Math.floor(days / 365);
    return fmt(messages.years, { count: years });
};

// Pill-style active state replacing Joy's default left-bar indicator
// on the modal's horizontal tab bar. Lifted from SettingsModal.
/** The card's height on a screen tall enough for it; shorter screens fill (MIP-3121). */
const HISTORY_HEIGHT = 760;

/**
 * The list is the only part that scrolls: the card is a fixed height whatever the item count
 * or the tab, so the header and tabs stay put (same idea as the Settings modal, MIP-3120).
 */
const PANEL_SX = {
    px: 0,
    py: 0.5,
    minWidth: 0,
    minHeight: 0,
    flex: "1 1 auto",
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarGutter: "stable",
} as const;

const TAB_SX = {
    justifyContent: "center",
    gap: 1,
    borderRadius: "md",
    px: 1.5,
    py: 0.85,
    minHeight: 36,
    fontSize: "0.875rem",
    fontWeight: 500,
    color: "text.secondary",
    transition: "background-color 0.12s ease, color 0.12s ease",
    "&::after": { display: "none" },
    "&:hover:not([aria-selected='true'])": {
        bgcolor: "background.level1",
        color: "text.primary",
    },
    "&[aria-selected='true']": {
        bgcolor: "primary.softBg",
        color: "primary.softColor",
        fontWeight: 600,
    },
} as const;

const TAB_ICON_SX = { fontSize: 18, flexShrink: 0 } as const;

// `UserAvatar`'s PulseDot baseline math is calibrated for size 26 and 32.
// At in-between values (28/30) the dot floats just outside the visible
// avatar circle. Use 32 so the status dot lands cleanly on the circle's
// bottom-right edge.
const AVATAR_SIZE = 32;
const AVATAR_FALLBACK_ICON_SIZE = 18;

// Build a media URL for an Avatar `src`. Mirrors the helper in
// UserAvatar so empty paths don't trigger broken-image requests.
const buildMediaSrc = (path: string | null | undefined): string | undefined => {
    if (!path) return undefined;
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    if (!MEDIA_URL) return undefined;
    return `${MEDIA_URL}/${path}`;
};

// Visual-only group/project avatar. The full GMAvatar/ProjectAvatar
// components open profile modals on click — undesirable inside a row
// where the row itself is the click target.
const GroupOrProjectAvatar = ({
    src,
    fallback,
    isDark,
}: {
    src: string | undefined;
    fallback: React.ReactNode;
    isDark: boolean;
}) => (
    <BaseAvatar
        size={AVATAR_SIZE}
        src={src}
        sx={{
            bgcolor: isDark
                ? "rgba(var(--gp-brand-700-rgb), 0.18)"
                : "rgba(var(--gp-brand-700-rgb), 0.12)",
            color: isDark ? "var(--gp-brandalt-400)" : "var(--gp-brand-700)",
        }}
    >
        {fallback}
    </BaseAvatar>
);

// Pick the right avatar for a chat-kind history row.
const renderChatAvatar = (
    chatType: number,
    chat: AllChatProps | undefined,
    isDark: boolean
): React.ReactNode => {
    // DM
    if (chatType === 1) {
        const partnerUserId = chat?.dmPartnerUser?.userId;
        return <UserAvatar clickable={false} size={AVATAR_SIZE} userId={partnerUserId} />;
    }
    // GM
    if (chatType === 2) {
        return (
            <GroupOrProjectAvatar
                fallback={<GroupsRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />}
                isDark={isDark}
                src={buildMediaSrc(chat?.profileImagePath)}
            />
        );
    }
    // MDM — an MDM has no profile image of its own; its identity IS its
    // members, so the sidebar (ChatListItemAvatar) renders the overlapping
    // member stack. Use the same component with the same `size="sm"`
    // layout here rather than a generic group glyph. `HistoryRow` widens
    // its avatar slot for this case (the stack is wider than one avatar).
    if (chatType === 4) {
        // The stack is a button of its own (MIP-2549): it opens the members, not the chat.
        return <MDMAvatarButton chat={chat} showPresence />;
    }
    // PM
    if (chatType === 3) {
        return (
            <GroupOrProjectAvatar
                fallback={<AccountTreeRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />}
                isDark={isDark}
                src={buildMediaSrc(chat?.profileImagePath)}
            />
        );
    }
    return (
        <GroupOrProjectAvatar
            isDark={isDark}
            src={undefined}
            fallback={
                <ChatBubbleOutlineRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />
            }
        />
    );
};

// Tasks: prefer the project's PM-chat profile image (same image the
// project avatar shows elsewhere); fall back to a generic project icon.
const renderProjectAvatar = (
    chats: AllChatProps[],
    projectId: number | null | undefined,
    isDark: boolean
): React.ReactNode => {
    const pmChat =
        projectId != null
            ? chats.find((c) => c.chatType === 3 && c.project?.projectId === projectId)
            : undefined;
    return (
        <GroupOrProjectAvatar
            fallback={<AccountTreeRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />}
            isDark={isDark}
            src={buildMediaSrc(pmChat?.profileImagePath)}
        />
    );
};

// Per-note-type icon + color, matching RecentNoteItem.
const NOTE_TYPE_VISUAL: Record<
    number,
    {
        labelKey: keyof HistoryMessages["types"];
        icon: React.ReactNode;
        light: string;
        dark: string;
    }
> = {
    1: {
        labelKey: "myNote",
        icon: <NoteOriginIcon noteType={1} sx={{ fontSize: 14 }} />,
        light: "#6366f1",
        dark: "#818cf8",
    },
    2: {
        labelKey: "taskNote",
        icon: <NoteOriginIcon noteType={2} sx={{ fontSize: 14 }} />,
        light: "#22c55e",
        dark: "#4ade80",
    },
    3: {
        labelKey: "chatNote",
        icon: <NoteOriginIcon noteType={3} sx={{ fontSize: 14 }} />,
        light: "#f97316",
        dark: "#fb923c",
    },
    // 4 and 8 are sidebar buckets over note_type 1. They need their own
    // entries or every shared / team note reads as "My note".
    4: {
        labelKey: "sharedNote",
        icon: <NoteOriginIcon noteType={4} sx={{ fontSize: 14 }} />,
        light: "#0ea5e9",
        dark: "#38bdf8",
    },
    8: {
        labelKey: "teamNote",
        icon: <NoteOriginIcon noteType={8} sx={{ fontSize: 14 }} />,
        light: "#a855f7",
        dark: "#c084fc",
    },
};

type RowProps = {
    avatar: React.ReactNode;
    label: string;
    subtitle?: string | null;
    chips?: React.ReactNode;
    // When true the chip(s) render BEFORE the label — used by notes
    // where the chip is the type identifier the eye should hit first.
    // Threads / milestones / task-status keep the default chip-after
    // since the chip is a tag on the row, not the row's category.
    chipsBeforeLabel?: boolean;
    timestamp: number;
    onClick: () => void;
    isDark: boolean;
    relativeMessages: HistoryMessages["relative"];
    // The avatar is a button of its own (a multi-person DM's members): the row's button then
    // lies under the row instead of around it.
    avatarIsButton?: boolean;
};

const HistoryRow = ({
    avatar,
    label,
    subtitle,
    chips,
    chipsBeforeLabel,
    timestamp,
    onClick,
    isDark,
    relativeMessages,
    avatarIsButton = false,
}: RowProps) => {
    const contentId = useId();
    const rowSx = {
        display: "flex",
        alignItems: "center",
        gap: 1.25,
        px: 1.25,
        py: 1,
        borderRadius: "8px",
        cursor: "pointer",
        transition: "background-color 0.12s ease",
        "&:hover": {
            backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)",
        },
    };
    const content = (
        <>
            {/* `minWidth` rather than a fixed `width`: the MDM avatar is a
                stack of up to three overlapping circles and is ~60px wide, so
                a hard 32px box would clip it. Single-avatar rows still occupy
                exactly AVATAR_SIZE, keeping the labels aligned. */}
            <Box
                sx={{
                    minWidth: AVATAR_SIZE,
                    height: AVATAR_SIZE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                }}
            >
                {avatar}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack alignItems="center" direction="row" spacing={0.75}>
                    {chipsBeforeLabel ? chips : null}
                    <Typography
                        level="body-sm"
                        sx={{
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            fontWeight: 500,
                        }}
                    >
                        {label}
                    </Typography>
                    {chipsBeforeLabel ? null : chips}
                </Stack>
                {subtitle ? (
                    <Typography
                        level="body-xs"
                        sx={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            color: isDark ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)",
                        }}
                    >
                        {/* Message-preview subtitles carry custom emoji as
                            their `:name:` shortcode (see `EmojiText`). Every
                            row kind funnels through here, so resolving at
                            this one site covers chat / thread rows without
                            touching the string-typed prop; subtitles that
                            are plain labels (project name, chat name) have
                            no shortcodes and take the component's fast
                            path. */}
                        <EmojiText text={subtitle} />
                    </Typography>
                ) : null}
            </Box>
            <Typography
                level="body-xs"
                sx={{
                    flexShrink: 0,
                    color: isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)",
                }}
            >
                {formatRelative(timestamp, relativeMessages)}
            </Typography>
        </>
    );
    if (!avatarIsButton) {
        return (
            <Clickable sx={rowSx} onActivate={onClick}>
                {content}
            </Clickable>
        );
    }
    return (
        <Box sx={{ ...rowSx, position: "relative" }}>
            {/* Named by what the row shows; it covers the row, focus ring included. */}
            <Clickable
                aria-labelledby={contentId}
                sx={{ position: "absolute", inset: 0 }}
                onActivate={onClick}
            />
            {/* Presses pass through to the button below, except on the avatar's own. */}
            <Box
                id={contentId}
                sx={{
                    position: "relative",
                    display: "flex",
                    alignItems: "center",
                    gap: 1.25,
                    flex: 1,
                    minWidth: 0,
                    pointerEvents: "none",
                    '& [role="button"]': { pointerEvents: "auto" },
                }}
            >
                {content}
            </Box>
        </Box>
    );
};

// Small colored chip used by Thread / Milestone / Note-type indicators.
const SmallChip = ({
    icon,
    label,
    color,
    isDark,
}: {
    icon?: React.ReactNode;
    label: string;
    color: { light: string; dark: string };
    isDark: boolean;
}) => {
    const c = isDark ? color.dark : color.light;
    return (
        <Chip
            size="sm"
            startDecorator={icon}
            variant="soft"
            sx={{
                "--Chip-paddingInline": "6px",
                "--Chip-minHeight": "18px",
                fontSize: "0.65rem",
                fontWeight: 600,
                color: c,
                bgcolor: isDark ? `${c}22` : `${c}1a`,
                border: `1px solid ${isDark ? `${c}33` : `${c}26`}`,
            }}
        >
            {label}
        </Chip>
    );
};

const CHIP_COLORS = {
    thread: { light: "#0ea5e9", dark: "#38bdf8" },
    milestone: { light: "var(--gp-brand-700)", dark: "var(--gp-brandalt-400)" },
} as const;

export const HistoryModal = ({
    open,
    onClose,
    useCM,
    useTM,
    onOpenChat,
    onOpenThread,
    onOpenTask,
    onOpenMilestone,
    onOpenNote,
}: Props) => {
    const { mode } = useColorScheme();
    const theme = useTheme();
    const { t } = useTranslation(withHistory);
    const isDark = mode === "dark";
    const { myself, teamMemberProfiles } = useAvatarContext();
    const { chatsEntries, tasksEntries, notesEntries, clear } = useHistory();
    const [tab, setTab] = useState<HistoryTabKey>("chats");

    // Both sides are now the v3 UUID string: `AllChatProps.chatId` post-flip
    // and `HistoryEntry.chatId` normalized on read (see `readId`).
    const findChat = (chatType: number, chatId: string): AllChatProps | undefined =>
        useCM.allChats.find((c) => c.chatType === chatType && c.chatId === chatId);

    // A multi-person DM has no stored title, so what was recorded is empty: name it the way the
    // chat list does. Without the chat (left, not loaded) the recorded text is all there is.
    const mdmName = (chat: AllChatProps | undefined): string =>
        chat?.chatType === 4 ? mdmChatName(chat.mdmMembers, myself, teamMemberProfiles) : "";

    // "GIF" / "Image" / … for a chat whose latest message is media-only
    // and so has no preview text at all. `undefined` (not "") so the
    // subtitle line stays absent when there's nothing to say.
    const chatMediaLabel = (chat: AllChatProps | undefined): string | undefined => {
        const kind = derivePreviewMediaKind(chat?.latestMessage?.content);
        return kind ? t.chat.sidebar[MEDIA_LABEL_KEYS[kind]] : undefined;
    };

    // A rule's "moved a task" line, worded for the viewer as in the sidebar (MIP-2535).
    const foldedPreview = useFoldedPreview();
    const chatPreviewText = (chat: AllChatProps | undefined): string | undefined => {
        const latest = chat?.latestMessage;
        // What a blocked person says is folded, here as in the sidebar.
        const folded =
            chat && latest?.taskId == null
                ? foldedPreview(chat.chatType, latest?.sender, latest?.fromBlocked)
                : null;
        if (folded) return folded;
        const ruleMove = latest?.ruleMove;
        return ruleMove
            ? ruleMovePreviewText(ruleMove, t.chat.ruleMoveNotice)
            : chat?.latestMessageText;
    };

    const renderEntry = (entry: HistoryEntry) => {
        switch (entry.kind) {
            case "chat": {
                const chat = findChat(entry.chatType, entry.chatId);
                // Per-message rows (recorded from `/message/:id` URLs)
                // show that message's text — that's the whole point of
                // having a separate row per message. If the lookup
                // didn't find the bubble (offline IDB miss), fall back
                // to a "Message #id" stub so the row still reads as
                // distinct from neighboring rows in the same chat.
                // Plain chat rows mirror the sidebar's
                // `ChatListItemMessage` and show `latestMessageText` —
                // including its media fallback, so a chat whose latest
                // message is a GIF gets the same label there and here
                // instead of losing its subtitle line. (Per-message rows
                // can't do this: a `HistoryEntry` persists only text, no
                // blocks — they fall back to the "Message #id" stub.)
                const subtitle =
                    entry.messageId != null
                        ? entry.messageText ||
                          fmt(t.history.messageNumber, { id: entry.messageId })
                        : chatPreviewText(chat) || chatMediaLabel(chat);
                return (
                    <HistoryRow
                        key={`chat-${entry.chatType}-${entry.chatId}-${entry.messageId ?? 0}-${entry.openedAt}`}
                        avatar={renderChatAvatar(entry.chatType, chat, isDark)}
                        avatarIsButton={entry.chatType === 4 && !!chat}
                        isDark={isDark}
                        label={mdmName(chat) || entry.label}
                        relativeMessages={t.history.relative}
                        subtitle={subtitle}
                        timestamp={entry.openedAt}
                        onClick={() => onOpenChat(entry)}
                    />
                );
            }
            case "thread": {
                const chat = findChat(entry.chatType, entry.chatId);
                // Prefer the deep-linked in-thread message text; fall
                // back to the parent-message text (the bubble the
                // thread hangs off of) for thread rows without a
                // specific message focus.
                const subtitle =
                    entry.messageId != null
                        ? entry.messageText ||
                          fmt(t.history.messageNumber, { id: entry.messageId })
                        : entry.parentMessageText || undefined;
                return (
                    <HistoryRow
                        key={`thread-${entry.chatType}-${entry.chatId}-${entry.threadId}-${entry.messageId ?? 0}-${entry.openedAt}`}
                        avatar={renderChatAvatar(entry.chatType, chat, isDark)}
                        avatarIsButton={entry.chatType === 4 && !!chat}
                        isDark={isDark}
                        label={mdmName(chat) || entry.label}
                        relativeMessages={t.history.relative}
                        subtitle={subtitle}
                        timestamp={entry.openedAt}
                        chips={
                            <SmallChip
                                color={CHIP_COLORS.thread}
                                icon={<ForumRoundedIcon sx={{ fontSize: 12 }} />}
                                isDark={isDark}
                                label={t.history.types.thread}
                            />
                        }
                        chipsBeforeLabel
                        onClick={() => onOpenThread(entry)}
                    />
                );
            }
            case "task": {
                const liveTask = useTM.allTasks.find((t) => Number(t.id) === Number(entry.taskId));
                const status = liveTask?.status ?? null;
                return (
                    <HistoryRow
                        key={`task-${entry.taskId}-${entry.openedAt}`}
                        avatar={renderProjectAvatar(useCM.allChats, entry.projectId, isDark)}
                        chips={status ? <StatusLabel status={status} /> : null}
                        isDark={isDark}
                        label={entry.label}
                        relativeMessages={t.history.relative}
                        subtitle={entry.projectName || undefined}
                        timestamp={entry.openedAt}
                        chipsBeforeLabel
                        onClick={() => onOpenTask(entry)}
                    />
                );
            }
            case "milestone": {
                return (
                    <HistoryRow
                        key={`milestone-${entry.milestoneId}-${entry.openedAt}`}
                        avatar={renderProjectAvatar(useCM.allChats, entry.projectId, isDark)}
                        isDark={isDark}
                        label={entry.label}
                        relativeMessages={t.history.relative}
                        subtitle={entry.projectName || undefined}
                        timestamp={entry.openedAt}
                        chips={
                            <SmallChip
                                color={CHIP_COLORS.milestone}
                                icon={<FlagRoundedIcon sx={{ fontSize: 12 }} />}
                                isDark={isDark}
                                label={t.history.types.milestone}
                            />
                        }
                        chipsBeforeLabel
                        onClick={() => onOpenMilestone(entry)}
                    />
                );
            }
            case "note": {
                const visual = NOTE_TYPE_VISUAL[entry.noteType];
                const noteChat =
                    entry.noteType === 3 && entry.chatType != null && entry.chatId != null
                        ? findChat(entry.chatType, entry.chatId)
                        : undefined;
                const subtitle =
                    entry.noteType === 2
                        ? [entry.projectName, entry.taskTitle].filter(Boolean).join(" · ") || null
                        : entry.noteType === 3
                          ? mdmName(noteChat) || entry.chatName || null
                          : // Team notes show their folder, the way a task
                            // note shows its project.
                            entry.noteType === 8
                            ? entry.folderName || null
                            : null;
                // Mirror the avatar a user sees in the originating
                // surface: personal notes -> their own avatar; task
                // notes -> the task's project image; chat notes ->
                // the chat's avatar (DM partner / GM-MDM-PM image).
                let noteAvatar: React.ReactNode;
                if (entry.noteType === 8) {
                    // A team note belongs to the team, not to you — the
                    // owner avatar would be misleading here.
                    noteAvatar = (
                        <GroupOrProjectAvatar
                            isDark={isDark}
                            src={undefined}
                            fallback={
                                <GroupsRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />
                            }
                        />
                    );
                } else if (entry.noteType === 1 || entry.noteType === 4) {
                    noteAvatar = (
                        <UserAvatar clickable={false} size={AVATAR_SIZE} userId={myself.userId} />
                    );
                } else if (entry.noteType === 2) {
                    noteAvatar = renderProjectAvatar(useCM.allChats, entry.projectId, isDark);
                } else if (
                    entry.noteType === 3 &&
                    entry.chatType != null &&
                    entry.chatId != null
                ) {
                    noteAvatar = renderChatAvatar(entry.chatType, noteChat, isDark);
                } else {
                    noteAvatar = (
                        <GroupOrProjectAvatar
                            isDark={isDark}
                            src={undefined}
                            fallback={
                                <NoteAltRoundedIcon sx={{ fontSize: AVATAR_FALLBACK_ICON_SIZE }} />
                            }
                        />
                    );
                }
                return (
                    <HistoryRow
                        key={`note-${entry.noteType}-${entry.noteId}-${entry.openedAt}`}
                        avatar={noteAvatar}
                        isDark={isDark}
                        label={entry.label}
                        relativeMessages={t.history.relative}
                        subtitle={subtitle || undefined}
                        timestamp={entry.openedAt}
                        avatarIsButton={
                            entry.noteType === 3 &&
                            entry.chatType === 4 &&
                            entry.chatId != null &&
                            !!findChat(4, entry.chatId)
                        }
                        chips={
                            visual || isHtmlNote(entry) ? (
                                <>
                                    {visual && (
                                        <SmallChip
                                            color={{ light: visual.light, dark: visual.dark }}
                                            icon={visual.icon}
                                            isDark={isDark}
                                            label={t.history.types[visual.labelKey]}
                                        />
                                    )}
                                    <HtmlNoteChipFor note={entry} />
                                </>
                            ) : null
                        }
                        chipsBeforeLabel
                        onClick={() => onOpenNote(entry)}
                    />
                );
            }
        }
    };

    return (
        <ModalFrame
            closeLabel={t.history.close}
            height={HISTORY_HEIGHT}
            icon={<HistoryRoundedIcon />}
            open={open}
            size="lg"
            title={t.history.title}
            // Where Joy's own modals sit (this dialog never set a layer).
            zIndex={theme.zIndex.modal}
            actions={
                <Button color="neutral" size="sm" variant="plain" onClick={clear}>
                    {t.history.clear}
                </Button>
            }
            fillBody
            headerDivider
            onClose={onClose}
        >
            <Tabs
                sx={{ bgcolor: "transparent", flex: "1 1 auto", minHeight: 0 }}
                value={tab}
                onChange={(_e, v) => {
                    if (typeof v === "string") setTab(v as HistoryTabKey);
                }}
            >
                <TabList sx={{ gap: 0.5, mb: 1.5, flexShrink: 0 }}>
                    <Tab sx={TAB_SX} value="chats">
                        <ChatBubbleOutlineRoundedIcon sx={TAB_ICON_SX} />
                        {t.history.tabs.chats}
                    </Tab>
                    <Tab sx={TAB_SX} value="tasks">
                        <AssignmentRoundedIcon sx={TAB_ICON_SX} />
                        {t.history.tabs.tasks}
                    </Tab>
                    <Tab sx={TAB_SX} value="notes">
                        <NoteAltRoundedIcon sx={TAB_ICON_SX} />
                        {t.history.tabs.notes}
                    </Tab>
                </TabList>

                <TabPanel sx={PANEL_SX} value="chats">
                    <Stack spacing={0.25}>
                        {chatsEntries.length === 0 ? (
                            <EmptyState
                                body={t.history.emptyChats}
                                data-empty="history-chats"
                                icon={<HistoryRoundedIcon />}
                                title={t.history.emptyTitle}
                            />
                        ) : (
                            chatsEntries.map(renderEntry)
                        )}
                    </Stack>
                </TabPanel>
                <TabPanel sx={PANEL_SX} value="tasks">
                    <Stack spacing={0.25}>
                        {tasksEntries.length === 0 ? (
                            <EmptyState
                                body={t.history.emptyTasks}
                                data-empty="history-tasks"
                                icon={<HistoryRoundedIcon />}
                                title={t.history.emptyTitle}
                            />
                        ) : (
                            tasksEntries.map(renderEntry)
                        )}
                    </Stack>
                </TabPanel>
                <TabPanel sx={PANEL_SX} value="notes">
                    <Stack spacing={0.25}>
                        {notesEntries.length === 0 ? (
                            <EmptyState
                                body={t.history.emptyNotes}
                                data-empty="history-notes"
                                icon={<HistoryRoundedIcon />}
                                title={t.history.emptyTitle}
                            />
                        ) : (
                            notesEntries.map(renderEntry)
                        )}
                    </Stack>
                </TabPanel>
            </Tabs>
        </ModalFrame>
    );
};
