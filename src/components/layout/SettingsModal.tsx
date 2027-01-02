import { ElementType, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import EmojiEmotionsRoundedIcon from "@mui/icons-material/EmojiEmotionsRounded";
import ExtensionRoundedIcon from "@mui/icons-material/ExtensionRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import HubRoundedIcon from "@mui/icons-material/HubRounded";
import KeyboardRoundedIcon from "@mui/icons-material/KeyboardRounded";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import PaletteRoundedIcon from "@mui/icons-material/PaletteRounded";
import PlaylistAddCheckRoundedIcon from "@mui/icons-material/PlaylistAddCheckRounded";
import PrivacyTipRoundedIcon from "@mui/icons-material/PrivacyTipRounded";
import ReplyRoundedIcon from "@mui/icons-material/ReplyRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import SettingsBrightnessRoundedIcon from "@mui/icons-material/SettingsBrightnessRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import TerminalRoundedIcon from "@mui/icons-material/TerminalRounded";
import ViewSidebarRoundedIcon from "@mui/icons-material/ViewSidebarRounded";
import ViewStreamRoundedIcon from "@mui/icons-material/ViewStreamRounded";
import WorkspacePremiumRoundedIcon from "@mui/icons-material/WorkspacePremiumRounded";
import WrapTextIcon from "@mui/icons-material/WrapText";
import {
    Box,
    Button,
    Checkbox,
    Divider,
    IconButton,
    Option,
    Select,
    Sheet,
    Stack,
    Switch,
    Tab,
    TabList,
    TabPanel,
    Tabs,
    Typography,
} from "@mui/joy";
import { useColorScheme, useTheme } from "@mui/joy/styles";

import { useAuth } from "../../context/authState";
import { ContentLengthSection } from "../../features/genos/ContentLengthSection";
import { GenosSettingsPanel } from "../../features/genos/memory/GenosSettingsPanel";
import { HuddleSettingsSection } from "../../features/huddle/HuddleSettingsSection";
import { useHuddlesOn } from "../../features/huddle/liveHuddles";
import { ConnectionsSection } from "../../features/integrations/components/ConnectionsSection";
import { GithubRepoAccessSection } from "../../features/integrations/components/GithubRepoAccessSection";
import { ReconnectGoogleCalendarButton } from "../../features/integrations/components/ReconnectGoogleCalendarButton";
import { OAUTH_INTEGRATIONS_ENABLED } from "../../features/integrations/featureFlags";
import { listCalendars } from "../../features/integrations/services/calendar";
import {
    findGoogleConnection,
    hasCalendarScope,
    hasGithubAppConnection,
    isGithubConnected,
    listConnections,
} from "../../features/integrations/services/connections";
import { redirectToOAuthConnect } from "../../features/integrations/services/oauth";
import { AllowedWordsSection } from "../../features/safety/AllowedWordsSection";
import { allowedWordsTeam } from "../../features/safety/allowedWordsTeam";
import { BlockedPeopleSection } from "../../features/safety/BlockedPeopleSection";
import { PasskeySection } from "../../features/security/PasskeySection";
import { SignedInPhonesSection } from "../../features/security/SignedInPhonesSection";
import { TwoFactorSection } from "../../features/security/TwoFactorSection";
import { hasAppBar, useAppBar } from "../../features/webPart/appBar";
import { canBuyHere, inWebPart } from "../../features/webPart/webPart";
import { useAnalyticsPreferences } from "../../hooks/common/analyticsPreferenceState";
import {
    MAX_PINNED_BUBBLE_ACTIONS,
    PINNABLE_BUBBLE_ACTIONS,
    PinnableBubbleAction,
    useBubbleActionsPreference,
} from "../../hooks/common/bubbleActionsPreferenceState";
import {
    BubbleStyle,
    useBubbleStylePreference,
} from "../../hooks/common/bubbleStylePreferenceState";
import { useDoubleClickTodoPreference } from "../../hooks/common/doubleClickTodoPreferenceState";
import { useQuickAddRequiredFieldsPreference } from "../../hooks/common/quickAddRequiredFieldsPreferenceState";
import { useQuickReactionsPreference } from "../../hooks/common/quickReactionsState";
import { useSpotlightPreferences } from "../../hooks/common/spotlightPreferencesState";
import { ThemePreference, useThemePreference } from "../../hooks/common/themePreferenceContext";
import { useAutoCloseOnPrMergePreference } from "../../hooks/common/useAutoCloseOnPrMergePreference";
import { useAutoSyncCalendarPreference } from "../../hooks/common/useAutoSyncCalendarPreference";
import { useIsDemoUser } from "../../hooks/common/useIsDemoUser";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { useLlmModelPreference } from "../../hooks/common/useLlmModelPreference";
import {
    HIDEABLE_SIDEBAR_ITEMS,
    SidebarItemKey,
    useSidebarVisibility,
} from "../../hooks/common/useSidebarVisibility";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, Locale, useTranslation } from "../../i18n";
import { withSettings, type SettingsMessages } from "../../i18n/sections/settings";
import type { SettingsTabKey } from "../../manual/settingsMap";
import { SubscriptionTier } from "../../services/agentApi";
import { NotificationSettingsPanel } from "../../services/notifications/NotificationSettingsPanel";
import { useColorTheme } from "../../theme/colorThemeState";
import { THEME_IDS, themeSwatch } from "../../theme/themePalettes";
import { g } from "../../theme/tokens";
import { closeModalPages, pushModalPage, subscribeModalHistory } from "../../utils/modalHistory";
import { AppTooltip } from "../ui/AppTooltip";
import { EmojiGlyph } from "../ui/emoji/EmojiGlyph";
import { EmojiPicker } from "../ui/emoji/EmojiPicker";
import { cueMask } from "../ui/feedback/cueMask";
import { ModalFrame } from "../ui/modal/ModalFrame";
import {
    NAV_HOVER_MEDIA,
    NAV_ICON_SIZE,
    NAV_PAD_X,
    navFocusSx,
    navRowSx,
} from "../ui/nav/navStyles";
import { SettingRow } from "../ui/settings/SettingRow";
import { TOUCH_TARGET } from "../ui/touchTargets";
import { AccountSettingsSection } from "./AccountSettingsSection";
import { OPEN_AI_APPS_EVENT, OPEN_PLAN_EVENT } from "./connectAppPanelHelpers";
import { ConnectedAppsSection } from "./ConnectedAppsSection";
import { DensitySetting } from "./DensitySetting";
import { DeveloperSettingsSection } from "./DeveloperSettingsSection";
import { MentionGroupsPanel } from "./MentionGroupsPanel";
import { SchedulesSection } from "./schedules/SchedulesSection";
import { AiCreditUsageSection } from "./settings/AiCreditUsageSection";
import { CreditUsageSection } from "./settings/CreditBalance";
import { KeyboardShortcutsSection } from "./settings/KeyboardShortcutsSection";
import { PlanUsageSection } from "./settings/PlanUsageSection";
import { TeamEmojiPanel } from "./TeamEmojiPanel";

// The owner name of Settings' browser-history entries (MIP-2376).
const SETTINGS_HISTORY_OWNER = "settings-modal";

type Props = {
    open: boolean;
    onClose: () => void;
    // The tab to show when the modal opens (MIP-1613: Connect Claude opens AI apps).
    initialTab?: SettingsTabKey;
    // The following are consumed by the Mention groups tab — the panel
    // reads team members from `useTEM` for the add-member picker, and
    // forwards `myself` / `setMyself` / `socket` / `useCM` / `useUISM`
    // down to `AvatarWithStatus`. The Account tab also reads `myself`
    // for the team list it lets you leave.
    useTEM?: import("../../hooks/common/useTeamManagement").TeamManagementState;
    myself?: import("../../types/admin").UserProps;
    setMyself?: (value: import("../../types/admin").UserProps) => void;
    socket?: import("socket.io-client").Socket | null;
    useCM?: import("../../hooks/chats/useChatManagement").ChatManagementState;
    useUISM?: import("../../hooks/common/useUIStateManagement").UIStateManagementState;
};

// The vertical rail's tab (a Joy `Tab`, so arrow keys, roles and the
// horizontal mobile strip keep working) wearing the shared sidebar-row look
// (MIP-1127): density height, radius sm, the accent tint when selected, the
// token focus ring. It cannot be a `NavItem` (that is a list row), so it takes
// the same style from `navRowSx`; nothing here restates a colour or a size.
const NAV_ROW = navRowSx();
/** The Settings card's height on a screen tall enough for it; shorter screens fill. */
const SETTINGS_HEIGHT = 760;

const SIDEBAR_TAB_SX = {
    ...NAV_ROW,
    ...navFocusSx,
    // MUST stay here, on the Tab's own `sx`, and MUST stay unconditional.
    //
    // Joy's Tab root sets `flex: 'initial'` (Tab.js), which is shorthand
    // for `0 1 auto` — i.e. flex-shrink 1. In the horizontal mobile strip
    // that let ten tabs squeeze to ~34px each and their labels collided.
    // The same declaration on the TabList (`& > *`) LOSES: equal
    // specificity, and the child's own emotion class is injected after the
    // parent's. `sx` on the Tab itself is applied last, so it wins.
    //
    // Unconditional because on the desktop vertical rail shrink applies to
    // the cross axis, where the tabs are fixed-height anyway — a no-op
    // there, and one value that a test can actually assert.
    flex: "0 0 auto",
    // Joy's Tab has a 36px floor, which would hold the Compact density up.
    minHeight: 0,
    whiteSpace: "nowrap",
    justifyContent: "flex-start",
    gap: 1,
    px: `${NAV_PAD_X}px`,
    "&::after": { display: "none" },
    // Joy's own hover plate on a Tab out-ranks the shared one (`:not(...)`), so
    // the unselected hover is restated at the same strength.
    [NAV_HOVER_MEDIA]: {
        ...NAV_ROW[NAV_HOVER_MEDIA],
        "&:hover:not([aria-selected='true'])": {
            background: g.hover,
            color: g.text.primary,
        },
    },
} as const;

