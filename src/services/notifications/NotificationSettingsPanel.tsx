import { ReactNode, useState } from "react";
import ExpandMoreRounded from "@mui/icons-material/ExpandMoreRounded";
import NotificationsActiveRounded from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsOffRounded from "@mui/icons-material/NotificationsOffRounded";
import {
    Box,
    Button,
    Chip,
    Divider,
    IconButton,
    Sheet,
    Stack,
    Switch,
    Typography,
} from "@mui/joy";

import { AppTooltip } from "../../components/ui/AppTooltip";
import { EmojiText } from "../../components/ui/emoji/EmojiText";
import { EmptyState } from "../../components/ui/feedback/EmptyState";
import { SettingRow } from "../../components/ui/settings/SettingRow";
import { chatDisplayName } from "../../features/chat/utils/chatDisplayName";
import { inWebPart } from "../../features/webPart/webPart";
import { fmt, Messages, useTranslation } from "../../i18n";
import { g as tokens } from "../../theme/tokens";
import { UserProps } from "../../types/admin";
import { AllChatProps } from "../../types/chat";
import { CATEGORY_BY_KEY, CATEGORY_GROUPS, CoarseGroup, NotificationCategory } from "./categories";
import { EMAIL_CATEGORIES, isEmailCategoryEnabled } from "./emailCategories";
import { LinkedAppRow } from "./LinkedAppRow";
import { NotificationPauseSection } from "./NotificationPausePicker";
import { useNotificationsContext } from "./notificationsContextState";
import { MutedChatRef, MutedTargetRef, MutedTargetType } from "./types";

// Group heading label — reuse the coarse category labels as the umbrella.
const groupLabel = (group: CoarseGroup, t: Messages): string => {
    const cats = t.services.notifications.categories;
    switch (group) {
        case "chats":
            return cats.chats;
        case "thread_replies":
            return cats.threadReplies;
        case "mentions":
            return cats.mentions;
        case "task_comments":
            return cats.taskComments;
        case "reactions":
            return cats.reactions;
        case "inbox":
            return cats.inbox;
        case "ai_apps":
            return cats.aiApps;
    }
};

// Per-category label/description resolved from the registry's i18n keys.
// Accept `string` (the registry's `key` field is typed `string`) and look
// up against loose records — the keys are guaranteed present in en, the
// typed `Messages` source.
const categoryLabel = (key: string, t: Messages): string => {
    const entry = CATEGORY_BY_KEY[key as NotificationCategory];
    const cats = t.services.notifications.categories as Record<string, string>;
    return (entry && cats[entry.labelKey]) || key;
};
const categoryDescription = (key: string, t: Messages): string => {
    const entry = CATEGORY_BY_KEY[key as NotificationCategory];
    const descs = t.services.notifications.settings.categoryDescriptions as Record<string, string>;
    return (entry && descs[entry.descriptionKey]) || "";
};

const labelForChatType = (chatType: number, t: Messages): string => {
    const labels = t.services.notifications.settingsChatType;
    switch (chatType) {
        case 1:
            return labels.direct;
        case 2:
            return labels.group;
        case 3:
            return labels.project;
        case 4:
            return labels.direct;
        default:
            return fmt(labels.fallback, { chatType });
    }
};

const labelForTargetType = (targetType: MutedTargetType, t: Messages): string => {
    const labels = t.services.notifications.settings.targetTypeLabels;
    return labels[targetType] ?? targetType;
};

// ---------------------------------------------------------------------------
// Naming the muted rows.
//
// A mute stores its label as a SNAPSHOT taken when you clicked the bell, so on
// its own it is both stale-able and — for the two unnamed chat kinds (DM and
// MDM, see `chatDisplayName`) — often empty. Empty meant the row rendered
// `chatId` / `targetId`, i.e. a raw UUID, which tells the user nothing about
// what they muted.
//
// So: resolve live off `allChats` where we can, fall back to the stored
// snapshot for a chat that is no longer in the list (left / deleted), and end
// on a human-readable generic. The id is never rendered — except a NUMERIC
// task/note id, which is the same user-facing "#42" handle those objects are
// referred to by elsewhere in the app.
// ---------------------------------------------------------------------------

type NameLookup = {
    allChats?: AllChatProps[];
    myself?: UserProps;
    teamMemberProfiles?: Record<string, UserProps>;
};

/** Live display name for a muted chat, or "" when nothing resolves. */
const resolveChatName = (
    chatType: number,
    chatId: string,
    storedName: string | undefined,
    { allChats, myself, teamMemberProfiles }: NameLookup
): string => {
    const live = allChats?.find(
        (c) => c.chatType === chatType && String(c.chatId) === String(chatId)
    );
    return chatDisplayName(live, myself, teamMemberProfiles) || storedName || "";
};