/**
 * The panel is the only part of the Settings card that scrolls (MIP-3120): `minHeight: 0` lets
 * it shrink inside the fixed-height card, so the tab rail beside (or the strip above) it stays
 * put. The scrollbar's room is kept so a short and a tall tab share one width.
 */
const PANEL_SX = {
    px: 0,
    py: 2,
    minWidth: 0,
    minHeight: 0,
    flex: "1 1 auto",
    overflowX: "auto",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarGutter: "stable",
} as const;

/** A phone tab is a 44px-high target (the desktop rail rows keep their own height). */
const PHONE_TAB_SX = { minHeight: TOUCH_TARGET } as const;

/** Fade the edge of the sideways tab strip that still has tabs beyond it (phone only). */
const stripFadeSx = ({ start, end }: { start: boolean; end: boolean }) => {
    if (!start && !end) return {};
    const mask = cueMask({ start, end, rtl: false });
    return { WebkitMaskImage: mask, maskImage: mask };
};

const SIDEBAR_TAB_ICON_SX = { fontSize: NAV_ICON_SIZE, flexShrink: 0 } as const;

/**
 * Color-theme swatches. Each dot is painted with the accent that theme
 * actually renders in the CURRENT light/dark mode, so what you see on the
 * dot is what you get when you pick it.
 *
 * Selecting writes `data-theme` on `<html>` — the whole app repaints with
 * no reload and no re-render (see `theme/ColorThemeProvider`).
 */
const ColorThemeRow = () => {
    const { themeId, setThemeId } = useColorTheme();
    const { mode } = useColorScheme();
    const { t } = useTranslation(withSettings);
    const isDark = mode === "dark";

    return (
        <Stack
            direction="row"
            sx={{
                alignItems: "center",
                // A touch smaller on a phone so all seven fit one row
                // (7 × 28 + 6 × 6 = 232px, inside a ~342px panel) instead
                // of spilling onto a second. `flexWrap` stays as a backstop
                // for a future eighth theme / a narrower device.
                flexWrap: "wrap",
                gap: { xs: 0.75, md: 1 },
            }}
        >
            {THEME_IDS.map((id) => {
                const selected = id === themeId;
                return (
                    <AppTooltip key={id} size="sm" title={t.settings.appearance.colorThemes[id]}>
                        <IconButton
                            aria-label={t.settings.appearance.colorThemes[id]}
                            aria-pressed={selected}
                            size="sm"
                            variant="plain"
                            sx={{
                                width: { xs: 28, md: 32 },
                                height: { xs: 28, md: 32 },
                                borderRadius: "50%",
                                padding: 0,
                                minWidth: 0,
                                flexShrink: 0,
                                // Selected state is a ring around the dot
                                // rather than a checkmark on top of it — the
                                // swatch stays legible at 20px.
                                boxShadow: selected
                                    ? `0 0 0 2px var(--joy-palette-background-surface), 0 0 0 4px ${themeSwatch(id, isDark)}`
                                    : "none",
                                "&:hover": { backgroundColor: "transparent" },
                            }}
                            onClick={() => setThemeId(id)}
                        >
                            <Box
                                sx={{
                                    width: { xs: 18, md: 20 },
                                    height: { xs: 18, md: 20 },
                                    borderRadius: "50%",
                                    backgroundColor: themeSwatch(id, isDark),
                                    border: "1px solid",
                                    borderColor: isDark
                                        ? "rgba(255,255,255,0.18)"
                                        : "rgba(0,0,0,0.14)",
                                }}
                            />
                        </IconButton>
                    </AppTooltip>
                );
            })}
        </Stack>
    );
};

const AppearanceSection = () => {
    const { preference, setPreference } = useThemePreference();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <PaletteRoundedIcon />
                <Typography level="title-md">{t.settings.appearance.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.appearance.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="general.theme"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.appearance.themeLabel}</Typography>
                    <Typography level="body-xs">{t.settings.appearance.themeHelper}</Typography>
                </Box>
                <Select
                    size="sm"
                    sx={{ minWidth: 140 }}
                    value={preference}
                    onChange={(_e, value) => {
                        if (value) setPreference(value as ThemePreference);
                    }}
                >
                    <Option value="light">
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <LightModeRoundedIcon sx={{ fontSize: 18 }} />
                            <Typography level="body-sm">
                                {t.settings.appearance.themeLight}
                            </Typography>
                        </Stack>
                    </Option>
                    <Option value="dark">
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <DarkModeRoundedIcon sx={{ fontSize: 18 }} />
                            <Typography level="body-sm">
                                {t.settings.appearance.themeDark}
                            </Typography>
                        </Stack>
                    </Option>
                    <Option value="system">
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <SettingsBrightnessRoundedIcon sx={{ fontSize: 18 }} />
                            <Typography level="body-sm">
                                {t.settings.appearance.themeSystem}
                            </Typography>
                        </Stack>
                    </Option>
                </Select>
            </SettingRow>

            <Divider sx={{ my: 1.5 }} />

            {/* Label above, swatches below on a phone. Side by side, the
                seven 32px swatches claim ~272px of a ~342px panel as their
                flex BASIS (their content width), leaving the label about
                70px to wrap into — which reads as the swatches running
                into the text. Stacked, each gets the full width.
                `alignItems` has to flip too: `center` follows the axis, so
                a column would centre the label text and the swatch row. */}
            <SettingRow
                direction={{ xs: "column", md: "row" }}
                guideId="general.colorTheme"
                spacing={{ xs: 1, md: 2 }}
                sx={{
                    alignItems: { xs: "flex-start", md: "center" },
                    justifyContent: { xs: "flex-start", md: "space-between" },
                }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">
                        {t.settings.appearance.colorThemeLabel}
                    </Typography>
                    <Typography level="body-xs">
                        {t.settings.appearance.colorThemeHelper}
                    </Typography>
                </Box>
                <ColorThemeRow />
            </SettingRow>

            <DensitySetting />
        </Sheet>
    );
};

const MessageLayoutSection = () => {
    const { style, setStyle } = useBubbleStylePreference();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <ChatBubbleOutlineRoundedIcon />
                <Typography level="title-md">{t.settings.messageLayout.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.messageLayout.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="chat.messageLayout"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.messageLayout.styleLabel}</Typography>
                    <Typography level="body-xs">{t.settings.messageLayout.styleHelper}</Typography>
                </Box>
                <Select
                    size="sm"
                    sx={{ minWidth: 140 }}
                    value={style}
                    onChange={(_e, value) => {
                        if (value) setStyle(value as BubbleStyle);
                    }}
                >
                    <Option value="bubble">
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 18 }} />
                            <Typography level="body-sm">
                                {t.settings.messageLayout.styleBubble}
                            </Typography>
                        </Stack>
                    </Option>
                    <Option value="compact">
                        <Stack alignItems="center" direction="row" spacing={1}>
                            <ViewStreamRoundedIcon sx={{ fontSize: 18 }} />
                            <Typography level="body-sm">
                                {t.settings.messageLayout.styleCompact}
                            </Typography>
                        </Stack>
                    </Option>
                </Select>
            </SettingRow>
        </Sheet>
    );
};

/**
 * Settings → General → Sidebar: toggle which entries appear in the left
 * sidebar. Genos is deliberately absent — it's the AI entry point and is
 * always shown, so there's no switch that could hide it. Backed by the
 * cross-device `ui_settings` store (see `useSidebarVisibility`), so the
 * choice follows the user to another device.
 */
const SidebarSection = () => {
    const { loading, isVisible, setVisible } = useSidebarVisibility();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <ViewSidebarRoundedIcon />
                <Typography level="title-md">{t.settings.sidebar.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.sidebar.description}
            </Typography>

            {/* useFlexGap: Joy's `spacing` compiles to margins on a content-
                hashed emotion class shared by every column/spacing=1.5 Stack,
                and a stray global rule in App.css overrides that class with a
                10px margin-left on each non-first child — indenting all rows
                but the first. `useFlexGap` uses real `gap`, sidestepping both. */}
            <Stack spacing={1.5} useFlexGap>
                {HIDEABLE_SIDEBAR_ITEMS.map((key: SidebarItemKey) => (
                    <SettingRow
                        key={key}
                        alignItems="center"
                        direction="row"
                        disabled={loading}
                        guideId="general.sidebar"
                        justifyContent="space-between"
                        spacing={2}
                    >
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography level="title-sm">
                                {t.settings.sidebar.items[key]}
                            </Typography>
                        </Box>
                        <Switch
                            checked={isVisible(key)}
                            disabled={loading}
                            slotProps={{ input: { "aria-label": t.settings.sidebar.items[key] } }}
                            onChange={(e) => setVisible(key, e.target.checked)}
                        />
                    </SettingRow>
                ))}
            </Stack>
        </Sheet>
    );
};

/**
 * Settings → Chat → the three one-click reaction emoji shown when hovering
 * a chat message, thread reply, or task comment. Slack-style: each slot is
 * a button that opens the full emoji picker and replaces just that slot.
 *
 * Team custom emoji are selectable (`includeCustom` defaults on in
 * `EmojiPicker`), which is why the slots render through `EmojiGlyph` — a
 * custom pick is stored as its ":name:" shortcode and has to resolve to
 * the image here exactly as it does on the bubbles.
 */
const QuickReactionsSection = () => {
    const { emojis, setEmojiAt, reset } = useQuickReactionsPreference();
    const { t } = useTranslation(withSettings);
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    // Which slot the picker is currently editing; null = picker closed.
    const [editingSlot, setEditingSlot] = useState<number | null>(null);
    // `HTMLElement`, not `HTMLButtonElement` — Joy's Button is polymorphic
    // and types its ref as the anchor variant. Only `getBoundingClientRect`
    // is read off it.
    const slotRefs = useRef<Array<HTMLElement | null>>([]);
    // Fixed-position coordinates for the picker, computed off the clicked
    // slot so it opens anchored to that button rather than at a constant
    // offset (the modal itself scrolls).
    const [pickerPos, setPickerPos] = useState<{ top: number; left: number } | null>(null);

    const openPicker = (index: number) => {
        const anchor = slotRefs.current[index];
        if (anchor) {
            const rect = anchor.getBoundingClientRect();
            const pickerHeight = 435;
            const pickerWidth = 352;
            // Prefer below the slot; flip above when there isn't room, and
            // clamp horizontally so the picker never leaves the viewport.
            const top =
                window.innerHeight - rect.bottom > pickerHeight + 20
                    ? rect.bottom + 8
                    : Math.max(20, rect.top - pickerHeight - 8);
            const left = Math.max(20, Math.min(rect.left, window.innerWidth - pickerWidth - 20));
            setPickerPos({ top, left });
        }
        setEditingSlot(index);
    };

    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <EmojiEmotionsRoundedIcon />
                <Typography level="title-md">{t.settings.quickReactions.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.quickReactions.description}
            </Typography>

            {/* Same stacking as the colour-theme row, and for the same
                reason: the slot buttons (`minWidth: 44`) plus Reset can't
                shrink, so side by side they squeeze the label. See that
                row for why `alignItems` has to flip with the direction. */}
            <SettingRow
                direction={{ xs: "column", md: "row" }}
                guideId="chat.quickReactions"
                spacing={{ xs: 1, md: 2 }}
                sx={{
                    alignItems: { xs: "flex-start", md: "center" },
                    justifyContent: { xs: "flex-start", md: "space-between" },
                }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.quickReactions.label}</Typography>
                    <Typography level="body-xs">{t.settings.quickReactions.helper}</Typography>
                </Box>
                {/* `gap`, not Stack's `spacing`: Joy's `spacing` compiles to
                    margins, which lay out wrongly once a row wraps. */}
                <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                    {emojis.map((emoji, index) => (
                        <AppTooltip
                            key={`quick-reaction-slot-${index}`}
                            size="sm"
                            title={t.settings.quickReactions.slotTooltip}
                        >
                            <Button
                                ref={(el) => {
                                    slotRefs.current[index] = el;
                                }}
                                size="sm"
                                variant="outlined"
                                sx={{
                                    minWidth: 44,
                                    height: 40,
                                    fontSize: "20px",
                                    lineHeight: 1,
                                    borderRadius: "md",
                                    "&:hover": {
                                        backgroundColor: isDark ? "#3730a3" : "#e0e7ff",
                                    },
                                }}
                                onClick={() => openPicker(index)}
                            >
                                <EmojiGlyph emoji={emoji} size={22} />
                            </Button>
                        </AppTooltip>
                    ))}
                    <Button size="sm" variant="plain" onClick={reset}>
                        {t.settings.quickReactions.reset}
                    </Button>
                </Stack>
            </SettingRow>

            {editingSlot !== null && pickerPos !== null && (
                <EmojiPicker
                    pickerLeftPosition={pickerPos.left}
                    pickerRightPosition="auto"
                    pickerTopPosition={pickerPos.top}
                    showEmojiPicker={true}
                    useFixedPosition={true}
                    setSelectedEmoji={(emoji: string | null) => {
                        // The picker also fires `null` on click-outside —
                        // only a real pick should overwrite the slot.
                        if (emoji) setEmojiAt(editingSlot, emoji);
                    }}
                    setShowEmojiPicker={(open: boolean) => {
                        if (!open) setEditingSlot(null);
                    }}
                />
            )}
        </Sheet>
    );
};

type ActionRow = { icon: ReactNode; label: string; hint?: string };

/**
 * Which message actions sit on the hover toolbar instead of behind the "…"
 * menu (MIP-803). The checklist is in the menu's own order, which is also the
 * toolbar's; once the limit is reached the unticked rows turn off rather than
 * silently dropping an earlier pick.
 */
export const MessageActionsSection = () => {
    const { pinned, setPinned, reset } = useBubbleActionsPreference();
    const { t } = useTranslation(withSettings);
    // `hint`: one line saying what the action is FOR, where two of them could be mistaken
    // for each other. Flag is a message to read again; Add to To-Do is one to act on (MIP-1433).
    // Reply and Edit say where they do NOT show: the pins are one list for chat messages, thread
    // replies and task comments, and a comment has neither a thread nor an Edit menu item
    // (it has its own Edit button), so pinning them does nothing there (MIP-1446).
    const labels: Record<PinnableBubbleAction, ActionRow> = {
        addToTodo: {
            icon: <ChecklistRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.addToTodo,
            hint: t.settings.messageActions.addToTodoHint,
        },
        copyLink: {
            icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.copyMessageLink,
        },
        delete: {
            icon: <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.deleteMessage,
        },
        edit: {
            icon: <EditRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.editMessage,
            hint: t.settings.messageActions.notOnComments,
        },
        flag: {
            icon: <FlagRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.flagForLater,
            hint: t.settings.messageActions.flagHint,
        },
        remindMe: {
            icon: <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />,
            // The menu label ends in "…" because it opens a picker; a settings
            // row is not that.
            label: t.chat.messageActions.remindMe.replace(/…$/, ""),
        },
        reply: {
            icon: <ReplyRoundedIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.replyInThread,
            hint: t.settings.messageActions.notOnComments,
        },
        unwrapAll: {
            icon: <WrapTextIcon sx={{ fontSize: 18 }} />,
            label: t.chat.messageActions.unwrapAll,
        },
    };
    const atLimit = pinned.length >= MAX_PINNED_BUBBLE_ACTIONS;
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <BoltRoundedIcon />
                <Typography level="title-md">{t.settings.messageActions.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.messageActions.description}
            </Typography>
            <Stack spacing={1}>
                {PINNABLE_BUBBLE_ACTIONS.map((id) => {
                    const checked = pinned.includes(id);
                    return (
                        <Checkbox
                            key={id}
                            checked={checked}
                            disabled={!checked && atLimit}
                            size="sm"
                            label={
                                <Stack alignItems="center" direction="row" spacing={1}>
                                    {labels[id].icon}
                                    <Stack>
                                        <span>{labels[id].label}</span>
                                        {labels[id].hint && (
                                            <Typography
                                                level="body-xs"
                                                sx={{ color: g.text.tertiary }}
                                            >
                                                {labels[id].hint}
                                            </Typography>
                                        )}
                                    </Stack>
                                </Stack>
                            }
                            onChange={(e) => setPinned(id, e.target.checked)}
                        />
                    );
                })}
            </Stack>
            <Stack
                alignItems="center"
                direction="row"
                justifyContent="space-between"
                sx={{ mt: 1.5 }}
            >
                <Typography level="body-xs">
                    {fmt(t.settings.messageActions.limit, { max: MAX_PINNED_BUBBLE_ACTIONS })}
                </Typography>
                <Button disabled={pinned.length === 0} size="sm" variant="plain" onClick={reset}>
                    {t.settings.messageActions.reset}
                </Button>
            </Stack>
        </Sheet>
    );
};

const DoubleClickTodoSection = () => {
    const { enabled, setEnabled } = useDoubleClickTodoPreference();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <PlaylistAddCheckRoundedIcon />
                <Typography level="title-md">{t.settings.doubleClickTodo.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.doubleClickTodo.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="chat.doubleClickTodo"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">
                        {t.settings.doubleClickTodo.toggleLabel}
                    </Typography>
                    <Typography level="body-xs">
                        {t.settings.doubleClickTodo.toggleHelper}
                    </Typography>
                </Box>
                <Switch
                    checked={enabled}
                    slotProps={{
                        input: { "aria-label": t.settings.doubleClickTodo.toggleLabel },
                    }}
                    onChange={(e) => setEnabled(e.target.checked)}
                />
            </SettingRow>
        </Sheet>
    );
};

// Tier badge styling as a complete Record<SubscriptionTier, …>: the
// compiler now forces a new tier to get a hue, where the previous
// ternary chains silently fell through — `core` rendered as "Free"
// until someone noticed. Same lesson as PlansHome's tier maps.
const TIER_BADGE_COLOR: Record<SubscriptionTier, { bg: string; fg: string }> = {
    free: { bg: "neutral.softBg", fg: "neutral.softColor" },
    core: { bg: "primary.softBg", fg: "primary.softColor" },
    pro: { bg: "primary.softBg", fg: "primary.softColor" },
    max: { bg: "success.softBg", fg: "success.softColor" },
    enterprise: { bg: "warning.softBg", fg: "warning.softColor" },
};

const tierBadgeLabel = (tier: string, t: SettingsMessages): string => {
    const labels: Record<SubscriptionTier, string> = {
        free: t.settings.llmModel.tierFree,
        core: t.settings.llmModel.tierCore,
        pro: t.settings.llmModel.tierPro,
        max: t.settings.llmModel.tierMax,
        enterprise: t.settings.llmModel.tierEnterprise,
    };
    // An unknown tier string (future server ahead of this client) falls
    // back to the raw value rather than mislabeling it as Free.
    return labels[tier as SubscriptionTier] ?? tier;
};

// TEMPORARY: only Gemini is offered while the other providers are held
// back. The options stay in the list, disabled and labelled, rather than
// being filtered out — a picker that silently loses two of its three
// choices reads as a bug, and a user who deliberately chose Claude needs
// to see WHY it stopped being offered rather than watch it vanish.
//
// This is a UI gate only. It stops anyone NEWLY selecting a held-back
// provider; it does not migrate someone already on one, and it does not
// stop the API. A hard cutover belongs in the server's model catalog
// (`apis/llm_models.yaml`), which is what actually decides what may run.
//
// To restore a provider: delete it from this set. Nothing else changes.
const HELD_BACK_PROVIDERS = new Set(["claude", "openai"]);