const mutedChatName = (m: MutedChatRef, lookup: NameLookup, t: Messages): string =>
    resolveChatName(m.chatType, m.chatId, m.chatName, lookup) ||
    t.services.notifications.settings.fallbackChatName;

/** Readable stand-in for a target whose label we never captured. */
const targetFallbackName = (target: MutedTargetRef, t: Messages): string => {
    const s = t.services.notifications.settings;
    // Tasks and notes are keyed by their integer PK, which IS the "#42" users
    // see on a task pill — readable, so worth showing. Threads and chats are
    // keyed by UUID, which is not.
    const numericId = /^\d+$/.test(target.targetId);
    switch (target.targetType) {
        case "task":
            return numericId
                ? fmt(s.fallbackTaskName, { id: target.targetId })
                : labelForTargetType("task", t);
        case "note":
            return numericId
                ? fmt(s.fallbackNoteName, { id: target.targetId })
                : labelForTargetType("note", t);
        case "thread":
            return s.fallbackThreadName;
        case "chat":
            return s.fallbackChatName;
    }
};

const mutedTargetName = (target: MutedTargetRef, lookup: NameLookup, t: Messages): string => {
    // A `chat` target names itself the same way the coarse muted-chats list
    // does — it is the same object, just muted through the finer API.
    if (target.targetType === "chat") {
        const live = resolveChatName(target.chatType ?? 0, target.targetId, target.label, lookup);
        if (live) return live;
    }
    return target.label || targetFallbackName(target, t);
};

/**
 * The title of a group that has sub-rows, as the button that shows or hides them (MIP-2059).
 * The group's own switch stays beside it: a button never holds the switch, and a click on the
 * description still flips the switch (see `toggleRowSwitch`). Collapsed by default, the sub-rows
 * are not mounted, so they are out of the tab order too. To add a collapsible group (the "What my
 * AI apps do" risky-only alerts of MIP-2009 will), pass its key to `GroupDisclosure`.
 */
const GroupDisclosure = ({
    open,
    onToggle,
    controlsId,
    children,
}: {
    open: boolean;
    onToggle: () => void;
    controlsId: string;
    children: ReactNode;
}) => (
    <Button
        aria-controls={open ? controlsId : undefined}
        aria-expanded={open}
        color="neutral"
        size="sm"
        variant="plain"
        startDecorator={
            <ExpandMoreRounded
                sx={{
                    fontSize: 20,
                    transform: open ? "none" : "rotate(-90deg)",
                    transition: `transform ${tokens.motion.fast}`,
                    "[dir='rtl'] &": { transform: open ? "none" : "rotate(90deg)" },
                }}
            />
        }
        sx={{
            alignSelf: "flex-start",
            minHeight: 0,
            px: 0.5,
            py: 0.25,
            ml: -0.5,
            maxWidth: "100%",
            justifyContent: "flex-start",
            textAlign: "start",
        }}
        data-group-disclosure
        onClick={onToggle}
    >
        {children}
    </Button>
);

/**
 * Self-contained notification settings UI. Drops into any modal/page that
 * lives inside `<NotificationsProvider>`. Renders nothing if no provider is
 * mounted.
 *
 * The three optional props exist ONLY to name the muted lists (see
 * `resolveChatName`) — they are how a muted DM/MDM gets called what the
 * sidebar calls it instead of showing its UUID. All optional so the panel
 * still renders standalone; without them it falls back to the label stored at
 * mute time, and then to a generic.
 */
type NotificationSettingsPanelProps = {
    allChats?: AllChatProps[];
    myself?: UserProps;
    teamMemberProfiles?: Record<string, UserProps>;
};