// Exported so the Spotlight overlay's dedicated settings modal
// (`features/spotlight/SpotlightSettingsModal`) can reuse the exact same
// model-picker without threading any props — the section is self-contained
// (reads `useLlmModelPreference` internally). Keeping one implementation
// means the Gemini/Claude catalog + usage rows can't drift between the two
// surfaces.
export const LlmModelSection = () => {
    const { data, loading, setChoice, setEffort } = useLlmModelPreference();
    const { t } = useTranslation(withSettings);
    // A demo visitor runs on the default model whatever they pick: the server pins it and spends
    // from a small fixed budget (MIP-2341), so the picker would offer a choice that does nothing.
    // `useIsDemoUser` is false until the profile loads and on any failure, so a real user never
    // loses the picker.
    const { accessToken } = useAuth();
    const isDemoUser = useIsDemoUser(accessToken, localStorage.getItem("userId"));

    // Cluster the catalog by provider so the model dropdown can show
    // only the models that match the currently-selected provider — the
    // backend catalog is flat, but the UI prefers Provider → Model
    // cascade so the user doesn't have to scan "Gemini Flash / Pro /
    // Claude Haiku / Sonnet" in a single list.
    const providers = useMemo(() => {
        if (!data) return [];
        const seen = new Map<string, string>();
        for (const m of data.models) {
            if (!seen.has(m.provider)) {
                seen.set(m.provider, m.provider);
            }
        }
        return Array.from(seen.keys());
    }, [data]);

    if (isDemoUser) return null;

    if (loading) {
        return (
            <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
                <Typography level="body-sm" sx={{ opacity: 0.7 }}>
                    {t.common.actions.loading}
                </Typography>
            </Sheet>
        );
    }
    if (!data || data.models.length === 0) {
        return (
            <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
                <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                    <BoltRoundedIcon />
                    <Typography level="title-md">{t.settings.llmModel.heading}</Typography>
                </Stack>
                <Typography level="body-xs">{t.settings.llmModel.noModelsConfigured}</Typography>
            </Sheet>
        );
    }

    const currentProvider = data.current.provider;
    const currentModel = data.current.model;
    const modelsForProvider = data.models.filter((m) => m.provider === currentProvider);
    const currentEntry = data.models.find(
        (m) => m.provider === currentProvider && m.model === currentModel
    );

    // Effort mode iff the payload carries `efforts` (backend flag on).
    // Payload-shape driven — no FE flag — so either side can deploy
    // first and this section renders whatever the server supports.
    const effortMode = Boolean(data.efforts && data.efforts.length > 0);
    // Same payload-shape convention: `credits` is present iff the
    // backend runs credits as the authoritative limit.
    const creditsMode = Boolean(data.credits);
    // Fallback mirrors the backend's DEFAULT_EFFORT ("low") — only hit
    // when `current.effort` is missing from an older payload.
    const currentEffort = data.current.effort || "low";
    const effortsForProvider = (data.efforts ?? []).filter((e) => e.provider === currentProvider);
    // Rungs above the tier's max_effort ceiling come back locked — the
    // server would CLAMP them, so the picker must not offer them
    // (UX tier model §5; a padlock is fine on a settings control).
    // Absent on older payloads → nothing locked.
    const lockedEfforts = new Set(effortsForProvider.filter((e) => e.locked).map((e) => e.effort));
    const effortLabel = (e: string) =>
        e === "low"
            ? t.settings.llmModel.effortLow
            : e === "high"
              ? t.settings.llmModel.effortHigh
              : t.settings.llmModel.effortMedium;
    const effortNote = (e: string) =>
        e === "low"
            ? t.settings.llmModel.effortLowNote
            : e === "high"
              ? t.settings.llmModel.effortHighNote
              : t.settings.llmModel.effortMediumNote;

    const providerLabel = (p: string) => {
        if (p === "gemini") return t.settings.llmModel.providerGemini;
        if (p === "claude") return t.settings.llmModel.providerClaude;
        if (p === "openai") return t.settings.llmModel.providerOpenai;
        // Fall back to the raw id rather than hiding the option — a
        // provider the server serves but we have no label for should
        // still be selectable.
        return p;
    };

    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <BoltRoundedIcon />
                <Typography level="title-md">{t.settings.llmModel.heading}</Typography>
                <Box sx={{ flex: 1 }} />
                <Typography
                    level="body-xs"
                    sx={{
                        px: 1,
                        py: 0.25,
                        borderRadius: "sm",
                        // Tier ladder: free=neutral, core/pro=primary,
                        // max=success, enterprise=warning. Distinct hues
                        // so the upgrade ladder is visually obvious
                        // without reading the label. Maps, not ternary
                        // chains — the old chains predated `core` and
                        // silently rendered a core user as "Free".
                        bgcolor:
                            TIER_BADGE_COLOR[data.tier as SubscriptionTier]?.bg ??
                            "neutral.softBg",
                        color:
                            TIER_BADGE_COLOR[data.tier as SubscriptionTier]?.fg ??
                            "neutral.softColor",
                        fontWeight: 600,
                    }}
                >
                    {tierBadgeLabel(data.tier, t)}
                </Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {/* The legacy copy promises "a separate daily quota per
                    model" — untrue once credits rule, since the
                    per-model caps stop being enforced. */}
                {creditsMode
                    ? t.settings.llmModel.creditsDescription
                    : t.settings.llmModel.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="spotlight.provider"
                justifyContent="space-between"
                spacing={2}
                sx={{ mb: 1.5 }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.llmModel.providerLabel}</Typography>
                    <Typography level="body-xs">{t.settings.llmModel.providerHelper}</Typography>
                </Box>
                <Select
                    size="sm"
                    sx={{ minWidth: 180 }}
                    value={currentProvider}
                    onChange={(_e, value) => {
                        if (!value || typeof value !== "string") return;
                        if (effortMode) {
                            // Effort carries across providers verbatim:
                            // "Gemini, High" → "Claude, High" is the
                            // least-surprise reading of a provider swap.
                            void setEffort(value, currentEffort);
                            return;
                        }
                        // Legacy: when the provider changes, default to
                        // that provider's first model in the catalog
                        // rather than leaving the previous (now-invalid)
                        // model selected — the backend resolver would
                        // fall back to the server default in that case,
                        // but the picker would visually drift.
                        const firstModel = data.models.find((m) => m.provider === value);
                        if (firstModel) {
                            void setChoice(value, firstModel.model);
                        }
                    }}
                >
                    {providers.map((p) => {
                        // The provider someone is ALREADY on stays
                        // selectable. Disabling it would grey out their
                        // own current choice in its own dropdown, which
                        // reads as "your setting is broken" rather than
                        // "this one is paused".
                        const heldBack = HELD_BACK_PROVIDERS.has(p) && p !== currentProvider;
                        return (
                            <Option key={p} disabled={heldBack} value={p}>
                                <Stack alignItems="center" direction="row" spacing={0.75}>
                                    <Typography level="body-sm">{providerLabel(p)}</Typography>
                                    {heldBack && (
                                        <Typography
                                            level="body-xs"
                                            sx={{ color: "text.tertiary" }}
                                        >
                                            {t.settings.llmModel.providerComingSoon}
                                        </Typography>
                                    )}
                                </Stack>
                            </Option>
                        );
                    })}
                </Select>
            </SettingRow>

            {effortMode ? (
                <SettingRow
                    alignItems="center"
                    direction="row"
                    guideId="spotlight.effort"
                    justifyContent="space-between"
                    spacing={2}
                    sx={{ mb: 1.5 }}
                >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography level="title-sm">{t.settings.llmModel.effortLabel}</Typography>
                        {/* The selected effort's description doubles as
                            the helper line — this is the "diff of
                            effort" the user reads to pick. */}
                        <Typography level="body-xs">{effortNote(currentEffort)}</Typography>
                    </Box>
                    <Select
                        size="sm"
                        sx={{ minWidth: 180 }}
                        value={currentEffort}
                        onChange={(_e, value) => {
                            if (!value || typeof value !== "string") return;
                            void setEffort(currentProvider, value);
                        }}
                    >
                        {(["low", "medium", "high"] as const).map((e) => {
                            const locked = lockedEfforts.has(e);
                            return (
                                <Option key={e} disabled={locked} value={e}>
                                    <Stack alignItems="center" direction="row" spacing={0.75}>
                                        {locked && <LockRoundedIcon fontSize="small" />}
                                        <Typography level="body-sm">{effortLabel(e)}</Typography>
                                        {locked && canBuyHere() && (
                                            <Typography
                                                level="body-xs"
                                                sx={{ color: "text.tertiary" }}
                                            >
                                                {t.settings.llmModel.effortLockedHint}
                                            </Typography>
                                        )}
                                    </Stack>
                                </Option>
                            );
                        })}
                    </Select>
                </SettingRow>
            ) : (
                <SettingRow
                    alignItems="center"
                    direction="row"
                    guideId="spotlight.model"
                    justifyContent="space-between"
                    spacing={2}
                    sx={{ mb: 1.5 }}
                >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography level="title-sm">{t.settings.llmModel.modelLabel}</Typography>
                        <Typography level="body-xs">
                            {currentEntry?.note || t.settings.llmModel.modelHelper}
                        </Typography>
                    </Box>
                    <Select
                        size="sm"
                        sx={{ minWidth: 180 }}
                        value={currentModel}
                        onChange={(_e, value) => {
                            if (!value || typeof value !== "string") return;
                            void setChoice(currentProvider, value);
                        }}
                    >
                        {modelsForProvider.map((m) => (
                            <Option key={m.model} value={m.model}>
                                <Typography level="body-sm">{m.label}</Typography>
                            </Option>
                        ))}
                    </Select>
                </SettingRow>
            )}

            <Divider sx={{ my: 1.5 }} />

            {/* Credits authoritative -> the balance IS the limit, and
                every daily row below describes a cap the server no
                longer enforces. Showing both would present two limits
                when only one applies, so this REPLACES them rather than
                joining them. Payload-shape switch: `credits` is served
                only when the backend enforces it. */}
            {creditsMode ? (
                <CreditUsageSection credits={data.credits!} tier={data.tier} />
            ) : (
                <>
                    <Typography level="title-sm" sx={{ mb: 1 }}>
                        {t.settings.llmModel.usageHeading}
                    </Typography>
                    <Stack spacing={0.75}>
                        {/* Cross-cutting tier quotas come first — "LLM asks" is
                    the total daily ask count regardless of model, and
                    "Web searches" is the Tavily-tool counter. Both
                    increment in parallel with the per-model rows
                    below them. */}
                        <Stack
                            alignItems="center"
                            direction="row"
                            justifyContent="space-between"
                            spacing={1}
                        >
                            <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                                {t.settings.llmModel.llmAskLabel}
                            </Typography>
                            <Typography level="body-sm" sx={{ color: "text.tertiary" }}>
                                {data.limits.llm_ask.limit === null
                                    ? t.settings.llmModel.usageUnlimited
                                    : `${data.limits.llm_ask.used} / ${data.limits.llm_ask.limit}`}
                            </Typography>
                        </Stack>
                        <Stack
                            alignItems="center"
                            direction="row"
                            justifyContent="space-between"
                            spacing={1}
                        >
                            <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                                {t.settings.llmModel.webSearchLabel}
                            </Typography>
                            <Typography level="body-sm" sx={{ color: "text.tertiary" }}>
                                {data.limits.web_search.limit === null
                                    ? t.settings.llmModel.usageUnlimited
                                    : `${data.limits.web_search.used} / ${data.limits.web_search.limit}`}
                            </Typography>
                        </Stack>
                        <Divider sx={{ my: 0.5 }} />
                        {/* Per-EFFORT usage rows when the backend runs effort
                    levels ("High: 2/4 today") — the counters are the
                    mapped model's, re-labeled by what the user actually
                    picks. Legacy per-model rows otherwise. Either way,
                    current provider only — other providers' counters
                    would be noise behind a dropdown switch. */}
                        {effortMode &&
                            effortsForProvider.map((e) => (
                                <Stack
                                    key={`${e.provider}-${e.effort}`}
                                    alignItems="center"
                                    direction="row"
                                    justifyContent="space-between"
                                    spacing={1}
                                >
                                    <Typography level="body-sm">
                                        {effortLabel(e.effort)}
                                    </Typography>
                                    <Typography level="body-sm" sx={{ color: "text.tertiary" }}>
                                        {e.daily_limit === null
                                            ? t.settings.llmModel.usageUnlimited
                                            : `${e.used_today} / ${e.daily_limit}`}
                                    </Typography>
                                </Stack>
                            ))}
                        {!effortMode &&
                            modelsForProvider.map((m) => (
                                <Stack
                                    key={`${m.provider}-${m.model}`}
                                    alignItems="center"
                                    direction="row"
                                    justifyContent="space-between"
                                    spacing={1}
                                >
                                    <Typography level="body-sm">{m.label}</Typography>
                                    <Typography level="body-sm" sx={{ color: "text.tertiary" }}>
                                        {m.daily_limit === null
                                            ? t.settings.llmModel.usageUnlimited
                                            : `${m.used_today} / ${m.daily_limit}`}
                                    </Typography>
                                </Stack>
                            ))}
                    </Stack>

                    {data.tier === "free" && canBuyHere() && (
                        <Typography level="body-xs" sx={{ mt: 1.5, color: "text.tertiary" }}>
                            {t.settings.llmModel.upgradeNote}
                        </Typography>
                    )}
                </>
            )}
        </Sheet>
    );
};