export const NotificationSettingsPanel = ({
    allChats,
    myself,
    teamMemberProfiles,
}: NotificationSettingsPanelProps = {}) => {
    const ctx = useNotificationsContext();
    const { t } = useTranslation();
    const nameLookup: NameLookup = { allChats, myself, teamMemberProfiles };
    // Which groups show their sub-rows. Empty = every group collapsed (the default).
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const toggleGroup = (key: string) => setExpanded((cur) => ({ ...cur, [key]: !cur[key] }));
    if (!ctx) return null;

    const {
        preferences,
        permission,
        requestPermission,
        setMasterEnabled,
        setEmailEnabled,
        setEmailCategoryEnabled,
        setGroupEnabled,
        setSubCategoryEnabled,
        unmute,
        unmuteTarget,
        linkedApp,
    } = ctx;

    const masterDisabled = !preferences.masterEnabled;
    const settingsMessages = t.services.notifications.settings;
    const permissionLabel = settingsMessages.permissionStates[permission];

    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <SettingRow
                alignItems="center"
                direction="row"
                guideId="notifications.master"
                justifyContent="space-between"
                spacing={1}
                sx={{ mb: 1 }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                        {preferences.masterEnabled ? (
                            <NotificationsActiveRounded />
                        ) : (
                            <NotificationsOffRounded />
                        )}
                        <Typography level="title-md">{settingsMessages.heading}</Typography>
                    </Stack>
                    <Typography level="body-xs">{settingsMessages.description}</Typography>
                </Box>
                <Switch
                    checked={preferences.masterEnabled}
                    slotProps={{ input: { "aria-label": settingsMessages.heading } }}
                    onChange={(e) => setMasterEnabled(e.target.checked)}
                />
            </SettingRow>

            {/* Pause notifications (Slack-style DND / snooze). Placed near the
                master switch — it's the most-reached-for control — and reads
                the pause API straight off `ctx` (NotificationsState extends
                NotificationPauseState). */}
            <Divider sx={{ mb: 1.5 }} />
            <NotificationPauseSection pause={ctx} />

            {/* Permission state */}
            <Divider sx={{ mt: 1.5 }} />
            {/* The page of the phone app shows no notifications: the app does (MIP-3500). */}
            {!inWebPart() && (
                <Stack
                    alignItems="center"
                    direction="row"
                    spacing={1}
                    sx={{ mb: 1.5, flexWrap: "wrap" }}
                >
                    <Typography level="body-sm">
                        {settingsMessages.browserPermissionLabel}
                    </Typography>
                    <Chip
                        size="sm"
                        variant="soft"
                        color={
                            permission === "granted"
                                ? "success"
                                : permission === "denied"
                                  ? "danger"
                                  : permission === "unsupported"
                                    ? "neutral"
                                    : "warning"
                        }
                    >
                        {permissionLabel}
                    </Chip>
                    {permission === "default" && (
                        <Button size="sm" onClick={requestPermission}>
                            {settingsMessages.allow}
                        </Button>
                    )}
                </Stack>
            )}
            <LinkedAppRow state={linkedApp} />

            <Divider />

            {/* Category groups: each group is a master switch (drives the
                coarse boolean); the mentions group also exposes per-surface
                sub-toggles (driven by categorySettings). */}
            <Stack spacing={1} sx={{ mt: 1.5, opacity: masterDisabled ? 0.5 : 1 }}>
                {CATEGORY_GROUPS.map((g, idx) => {
                    const groupOn = g.field
                        ? preferences[g.field]
                        : (preferences.categorySettings[g.entries[0].key] ??
                          g.entries[0].defaultEnabled);
                    // Sub-toggles to render under this group (single-sub
                    // groups hide their lone member — the group toggle is it).
                    const subEntries = g.entries.filter((e) => !e.hideSubToggle);
                    // For a single-sub group, surface that entry's description
                    // on the group row. Mentions covers many places, so it has
                    // its own description (MIP-3073).
                    const headRowDesc =
                        g.group === "mentions"
                            ? settingsMessages.categoryDescriptions.mentions
                            : categoryDescription(g.entries[0].key, t);
                    return (
                        <Box key={g.group}>
                            <SettingRow
                                alignItems="center"
                                direction="row"
                                disabled={masterDisabled}
                                guideId="notifications.group"
                                justifyContent="space-between"
                                spacing={2}
                            >
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                    {subEntries.length > 0 ? (
                                        <GroupDisclosure
                                            controlsId={`notif-sub-${g.group}`}
                                            open={!!expanded[g.group]}
                                            onToggle={() => toggleGroup(g.group)}
                                        >
                                            <Typography level="title-sm">
                                                {groupLabel(g.group, t)}
                                            </Typography>
                                        </GroupDisclosure>
                                    ) : (
                                        <Typography level="title-sm">
                                            {groupLabel(g.group, t)}
                                        </Typography>
                                    )}
                                    <Typography level="body-xs">{headRowDesc}</Typography>
                                </Box>
                                <Switch
                                    checked={groupOn}
                                    disabled={masterDisabled}
                                    slotProps={{
                                        input: { "aria-label": groupLabel(g.group, t) },
                                    }}
                                    onChange={(e) => setGroupEnabled(g.group, e.target.checked)}
                                />
                            </SettingRow>

                            {subEntries.length > 0 && expanded[g.group] && (
                                <Stack
                                    id={`notif-sub-${g.group}`}
                                    spacing={0}
                                    sx={{ mt: 0.5, pl: 2 }}
                                >
                                    {subEntries.map((entry) => {
                                        const subOn =
                                            preferences.categorySettings[entry.key] ??
                                            entry.defaultEnabled;
                                        return (
                                            <SettingRow
                                                key={entry.key}
                                                alignItems="center"
                                                direction="row"
                                                disabled={masterDisabled || !groupOn}
                                                guideId="notifications.category"
                                                justifyContent="space-between"
                                                spacing={2}
                                            >
                                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                                    <Typography level="body-sm">
                                                        {categoryLabel(entry.key, t)}
                                                    </Typography>
                                                    <Typography level="body-xs">
                                                        {categoryDescription(entry.key, t)}
                                                    </Typography>
                                                </Box>
                                                <Switch
                                                    checked={subOn}
                                                    disabled={masterDisabled || !groupOn}
                                                    size="sm"
                                                    slotProps={{
                                                        input: {
                                                            "aria-label": `${groupLabel(g.group, t)}: ${categoryLabel(entry.key, t)}`,
                                                        },
                                                    }}
                                                    onChange={(e) =>
                                                        setSubCategoryEnabled(
                                                            entry.key as NotificationCategory,
                                                            e.target.checked
                                                        )
                                                    }
                                                />
                                            </SettingRow>
                                        );
                                    })}
                                </Stack>
                            )}

                            {idx < CATEGORY_GROUPS.length - 1 && <Divider sx={{ mt: 1.5 }} />}
                        </Box>
                    );
                })}
            </Stack>

            {/* Email channel: independent master + per-category toggles
                writing `email:`-prefixed SERVER-vocabulary keys into the
                same categorySettings map (see emailCategories.ts for the
                vocabulary trap). The coarse group switches above still
                hard-gate email server-side, so a group turned off also
                silences its emails. */}
            <Divider sx={{ mt: 2 }} />
            <SettingRow
                alignItems="center"
                direction="row"
                disabled={masterDisabled}
                guideId="notifications.email"
                justifyContent="space-between"
                spacing={2}
                sx={{ mt: 1.5, opacity: masterDisabled ? 0.5 : 1 }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <GroupDisclosure
                        controlsId="notif-sub-email"
                        open={!!expanded.email}
                        onToggle={() => toggleGroup("email")}
                    >
                        <Typography level="title-sm">{settingsMessages.emailHeading}</Typography>
                    </GroupDisclosure>
                    <Typography level="body-xs">{settingsMessages.emailDescription}</Typography>
                </Box>
                <Switch
                    checked={preferences.emailEnabled}
                    disabled={masterDisabled}
                    slotProps={{ input: { "aria-label": settingsMessages.emailHeading } }}
                    onChange={(e) => setEmailEnabled(e.target.checked)}
                />
            </SettingRow>
            {expanded.email && (
                <Stack
                    id="notif-sub-email"
                    spacing={0}
                    sx={{
                        mt: 0.5,
                        pl: 2,
                        opacity: masterDisabled || !preferences.emailEnabled ? 0.5 : 1,
                    }}
                >
                    {EMAIL_CATEGORIES.map((entry) => {
                        const on = isEmailCategoryEnabled(preferences.categorySettings, entry);
                        const labels = t.services.notifications.emailCategories as Record<
                            string,
                            string
                        >;
                        return (
                            <SettingRow
                                key={entry.serverKey}
                                alignItems="center"
                                direction="row"
                                disabled={masterDisabled || !preferences.emailEnabled}
                                guideId="notifications.emailCategory"
                                justifyContent="space-between"
                                spacing={2}
                            >
                                <Typography level="body-sm" sx={{ minWidth: 0, flex: 1 }}>
                                    {labels[entry.labelKey] || entry.serverKey}
                                </Typography>
                                <Switch
                                    checked={on}
                                    disabled={masterDisabled || !preferences.emailEnabled}
                                    size="sm"
                                    slotProps={{
                                        input: {
                                            "aria-label": `${settingsMessages.emailHeading}: ${labels[entry.labelKey] || entry.serverKey}`,
                                        },
                                    }}
                                    onChange={(e) =>
                                        setEmailCategoryEnabled(entry.serverKey, e.target.checked)
                                    }
                                />
                            </SettingRow>
                        );
                    })}
                </Stack>
            )}

            {/* Muted chats */}
            <Divider sx={{ mt: 2 }} />
            <Typography level="title-sm" sx={{ mt: 1.5, mb: 0.5 }}>
                {fmt(settingsMessages.mutedChatsHeading, {
                    count: preferences.mutedChats.length,
                })}
            </Typography>
            {preferences.mutedChats.length === 0 ? (
                <EmptyState
                    body={settingsMessages.noMutedChats}
                    data-empty="muted-chats"
                    size="xs"
                />
            ) : (
                <Stack spacing={0.75} sx={{ mt: 0.5 }}>
                    {preferences.mutedChats.map((m) => {
                        const displayName = mutedChatName(m, nameLookup, t);
                        return (
                            <SettingRow
                                key={`${m.chatType}:${m.chatId}`}
                                alignItems="center"
                                direction="row"
                                guideId="notifications.mutedChat"
                                justifyContent="space-between"
                                spacing={1}
                                sx={{
                                    px: 1.25,
                                    py: 0.5,
                                    borderRadius: "md",
                                    bgcolor: "background.level1",
                                }}
                                filled
                            >
                                <Stack
                                    alignItems="center"
                                    direction="row"
                                    spacing={1}
                                    sx={{ minWidth: 0, flex: 1 }}
                                >
                                    <Chip size="sm" variant="soft">
                                        {labelForChatType(m.chatType, t)}
                                    </Chip>
                                    <Stack sx={{ minWidth: 0 }}>
                                        <AppTooltip title={displayName}>
                                            <Typography
                                                level="body-sm"
                                                sx={{ fontWeight: 600 }}
                                                noWrap
                                            >
                                                <EmojiText text={displayName} />
                                            </Typography>
                                        </AppTooltip>
                                    </Stack>
                                </Stack>
                                <IconButton
                                    size="sm"
                                    variant="plain"
                                    aria-label={fmt(settingsMessages.unmuteAriaLabel, {
                                        name: displayName,
                                    })}
                                    onClick={() => unmute(m.chatType, m.chatId)}
                                >
                                    <NotificationsActiveRounded />
                                </IconButton>
                            </SettingRow>
                        );
                    })}
                </Stack>
            )}

            {/* Muted items (per-object: threads / tasks / notes) */}
            <Divider sx={{ mt: 2 }} />
            <Typography level="title-sm" sx={{ mt: 1.5, mb: 0.5 }}>
                {fmt(settingsMessages.mutedTargetsHeading, {
                    count: preferences.mutedTargets.length,
                })}
            </Typography>
            {preferences.mutedTargets.length === 0 ? (
                <EmptyState
                    body={settingsMessages.noMutedTargets}
                    data-empty="muted-targets"
                    size="xs"
                />
            ) : (
                <Stack spacing={0.75} sx={{ mt: 0.5 }}>
                    {preferences.mutedTargets.map((target) => {
                        const displayName = mutedTargetName(target, nameLookup, t);
                        return (
                            <SettingRow
                                // `noteType` is part of a note target's
                                // identity, so it belongs in the key too:
                                // personal note 42 and task note 42 are two
                                // different rows in this list.
                                key={`${target.targetType}:${target.targetId}:${target.noteType ?? ""}`}
                                alignItems="center"
                                direction="row"
                                guideId="notifications.mutedItem"
                                justifyContent="space-between"
                                spacing={1}
                                sx={{
                                    px: 1.25,
                                    py: 0.5,
                                    borderRadius: "md",
                                    bgcolor: "background.level1",
                                }}
                                filled
                            >
                                <Stack
                                    alignItems="center"
                                    direction="row"
                                    spacing={1}
                                    sx={{ minWidth: 0, flex: 1, flexWrap: "wrap" }}
                                >
                                    <Chip size="sm" variant="soft">
                                        {labelForTargetType(target.targetType, t)}
                                    </Chip>
                                    <AppTooltip title={displayName}>
                                        <Typography
                                            level="body-sm"
                                            sx={{ fontWeight: 600, minWidth: 0 }}
                                            noWrap
                                        >
                                            <EmojiText text={displayName} />
                                        </Typography>
                                    </AppTooltip>
                                    {/* Optional category scope. Absent = all. */}
                                    {target.categories?.map((c) => (
                                        <Chip key={c} color="neutral" size="sm" variant="outlined">
                                            {categoryLabel(c, t)}
                                        </Chip>
                                    ))}
                                </Stack>
                                <IconButton
                                    size="sm"
                                    variant="plain"
                                    aria-label={fmt(settingsMessages.unmuteAriaLabel, {
                                        name: displayName,
                                    })}
                                    onClick={() =>
                                        unmuteTarget(
                                            target.targetType,
                                            target.targetId,
                                            target.noteType
                                        )
                                    }
                                >
                                    <NotificationsActiveRounded />
                                </IconButton>
                            </SettingRow>
                        );
                    })}
                </Stack>
            )}
        </Sheet>
    );
};