// Exported for reuse by the Spotlight overlay's dedicated settings modal —
// see the note on `LlmModelSection`. Also self-contained (reads
// `useSpotlightPreferences` internally).
export const SpotlightSection = () => {
    const { aiAnswers, webSearch, setAiAnswers, setWebSearch } = useSpotlightPreferences();
    const { t } = useTranslation(withSettings);

    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <AutoAwesomeRoundedIcon />
                <Typography level="title-md">{t.settings.spotlight.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.spotlight.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="spotlight.aiAnswers"
                justifyContent="space-between"
                spacing={2}
                sx={{ mb: 1.5 }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.spotlight.aiAnswersLabel}</Typography>
                    <Typography level="body-xs">{t.settings.spotlight.aiAnswersHelper}</Typography>
                </Box>
                <Switch
                    checked={aiAnswers}
                    slotProps={{ input: { "aria-label": t.settings.spotlight.aiAnswersLabel } }}
                    onChange={(e) => setAiAnswers(e.target.checked)}
                />
            </SettingRow>

            <Divider />

            <SettingRow
                alignItems="center"
                direction="row"
                disabled={!aiAnswers}
                guideId="spotlight.webSearch"
                justifyContent="space-between"
                spacing={2}
                sx={{ mt: 1.5, opacity: aiAnswers ? 1 : 0.5 }}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.spotlight.webSearchLabel}</Typography>
                    <Typography level="body-xs">{t.settings.spotlight.webSearchHelper}</Typography>
                </Box>
                <Switch
                    checked={webSearch}
                    disabled={!aiAnswers}
                    slotProps={{ input: { "aria-label": t.settings.spotlight.webSearchLabel } }}
                    onChange={(e) => setWebSearch(e.target.checked)}
                />
            </SettingRow>
        </Sheet>
    );
};

/** Exported for its test (MIP-1781). */
export const PrivacySection = () => {
    const { enabled, setEnabled } = useAnalyticsPreferences();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <PrivacyTipRoundedIcon />
                <Typography level="title-md">{t.settings.privacy.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.privacy.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="general.shareUsage"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.privacy.shareLabel}</Typography>
                    <Typography level="body-xs">{t.settings.privacy.shareHelper}</Typography>
                </Box>
                <Switch
                    checked={enabled}
                    slotProps={{ input: { "aria-label": t.settings.privacy.shareLabel } }}
                    onChange={(e) => setEnabled(e.target.checked)}
                />
            </SettingRow>
        </Sheet>
    );
};

const LanguageSection = () => {
    const { t, locale, setLocale } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <LanguageRoundedIcon />
                <Typography level="title-md">{t.settings.language.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.language.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="general.language"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">{t.settings.language.label}</Typography>
                    <Typography level="body-xs">{t.settings.language.helper}</Typography>
                </Box>
                <Select
                    size="sm"
                    sx={{ minWidth: 140 }}
                    value={locale}
                    onChange={(_e, value) => {
                        if (value) setLocale(value as Locale);
                    }}
                >
                    <Option value="en">
                        <Typography level="body-sm">{t.settings.language.english}</Typography>
                    </Option>
                    <Option value="ja">
                        <Typography level="body-sm">{t.settings.language.japanese}</Typography>
                    </Option>
                    <Option value="es">
                        <Typography level="body-sm">{t.settings.language.spanish}</Typography>
                    </Option>
                    <Option value="fr">
                        <Typography level="body-sm">{t.settings.language.french}</Typography>
                    </Option>
                    <Option value="zh">
                        <Typography level="body-sm">{t.settings.language.chinese}</Typography>
                    </Option>
                    {/* "ar" (Arabic) intentionally omitted for now — disabled
                        pending RTL layout support. The locale + its strings
                        remain in the i18n bundle so re-adding it is a one-line
                        change here. */}
                    <Option value="hi">
                        <Typography level="body-sm">{t.settings.language.hindi}</Typography>
                    </Option>
                </Select>
            </SettingRow>
        </Sheet>
    );
};

const QuickAddRequiredFieldsSection = () => {
    const { enforce, setEnforce } = useQuickAddRequiredFieldsPreference();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <PlaylistAddCheckRoundedIcon />
                <Typography level="title-md">
                    {t.settings.quickAddRequiredFields.heading}
                </Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.quickAddRequiredFields.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                guideId="tasks.quickAddRequiredFields"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">
                        {t.settings.quickAddRequiredFields.toggleLabel}
                    </Typography>
                    <Typography level="body-xs">
                        {t.settings.quickAddRequiredFields.toggleHelper}
                    </Typography>
                </Box>
                <Switch
                    checked={enforce}
                    slotProps={{
                        input: { "aria-label": t.settings.quickAddRequiredFields.toggleLabel },
                    }}
                    onChange={(e) => setEnforce(e.target.checked)}
                />
            </SettingRow>
        </Sheet>
    );
};

const AutoCloseOnPrMergeSection = () => {
    const { enabled, loading, setEnabled } = useAutoCloseOnPrMergePreference();
    const { t } = useTranslation(withSettings);
    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <CheckCircleOutlineRoundedIcon />
                <Typography level="title-md">{t.settings.autoCloseOnPrMerge.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.autoCloseOnPrMerge.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                disabled={loading}
                guideId="tasks.autoCloseOnPrMerge"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">
                        {t.settings.autoCloseOnPrMerge.toggleLabel}
                    </Typography>
                    <Typography level="body-xs">
                        {t.settings.autoCloseOnPrMerge.toggleHelper}
                    </Typography>
                </Box>
                <Switch
                    checked={enabled}
                    disabled={loading}
                    slotProps={{
                        input: { "aria-label": t.settings.autoCloseOnPrMerge.toggleLabel },
                    }}
                    onChange={(e) => setEnabled(e.target.checked)}
                />
            </SettingRow>
        </Sheet>
    );
};

const AutoSyncCalendarSection = () => {
    const { enabled, loading, setEnabled, backfill, backfillRunning } =
        useAutoSyncCalendarPreference();
    const { accessToken } = useAuth();
    const { t } = useTranslation(withSettings);
    // Local connection probe. Two booleans because sign-in-via-Google
    // produces "connected but no calendar scope" — the toggle is only
    // useful when BOTH are true. Null = still loading.
    const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
    const [calendarAuthorized, setCalendarAuthorized] = useState<boolean | null>(null);
    // The connection probe above only reads DB scopes, which stay intact
    // when the refresh token is revoked/expired. `needsReconnect` is set
    // by a live probe so a dead token surfaces a reconnect prompt instead
    // of a silently dead toggle (and a backfill that reports "Synced 0").
    const [needsReconnect, setNeedsReconnect] = useState(false);
    const [backfillMessage, setBackfillMessage] = useState<string | null>(null);
    const [backfillError, setBackfillError] = useState<string | null>(null);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        let cancelled = false;
        if (!getToken()) {
            setGoogleConnected(false);
            setCalendarAuthorized(false);
            return;
        }
        (async () => {
            const res = await listConnections(getToken()!);
            if (cancelled) return;
            // Singular is correct here: this probe is about the account
            // task auto-sync writes to, which is the server's DEFAULT
            // account. That works only because `/integrations/me/`
            // orders google rows the same way `default_account_for`
            // does (login identity, then oldest) — the two orderings
            // agreeing is load-bearing, not incidental.
            const google = findGoogleConnection(res);
            setGoogleConnected(!!google);
            setCalendarAuthorized(hasCalendarScope(google));
        })();
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);

    // Live health probe: only the connection probe above can't tell a
    // dead refresh token from a healthy one (both keep the DB scope), so
    // make one lightweight Calendar call when the account looks ready. A
    // `google_reauth_required` return flips on the reconnect prompt.
    useEffect(() => {
        if (!getToken() || googleConnected !== true || calendarAuthorized !== true) {
            setNeedsReconnect(false);
            return;
        }
        let cancelled = false;
        (async () => {
            const res = await listCalendars(getToken()!);
            if (cancelled) return;
            if (res === "google_reauth_required") {
                setNeedsReconnect(true);
                return;
            }
            if (!res || typeof res === "string") {
                setNeedsReconnect(false);
                return;
            }
            // Multi-account: the endpoint only returns the bare
            // `google_reauth_required` discriminator when EVERY account
            // is dead. This setting drives task auto-sync, which is
            // pinned to the default account (server-side: login
            // identity, else oldest — the first entry returned), so a
            // healthy second account must not mask a dead default one.
            const defaultAccount = res.accounts.find((a) => a.is_primary) ?? res.accounts[0];
            setNeedsReconnect(
                !!defaultAccount &&
                    res.failed_accounts.some(
                        (f) =>
                            f.account_id === defaultAccount.id &&
                            f.reason === "google_reauth_required"
                    )
            );
        })();
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey, googleConnected, calendarAuthorized]);

    const handleBackfill = async () => {
        setBackfillError(null);
        setBackfillMessage(null);
        const result = await backfill();
        if (result === null) {
            setBackfillError(t.settings.autoSyncCalendar.backfillFailed);
            return;
        }
        // Three message branches keep the toast honest:
        //  - nothing eligible → "up to date"
        //  - only cleared links (events deleted on Google) → explain
        //    what happened so the user doesn't think the sync did
        //    something visible when it didn't
        //  - any real sync, with or without clears → show the counts
        if (result.synced === 0 && result.cleared === 0) {
            setBackfillMessage(t.settings.autoSyncCalendar.backfillUpToDate);
            return;
        }
        if (result.synced === 0 && result.cleared > 0) {
            setBackfillMessage(
                fmt(t.settings.autoSyncCalendar.backfillOnlyCleared, {
                    cleared: result.cleared,
                })
            );
            return;
        }
        const template =
            result.cleared > 0
                ? t.settings.autoSyncCalendar.backfillSuccessWithCleared
                : t.settings.autoSyncCalendar.backfillSuccess;
        setBackfillMessage(
            fmt(template, {
                total: result.synced,
                created: result.created,
                patched: result.patched,
                cleared: result.cleared,
            })
        );
    };

    // Toggle is disabled while we don't know the connection state, or
    // when the user clearly can't use the feature yet (not connected,
    // connected without calendar scope, or connected with a dead token).
    const togglesDisabled =
        loading || googleConnected === false || calendarAuthorized === false || needsReconnect;

    // Google is connected on Google's own pages, which the phone app does not open (MIP-3500).
    if (inWebPart() && togglesDisabled) return null;

    let helperText: string = t.settings.autoSyncCalendar.toggleHelper;
    if (googleConnected === false) {
        helperText = t.settings.autoSyncCalendar.connectPrompt;
    } else if (calendarAuthorized === false) {
        helperText = t.settings.autoSyncCalendar.grantPrompt;
    } else if (needsReconnect) {
        helperText = t.settings.autoSyncCalendar.reconnectPrompt;
    }

    return (
        <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <CalendarMonthRoundedIcon />
                <Typography level="title-md">{t.settings.autoSyncCalendar.heading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.autoSyncCalendar.description}
            </Typography>

            <SettingRow
                alignItems="center"
                direction="row"
                disabled={togglesDisabled}
                guideId="tasks.autoSyncCalendar"
                justifyContent="space-between"
                spacing={2}
            >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm">
                        {t.settings.autoSyncCalendar.toggleLabel}
                    </Typography>
                    <Typography level="body-xs">{helperText}</Typography>
                </Box>
                <Switch
                    checked={enabled}
                    disabled={togglesDisabled}
                    slotProps={{
                        input: { "aria-label": t.settings.autoSyncCalendar.toggleLabel },
                    }}
                    onChange={(e) => setEnabled(e.target.checked)}
                />
            </SettingRow>

            {/* Connected but missing calendar scope → inline Grant
                button. Skipping when not connected at all keeps the
                prompt focused on the right action ("Connect Google
                in Integrations" already lives there, redundant link
                from settings would be noise). */}
            {googleConnected === true && calendarAuthorized === false && accessToken && (
                <Stack direction="row" justifyContent="flex-end" sx={{ mt: 1.5 }}>
                    <Button
                        color="primary"
                        size="sm"
                        variant="solid"
                        onClick={() =>
                            void redirectToOAuthConnect(
                                "google",
                                accessToken,
                                undefined,
                                () => undefined
                            )
                        }
                    >
                        {t.settings.autoSyncCalendar.grantButton}
                    </Button>
                </Stack>
            )}

            {/* Connected + scoped on paper, but the live probe found a
                dead refresh token → reconnect (re-runs the connect flow,
                minting a fresh token). Mutually exclusive with the grant
                block above (that needs scope; this needs a live token). */}
            {googleConnected === true &&
                calendarAuthorized === true &&
                needsReconnect &&
                accessToken && (
                    <Stack direction="row" justifyContent="flex-end" sx={{ mt: 1.5 }}>
                        <ReconnectGoogleCalendarButton
                            accessToken={accessToken}
                            label={t.settings.autoSyncCalendar.reconnectButton}
                            size="sm"
                        />
                    </Stack>
                )}

            {enabled && googleConnected && calendarAuthorized && !needsReconnect && (
                <>
                    <Divider sx={{ my: 1.5 }} />
                    <Stack
                        alignItems="center"
                        direction="row"
                        justifyContent="space-between"
                        spacing={2}
                    >
                        <Typography
                            level="body-xs"
                            sx={{ color: backfillError ? "danger.500" : "text.tertiary" }}
                        >
                            {backfillError || backfillMessage || ""}
                        </Typography>
                        <Button
                            disabled={backfillRunning}
                            size="sm"
                            variant="outlined"
                            onClick={handleBackfill}
                        >
                            {backfillRunning
                                ? t.settings.autoSyncCalendar.backfillRunning
                                : t.settings.autoSyncCalendar.backfillButton}
                        </Button>
                    </Stack>
                </>
            )}
        </Sheet>
    );
};

/**
 * Dedicated home for user-level settings. Sections from top to bottom:
 *
 *   1. Appearance       – theme mode (light / dark / system).
 *   2. Message layout   – bubble vs compact rendering of chat messages.
 *   3. Genos            – model/effort, AI answers + web search, and the
 *                         "What Genos remembers" page.
 *   4. Privacy          – analytics consent (off until accepted, MIP-1781).
 *   5. Language         – locale switcher (English / 日本語).
 *   6. Notifications    – delegates to `NotificationSettingsPanel`.
 *   7. Keyboard shortcuts – the list; Spotlight and the letter ones can be rebound.
 *   8. Account          – data export, leaving a team, account deletion (GDPR).
 *
 * Notification state is read from `NotificationsContext` provided at the
 * App root, so the modal needs no notification-specific props.
 */
// Tab keys mirror the i18n keys under `settings.tabs.*` and are kept
// as a plain string union (rather than numeric indices) so reordering
// or inserting a new tab doesn't silently shift selection.
export type { SettingsTabKey };

type SettingsTabDef = {
    key: SettingsTabKey;
    Icon: ElementType;
    label: (t: SettingsMessages) => string;
    /** Left out of the rail and the panels when false (build switch). */
    enabled: boolean;
};

/**
 * Not in the phone app (MIP-3500): it follows the phone's own look and language, its chats have
 * their own look, plans are for sale there, a phone has no keyboard shortcuts, and connecting
 * another service goes through that service's own site.
 */
const NOT_IN_THE_APP: ReadonlySet<SettingsTabKey> = new Set([
    "general",
    "planUsage",
    "chat",
    "shortcuts",
    "integrations",
    // The phone app has no calls.
    "huddles",
]);

const isThere = ({ enabled, key }: { enabled: boolean; key: SettingsTabKey }): boolean =>
    enabled && !(inWebPart() && NOT_IN_THE_APP.has(key));

/** Not a tab to offer: huddles are a server switch, which the list of live huddles tells. */
const isOffered = (def: { enabled: boolean; key: SettingsTabKey }, huddlesOn: boolean): boolean =>
    isThere(def) && (def.key !== "huddles" || huddlesOn);

/** The tab that is open at first, and in place of one that is not there. */
const firstTab = (): SettingsTabKey => (inWebPart() ? "spotlight" : "general");

/**
 * The tabs, in the order the rail shows them. The rail and the panel ids both come from here,
 * and `src/manual/settingsMap.ts` keys its guide entries on the same `SettingsTabKey` (MIP-2320).
 */
// The registry is data the tests and the manual read; it is not a component.
// eslint-disable-next-line react-refresh/only-export-components
export const SETTINGS_TABS: readonly SettingsTabDef[] = [
    {
        key: "general",
        Icon: SettingsRoundedIcon,
        label: (t) => t.settings.tabs.general,
        enabled: true,
    },
    {
        key: "planUsage",
        Icon: WorkspacePremiumRoundedIcon,
        label: (t) => t.settings.tabs.planUsage,
        enabled: true,
    },
    // Connecting Claude or another AI app, and the apps connected (MIP-4352).
    {
        key: "aiApps",
        Icon: ExtensionRoundedIcon,
        label: (t) => t.settings.tabs.aiApps,
        enabled: true,
    },
    {
        key: "aiCreditUsage",
        Icon: BoltRoundedIcon,
        label: (t) => t.settings.tabs.aiCreditUsage,
        enabled: true,
    },
    {
        key: "spotlight",
        Icon: AutoAwesomeRoundedIcon,
        label: (t) => t.settings.tabs.spotlight,
        enabled: true,
    },
    {
        key: "chat",
        Icon: ChatBubbleOutlineRoundedIcon,
        label: (t) => t.settings.tabs.chat,
        enabled: true,
    },
    {
        key: "tasks",
        Icon: PlaylistAddCheckRoundedIcon,
        label: (t) => t.settings.tabs.tasks,
        enabled: true,
    },
    {
        key: "notifications",
        Icon: NotificationsRoundedIcon,
        label: (t) => t.settings.tabs.notifications,
        enabled: true,
    },
    // Only where huddles are switched on: see `tabsFor`.
    {
        key: "huddles",
        Icon: HeadsetMicRoundedIcon,
        label: (t) => t.settings.tabs.huddles,
        enabled: true,
    },
    {
        key: "mentionGroups",
        Icon: GroupRoundedIcon,
        label: (t) => t.settings.tabs.mentionGroups,
        enabled: true,
    },
    {
        key: "customEmoji",
        Icon: EmojiEmotionsRoundedIcon,
        label: (t) => t.settings.tabs.customEmoji,
        enabled: true,
    },
    {
        key: "shortcuts",
        Icon: KeyboardRoundedIcon,
        label: (t) => t.settings.tabs.shortcuts,
        enabled: true,
    },
    { key: "security", Icon: SecurityRoundedIcon, label: (t) => t.security.tab, enabled: true },
    {
        key: "account",
        Icon: ManageAccountsRoundedIcon,
        label: (t) => t.settings.tabs.account,
        enabled: true,
    },
    // Feature-flagged so disabled deploys don't show an empty tab.
    {
        key: "integrations",
        Icon: HubRoundedIcon,
        label: (t) => t.settings.tabs.integrations,
        enabled: OAUTH_INTEGRATIONS_ENABLED,
    },
    {
        key: "developer",
        Icon: TerminalRoundedIcon,
        label: (t) => t.settings.tabs.developer,
        enabled: true,
    },
];

/**
 * Settings → Integrations panel. Renders the same Connections UI
 * (Google + GitHub Connect/Disconnect, Grant Calendar access, test-
 * user notice) that the `/workspace/integrations` page surfaces, so
 * users can manage their providers without leaving Settings. The
 * `accessToken` gate keeps the panel quiet for pre-auth contexts
 * (e.g., if the modal were ever rendered before sign-in completes).
 */
const IntegrationsSection = () => {
    const { accessToken } = useAuth();
    const [githubConnected, setGithubConnected] = useState(false);
    const [githubAppMode, setGithubAppMode] = useState(false);

    // The repo-access panel is only meaningful once GitHub is connected —
    // before that the Connections rows above are the whole story, and an
    // empty "Repository access" card would just be noise.
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!getToken()) return;
        let cancelled = false;
        void listConnections(getToken()!).then((res) => {
            if (cancelled) return;
            // The GitHub App's authorization counts as a connection too (MIP-2090).
            setGithubConnected(isGithubConnected(res));
            setGithubAppMode(hasGithubAppConnection(res));
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);

    if (!accessToken) return null;
    return (
        <Stack spacing={2}>
            <ConnectionsSection accessToken={accessToken} />
            {/* Same panel the Integrations page shows, so "which repos can
                Genos see, and how do I add my new org" is answerable
                without leaving Settings. */}
            {githubConnected && (
                <GithubRepoAccessSection accessToken={accessToken} appMode={githubAppMode} />
            )}
        </Stack>
    );
};

export const SettingsModal = ({
    open,
    onClose,
    initialTab,
    useTEM,
    myself,
    setMyself,
    socket,
    useCM,
    useUISM,
}: Props) => {
    const theme = useTheme();
    const { t } = useTranslation(withSettings);
    // In the phone app the title is in the app's bar, beside its own ✕ (MIP-3842).
    const titleInAppBar = hasAppBar();
    useAppBar(10, open && titleInAppBar ? { title: t.settings.title } : null);
    // The tab rail is a LEFT SIDEBAR on desktop and a scrollable TOP
    // STRIP on mobile. Not a styling preference: `orientation` is what
    // makes Joy's `Tabs` a row vs a column, and the vertical rail's
    // `minWidth: 184` + `flexShrink: 0` left about 120px for the panel
    // inside a 92vw (~359px) dialog — less than the 140px `minWidth` of
    // the Selects the panels are built from, so every settings row
    // overflowed and `overflowX: hidden` clipped it.
    const isMobile = useIsMobile();
    // The phone tab strip scrolls sideways: a fade on the side that has more tabs says so.
    const [stripFade, setStripFade] = useState({ start: false, end: false });
    const updateStripFade = (el: HTMLElement | null) => {
        if (!el) return;
        const start = el.scrollLeft > 4;
        const end = Math.ceil(el.scrollLeft + el.clientWidth) < el.scrollWidth - 4;
        setStripFade((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    // Tab selection is local component state — open the modal,
    // navigate around, close — there's no need to persist this across
    // sessions. Default to "general" because it holds the broadest
    // app-wide preferences (appearance, language, privacy).
    const [tab, setTab] = useState<SettingsTabKey>(firstTab);
    const huddlesOn = useHuddlesOn();
    // Huddles can be switched off while its tab is chosen: then the first tab shows, not nothing.
    const shownTab = tab === "huddles" && !huddlesOn ? firstTab() : tab;
    // A requested tab (`initialTab`) is applied each time the modal opens.
    useEffect(() => {
        if (!open || !initialTab) return;
        // A key that is not an enabled tab (a stale link) opens General, never a blank panel.
        setTab(
            SETTINGS_TABS.some((def) => isThere(def) && def.key === initialTab)
                ? initialTab
                : firstTab()
        );
    }, [open, initialTab]);
    // Browser Back / Forward (MIP-2376): opening Settings and each tab switch is one history
    // entry, so Back returns to the previous tab and from the first one closes Settings.
    const pushedTab = useRef<SettingsTabKey | null>(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    useEffect(() => {
        if (!open) return;
        return subscribeModalHistory(SETTINGS_HISTORY_OWNER, (value) => {
            const page = value as { tab: SettingsTabKey } | null;
            if (!page) {
                pushedTab.current = null;
                onCloseRef.current();
                return;
            }
            pushedTab.current = page.tab;
            setTab(page.tab);
        });
    }, [open]);
    useEffect(() => {
        if (!open) {
            // Closed by any other means (✕, Esc, a link inside a panel): drop its entries, so
            // Back does not reopen it. A no-op when Back itself closed it.
            if (pushedTab.current !== null) {
                pushedTab.current = null;
                closeModalPages(SETTINGS_HISTORY_OWNER);
            }
            return;
        }
        if (pushedTab.current === tab) return;
        // A requested tab is applied by the effect above in this same commit; wait for it, so
        // opening on Developer is one entry, not General and then Developer.
        const requested =
            initialTab && SETTINGS_TABS.some((def) => isThere(def) && def.key === initialTab)
                ? initialTab
                : initialTab
                  ? firstTab()
                  : null;
        if (pushedTab.current === null && requested && requested !== tab) return;
        pushedTab.current = tab;
        pushModalPage(SETTINGS_HISTORY_OWNER, { tab });
    }, [open, tab, initialTab]);
    // The rail follows the shown panel (MIP-2376): when the tab changes by Back / Forward, the
    // focus ring must not stay on the tab that was left (it read as "still selected"), and on
    // a phone the selected tab is scrolled into view in the strip.
    useEffect(() => {
        if (!open) return;
        const frame = window.requestAnimationFrame(() => {
            const selected = document.querySelector<HTMLElement>(
                '[role="tablist"] [role="tab"][aria-selected="true"]'
            );
            if (!selected) return;
            const active = document.activeElement;
            if (
                active instanceof HTMLElement &&
                active !== selected &&
                active.getAttribute("role") === "tab" &&
                active.closest('[role="tablist"]') === selected.closest('[role="tablist"]')
            ) {
                selected.focus({ preventScroll: true });
            }
            selected.scrollIntoView?.({ block: "nearest", inline: "nearest" });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [open, tab]);
    // A link inside a panel that leads to another tab: "Connect your AI" points a Free member
    // at Plan & Usage (MIP-2020), and Developer points at AI apps (MIP-4352).
    useEffect(() => {
        if (!open) return;
        const show = (next: SettingsTabKey) => {
            setTab(next);
            // The button that was pressed unmounts with its panel: put focus on the tab
            // now showing, so a keyboard or screen-reader user is not dropped on <body>.
            window.requestAnimationFrame(() => {
                document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
            });
        };
        const toPlan = () => show("planUsage");
        const toAiApps = () => show("aiApps");
        window.addEventListener(OPEN_PLAN_EVENT, toPlan);
        window.addEventListener(OPEN_AI_APPS_EVENT, toAiApps);
        return () => {
            window.removeEventListener(OPEN_PLAN_EVENT, toPlan);
            window.removeEventListener(OPEN_AI_APPS_EVENT, toAiApps);
        };
    }, [open]);
    // What the editors inside Settings (Skills, a scheduled message) read from the app.
    const editorHost =
        myself && setMyself && useCM && useUISM && useTEM
            ? { myself, setMyself, socket: socket ?? null, useTEM, useCM, useUISM }
            : undefined;
    // The team the Genos tab works in (its memory page and its schedules).
    const genosTeamId =
        useTEM?.currentTeamId || myself?.teamId || localStorage.getItem("teamId") || "";
    // The word filter's allowed words are the owner's and editors' to change.
    const wordsTeamId = allowedWordsTeam(
        genosTeamId,
        myself?.userId,
        useTEM?.currentTeam,
        useTEM?.teamMembers
    );
    return (
        <ModalFrame
            // In the phone app, the app's own bar leads back (MIP-3500).
            closable={!inWebPart()}
            headerInAppBar={titleInAppBar}
            // One height for every tab (MIP-2414): the card must not resize on a switch.
            height={SETTINGS_HEIGHT}
            icon={<SettingsRoundedIcon />}
            open={open}
            size="xl"
            title={t.settings.title}
            // Where Joy's own modals sit (this dialog never set a layer): above
            // the mobile bottom bar, below every dialog a panel raises.
            zIndex={theme.zIndex.modal}
            clearBottomBar
            fillBody
            flush
            headerDivider
            onClose={onClose}
        >
            {/* The header is the frame's; only this body scrolls. The padding is the
                old dialog's: every 8px is 16px off the panel width on a phone. */}
            <Box
                sx={{
                    px: { xs: 1.5, sm: 2.5 },
                    pt: 1.5,
                    pb: { xs: 1.5, sm: 2.5 },
                    flex: "1 1 auto",
                    minHeight: 0,
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                <Tabs
                    orientation={isMobile ? "horizontal" : "vertical"}
                    value={shownTab}
                    sx={{
                        // Sidebar tab list on the left, panel on the
                        // right. The Tabs component flexes children
                        // along its orientation, so a row layout drops
                        // out naturally once orientation flips.
                        bgcolor: "transparent",
                        gap: { xs: 1, md: 2 },
                        minWidth: 0,
                        minHeight: 0,
                        flex: "1 1 auto",
                    }}
                    onChange={(_event, value) => {
                        if (typeof value === "string") setTab(value as SettingsTabKey);
                    }}
                >
                    <TabList
                        ref={updateStripFade}
                        sx={{
                            // Desktop: a fixed-width rail beside the panel.
                            // Mobile: a full-width strip the tabs scroll
                            // inside. `minWidth: 0` is what lets the strip
                            // shrink below its content — a flex container's
                            // automatic minimum size is its min-content
                            // width, so without it the ten tabs would push
                            // the dialog wider than the screen instead of
                            // scrolling.
                            minWidth: { xs: 0, md: 184 },
                            // Never shrinks: in the phone column that is its height, and a
                            // shrunk strip clips its tabs (MIP-3120).
                            flexShrink: 0,
                            // The rail does not scroll with the panel (MIP-3120).
                            alignSelf: { md: "flex-start" },
                            gap: 0.25,
                            overflowX: { xs: "auto", md: "visible" },
                            overflowY: { xs: "hidden", md: "visible" },
                            ...(isMobile && stripFadeSx(stripFade)),
                            scrollbarWidth: "none",
                            "&::-webkit-scrollbar": { display: "none" },
                            // Keeping the tabs at their natural width is
                            // NOT done from here — a `& > *` rule loses to
                            // Joy's own `flex: 'initial'` on the Tab root.
                            // See the note in `SIDEBAR_TAB_SX`.
                        }}
                        onScroll={(e) => updateStripFade(e.currentTarget)}
                    >
                        {SETTINGS_TABS.filter((def) => isOffered(def, huddlesOn)).map(
                            ({ key, Icon, label }) => (
                                <Tab
                                    key={key}
                                    sx={isMobile ? [SIDEBAR_TAB_SX, PHONE_TAB_SX] : SIDEBAR_TAB_SX}
                                    value={key}
                                >
                                    <Icon sx={SIDEBAR_TAB_ICON_SX} />
                                    {label(t)}
                                </Tab>
                            )
                        )}
                    </TabList>

                    <TabPanel data-guide-id="general" sx={PANEL_SX} value="general">
                        <Stack spacing={2}>
                            <AppearanceSection />
                            <LanguageSection />
                            <SidebarSection />
                            <PrivacySection />
                        </Stack>
                    </TabPanel>
                    {canBuyHere() && (
                        <TabPanel data-guide-id="planUsage" sx={PANEL_SX} value="planUsage">
                            <Stack spacing={2}>
                                {/* "Compare plans" navigates to /workspace/plans;
                                close the modal so it doesn't sit on top. */}
                                <PlanUsageSection
                                    onNavigateAway={onClose}
                                    onOpenCreditUsage={() => setTab("aiCreditUsage")}
                                />
                            </Stack>
                        </TabPanel>
                    )}
                    <TabPanel data-guide-id="aiApps" sx={PANEL_SX} value="aiApps">
                        <ConnectedAppsSection />
                    </TabPanel>
                    <TabPanel data-guide-id="aiCreditUsage" sx={PANEL_SX} value="aiCreditUsage">
                        <AiCreditUsageSection onNavigateAway={onClose} />
                    </TabPanel>
                    <TabPanel data-guide-id="spotlight" sx={PANEL_SX} value="spotlight">
                        {/* The "Genos" tab. The panel adds the "What Genos
                            remembers" sub-view; its language button can
                            jump to General because this dialog owns the
                            tab state. */}
                        <GenosSettingsPanel
                            skillsHost={editorHost}
                            teamId={genosTeamId}
                            onOpenLanguageSettings={
                                inWebPart() ? undefined : () => setTab("general")
                            }
                        >
                            <LlmModelSection />
                            <SpotlightSection />
                            <ContentLengthSection />
                            {/* Genos Assist Schedules (MIP-1200): the member's own
                                morning plan, recaps and reports live with the
                                rest of Genos, not under Developer. */}
                            <Sheet
                                sx={{ p: 2, borderRadius: "lg", minWidth: 0 }}
                                variant="outlined"
                            >
                                <SchedulesSection
                                    editorHost={editorHost}
                                    teamId={genosTeamId}
                                    onNavigateAway={onClose}
                                />
                            </Sheet>
                        </GenosSettingsPanel>
                    </TabPanel>
                    <TabPanel data-guide-id="chat" sx={PANEL_SX} value="chat">
                        <Stack spacing={2}>
                            <MessageLayoutSection />
                            <QuickReactionsSection />
                            <MessageActionsSection />
                            <DoubleClickTodoSection />
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="tasks" sx={PANEL_SX} value="tasks">
                        <Stack spacing={2}>
                            {/* Sort settings now live in
                                `TaskTableColumnSettings` (task table /
                                board view config), since they're
                                view-level prefs rather than user-level
                                ones. The two integrations below stay
                                here because they affect cross-feature
                                behaviour. */}
                            <QuickAddRequiredFieldsSection />
                            <AutoCloseOnPrMergeSection />
                            <AutoSyncCalendarSection />
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="notifications" sx={PANEL_SX} value="notifications">
                        <Stack spacing={2}>
                            {/* The three lookups name the muted lists: a muted
                                DM/MDM has no stored name (see
                                `chatDisplayName`), so without these the rows
                                fall back to showing a raw chat UUID. */}
                            <NotificationSettingsPanel
                                allChats={useCM?.allChats}
                                myself={myself}
                                teamMemberProfiles={useTEM?.teamMemberProfiles}
                            />
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="mentionGroups" sx={PANEL_SX} value="mentionGroups">
                        <Stack spacing={2}>
                            {/* All five auxiliary props are needed to
                                render the panel's avatar rows. If any
                                call site forgets them, fall back to a
                                quiet placeholder rather than crash. */}
                            {myself && setMyself && useCM && useUISM ? (
                                <MentionGroupsPanel
                                    myself={myself}
                                    setMyself={setMyself}
                                    socket={socket ?? null}
                                    useCM={useCM}
                                    useTEM={useTEM}
                                    useUISM={useUISM}
                                />
                            ) : (
                                <Typography level="body-sm" sx={{ opacity: 0.7 }}>
                                    {t.common.actions.loading}
                                </Typography>
                            )}
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="customEmoji" sx={PANEL_SX} value="customEmoji">
                        <Stack spacing={2}>
                            {myself ? (
                                <TeamEmojiPanel
                                    myself={myself}
                                    teamMemberProfiles={useTEM?.teamMemberProfiles ?? {}}
                                />
                            ) : (
                                <Typography level="body-sm" sx={{ opacity: 0.7 }}>
                                    {t.common.actions.loading}
                                </Typography>
                            )}
                        </Stack>
                    </TabPanel>
                    {huddlesOn && (
                        <TabPanel data-guide-id="huddles" sx={PANEL_SX} value="huddles">
                            <Stack spacing={2}>
                                <HuddleSettingsSection />
                            </Stack>
                        </TabPanel>
                    )}
                    <TabPanel data-guide-id="shortcuts" sx={PANEL_SX} value="shortcuts">
                        <Stack spacing={2}>
                            <KeyboardShortcutsSection />
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="security" sx={PANEL_SX} value="security">
                        <Stack spacing={2}>
                            <BlockedPeopleSection />
                            <AllowedWordsSection teamId={wordsTeamId} />
                            <PasskeySection />
                            <SignedInPhonesSection />
                            <TwoFactorSection />
                        </Stack>
                    </TabPanel>
                    <TabPanel data-guide-id="account" sx={PANEL_SX} value="account">
                        <Stack spacing={2}>
                            <AccountSettingsSection myself={myself} onNavigateAway={onClose} />
                        </Stack>
                    </TabPanel>
                    {OAUTH_INTEGRATIONS_ENABLED && (
                        <TabPanel data-guide-id="integrations" sx={PANEL_SX} value="integrations">
                            <Stack spacing={2}>
                                <IntegrationsSection />
                            </Stack>
                        </TabPanel>
                    )}
                    <TabPanel data-guide-id="developer" sx={PANEL_SX} value="developer">
                        <DeveloperSettingsSection teamId={localStorage.getItem("teamId")} />
                    </TabPanel>
                </Tabs>
            </Box>
        </ModalFrame>
    );
};
