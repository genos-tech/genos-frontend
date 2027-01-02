import { useCallback, useEffect, useRef, useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import WebhookRoundedIcon from "@mui/icons-material/WebhookRounded";
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    IconButton,
    Input,
    Link,
    Option,
    Select,
    Sheet,
    Stack,
    Typography,
} from "@mui/joy";

import { useAuth } from "../../context/authState";
import { canBuyHere } from "../../features/webPart/webPart";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import {
    API_KEY_EXPIRY_DAYS,
    ApiKey,
    CHANNEL_SCOPED_EVENTS,
    createApiKey,
    createWebhook,
    DEFAULT_API_KEY_EXPIRY_DAYS,
    deleteWebhook,
    listApiKeys,
    listScopeOptions,
    listTeamApiKeys,
    listWebhooks,
    renameApiKey,
    resumeApiKey,
    revokeApiKey,
    revokeTeamApiKey,
    ScopeOptions,
    TeamApiKey,
    WEBHOOK_EVENTS,
    WebhookEndpoint,
} from "../../services/developerApi";
import { focusRing } from "../../theme/tokens";
import { AppTooltip } from "../ui/AppTooltip";
import { CopyIconButton } from "../ui/CopyIconButton";
import { EmptyState } from "../ui/feedback/EmptyState";
import { InfoTip } from "../ui/InfoTip";
import { ConfirmDialog } from "../ui/modal/ConfirmDialog";
import { useRecentAuthPrompt } from "../ui/modal/RecentAuthDialog";
import { invisibleHitAreaSx } from "../ui/touchTargets";
import { AgentUseSection } from "./AgentUseSection";
import { openConnectAppPanel } from "./connectAppPanelHelpers";
import { SecurityLogSection } from "./SecurityLogSection";
import { TeamConnectedAppsSection } from "./TeamConnectedAppsSection";

// Same as the server's email warning window (api_key_expiry_notice.WARN_DAYS).
const EXPIRY_WARN_DAYS = 14;
// Same as the server's `MAX_CONSECUTIVE_FAILURES` (webhook_models).
const MAX_WEBHOOK_FAILURES = 10;

/** What a revoke / delete is waiting on a yes for (MIP-1301). One dialog serves all three. */
type PendingRemoval =
    | { kind: "key"; id: string; name: string }
    | { kind: "teamKey"; id: string; name: string }
    | { kind: "webhook"; id: string; name: string };

type Props = {
    /** Team the webhook half operates on. API keys are per-user, so the
     *  two halves deliberately have different scopes. */
    teamId: string | null;
};

/** "Paused", with why on hover, focus or a tap. No reason is shown when nothing recorded one. */
const PausedChip = ({ label, why }: { label: string; why: string | null }) => {
    const chip = (
        <Chip color="warning" component="span" size="sm" variant="soft">
            {label}
        </Chip>
    );
    if (!why) return chip;
    return (
        <InfoTip
            title={why}
            control={
                <Box
                    component="button"
                    type="button"
                    sx={{
                        ...invisibleHitAreaSx(),
                        appearance: "none",
                        bgcolor: "transparent",
                        border: 0,
                        p: 0,
                        flexShrink: 0,
                        borderRadius: 16,
                        cursor: "help",
                        touchAction: "manipulation",
                        "&:focus-visible": focusRing,
                    }}
                >
                    {chip}
                </Box>
            }
        />
    );
};

/**
 * Settings → Developer: API keys and outbound webhooks.
 *
 * ONE tab, not two. The settings `TabList` already frets in its own
 * comments about ten tabs overflowing the horizontal strip on mobile,
 * and these two things are the same job — "wire Genos into something
 * else" — so they belong behind one door.
 *
 * The load-bearing UI decision here is the ONE-SHOT SECRET. Both the API
 * key and the webhook signing secret are shown exactly once and cannot
 * be recovered (the server stores a hash for one and never re-emits the
 * other). A panel that displayed them like ordinary fields would teach
 * people to expect them back, so they get a distinct, alarming,
 * copy-first treatment that has to be dismissed deliberately.
 */
export const DeveloperSettingsSection = ({ teamId }: Props) => {
    const { t, locale } = useTranslation(withSettings);
    const { accessToken } = useAuth();
    // Creating a key or a webhook, or re-enabling a paused key, asks for the password again
    // (MIP-2240, MIP-2697).
    const { guard, dialog: recentAuthDialog } = useRecentAuthPrompt();
    const d = t.settings.developer;

    const [keys, setKeys] = useState<ApiKey[]>([]);
    // `null` = not a manager of the team (or no team): the section is hidden,
    // not shown empty — a plain member seeing "no team keys" would read it as
    // a fact about the team rather than about their access.
    const [teamKeys, setTeamKeys] = useState<TeamApiKey[] | null>(null);
    const [hooks, setHooks] = useState<WebhookEndpoint[]>([]);
    const [loaded, setLoaded] = useState(false);
    // The team whose webhook list has answered. The form waits for it, so that a member, who
    // may not add one, never sees it (MIP-4313).
    const [hookAccess, setHookAccess] = useState<{ teamId: string | null; allowed: boolean }>();
    const hooksAllowed = hookAccess?.teamId === teamId ? hookAccess.allowed : null;

    // The plaintext, held in memory only until dismissed. Never written
    // to state that outlives the panel, and never re-fetchable.
    const [freshKey, setFreshKey] = useState<string | null>(null);
    const [freshSecret, setFreshSecret] = useState<string | null>(null);

    const [keyName, setKeyName] = useState("");
    const [keyScope, setKeyScope] = useState<"read" | "write">("read");
    const [keyExpiryDays, setKeyExpiryDays] = useState<number>(DEFAULT_API_KEY_EXPIRY_DAYS);
    // Off by default and per key: a planted instruction in something the
    // key reads can ask for the delete, and only this says yes to it.
    const [keyAllowDestructive, setKeyAllowDestructive] = useState(false);
    const [keyBusy, setKeyBusy] = useState(false);
    // The paused key being re-enabled, and the one whose re-enable failed (MIP-2259).
    const [resumingKey, setResumingKey] = useState<string | null>(null);
    const [resumeFailed, setResumeFailed] = useState<string | null>(null);
    // The key whose name is being edited, and the one whose pencil gets the focus back after.
    const [rename, setRename] = useState<{
        id: string;
        name: string;
        busy?: boolean;
        failed?: boolean;
    } | null>(null);
    const [renameDone, setRenameDone] = useState<string | null>(null);

    const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(null);
    const [hookUrl, setHookUrl] = useState("");
    const [hookEvents, setHookEvents] = useState<string[]>([WEBHOOK_EVENTS[0]]);
    const [hookError, setHookError] = useState<string | null>(null);
    const [hookBusy, setHookBusy] = useState(false);
    const [hookProjectIds, setHookProjectIds] = useState<number[]>([]);
    const [hookChannelIds, setHookChannelIds] = useState<string[]>([]);
    const [scopeOptions, setScopeOptions] = useState<ScopeOptions>({
        projects: [],
        channels: [],
    });

    // `message.created` is the only event that REQUIRES a scope. Everything
    // else treats an empty list as "no filter", which is why the two
    // pickers below read so differently.
    const wantsChat = hookEvents.some((e) => CHANNEL_SCOPED_EVENTS.includes(e));

    const { getToken, sessionKey } = useTokenSession(accessToken);
    // Only the newest read is shown: a slow one for the team before must not answer for this one.
    const latestRead = useRef(0);
    const refresh = useCallback(async () => {
        const read = ++latestRead.current;
        const [k, w, tk] = await Promise.all([
            listApiKeys(getToken()),
            teamId ? listWebhooks(getToken(), teamId) : Promise.resolve([]),
            teamId ? listTeamApiKeys(getToken(), teamId) : Promise.resolve(null),
        ]);
        if (read !== latestRead.current) return;
        setKeys(k ?? []);
        setTeamKeys(tk);
        // After a failed read (`null`) an empty list is the honest render, and the create
        // form below surfaces the real reason if they try.
        const allowed = w !== "forbidden";
        setHooks(w === "forbidden" ? [] : (w ?? []));
        setHookAccess({ teamId, allowed });
        setLoaded(true);
        // Scope options are for the create form only, so a failure here
        // yields empty lists rather than an error — a webhook that needs
        // no scope must still be creatable.
        if (teamId && allowed) {
            // `userId` is deliberately not on the auth context (it
            // outlives logout as a last-signed-in marker), so it comes
            // from localStorage the same way every other caller reads it.
            const userId = localStorage.getItem("userId") ?? "";
            const options = await listScopeOptions(getToken(), teamId, userId);
            if (read === latestRead.current) setScopeOptions(options);
        }
    }, [getToken, teamId]);

    useEffect(() => {
        void refresh();
    }, [refresh, sessionKey]);

    const onCreateKey = async () => {
        if (!keyName.trim()) return;
        setKeyBusy(true);
        const res = await guard(
            (recentAuthToken) =>
                createApiKey(accessToken, {
                    name: keyName.trim(),
                    scope: keyScope,
                    expiresInDays: keyExpiryDays,
                    ...(keyAllowDestructive ? { allowDestructive: true } : {}),
                    recentAuthToken,
                }),
            (r) => r.status === "recent_auth" && (r.ask ?? true)
        );
        setKeyBusy(false);
        if (res.status === "created") {
            setFreshKey(res.key);
            setKeyName("");
            // Never carried into the next key: each one is asked for.
            setKeyAllowDestructive(false);
            void refresh();
        }
    };

    const onResumeKey = async (id: string) => {
        setResumingKey(id);
        setResumeFailed(null);
        const res = await guard(
            (recentAuthToken) => resumeApiKey(accessToken, id, recentAuthToken),
            (r) => r.status === "recent_auth" && (r.ask ?? true)
        );
        // `recent_auth` here means the password prompt was cancelled: nothing to say.
        if (res.status === "error") setResumeFailed(id);
        // Refetched either way: a key revoked elsewhere leaves the list.
        await refresh();
        setResumingKey(null);
    };

    const endRename = (id: string) => {
        // Only this key's editor: a slow save must not close one opened since.
        setRename((now) => (now?.id === id ? null : now));
        setRenameDone(id);
    };

    const onRenameKey = async () => {
        if (!rename || rename.busy) return;
        const { id } = rename;
        const name = rename.name.trim();
        if (!name) return;
        if (name === keys.find((k) => k.id === id)?.name) {
            endRename(id);
            return;
        }
        setRename({ id, name, busy: true });
        if (!(await renameApiKey(getToken(), id, name))) {
            setRename((now) => (now?.id === id ? { id, name, failed: true } : now));
            return;
        }
        // Shown at once; the refetch brings the team list up to date.
        setKeys((all) => all.map((k) => (k.id === id ? { ...k, name } : k)));
        endRename(id);
        void refresh();
    };

    const onCreateHook = async () => {
        if (!teamId || !hookUrl.trim() || hookEvents.length === 0) return;
        if (wantsChat && hookChannelIds.length === 0) {
            setHookError(d.webhooks.chatNeedsChannels);
            return;
        }
        setHookBusy(true);
        setHookError(null);
        const res = await guard(
            (recentAuthToken) =>
                createWebhook(accessToken, {
                    teamId,
                    url: hookUrl.trim(),
                    events: hookEvents,
                    projectIds: hookProjectIds,
                    channelIds: wantsChat ? hookChannelIds : [],
                    recentAuthToken,
                }),
            (r) => r.status === "recent_auth" && (r.ask ?? true)
        );
        setHookBusy(false);
        if (res.status === "recent_auth") {
            // The person cancelled the password prompt: nothing was created, nothing to say.
            return;
        }
        if (res.status === "created") {
            setFreshSecret(res.secret);
            setHookUrl("");
            setHookProjectIds([]);
            setHookChannelIds([]);
            void refresh();
        } else if (res.status === "invalid") {
            // Verbatim from the server. "Webhook URL must resolve to a
            // public address" is the difference between the person
            // fixing their tunnel and filing a bug against us.
            setHookError(res.message);
        } else if (res.status === "limit") {
            setHookError(
                !canBuyHere()
                    ? t.app.snackbar.limitReachedInApp
                    : res.limit === 0
                      ? d.webhooks.planLimitFree
                      : fmt(d.webhooks.planLimit, { limit: res.limit, used: res.used })
            );
        } else if (res.status === "forbidden") {
            setHookError(d.webhooks.managerOnly);
        } else {
            setHookError(d.webhooks.createFailed);
        }
    };

    // Keys made before every key had to expire still carry `null`, and
    // they really do never expire — saying so is the nudge to replace
    // them, so it is not hidden as a blank.
    // The last two weeks say how many days are left (MIP-795), matching the email the owner gets
    // at the same point; before that, the date.
    const expiryLabel = (k: ApiKey) => {
        if (!k.expiresAt) return d.keys.neverExpires;
        const msLeft = new Date(k.expiresAt).getTime() - Date.now();
        if (msLeft > 0 && msLeft <= EXPIRY_WARN_DAYS * 86_400_000) {
            return fmt(d.keys.expiresSoon, { count: Math.max(1, Math.ceil(msLeft / 86_400_000)) });
        }
        return fmt(d.keys.expiresOn, { date: new Date(k.expiresAt).toLocaleDateString(locale) });
    };

    // The wording of the open confirm: a key says "revoke", a webhook "delete".
    const removalCopy =
        pendingRemoval?.kind === "webhook"
            ? d.webhooks.deleteDialog
            : pendingRemoval
              ? {
                    ...d.keys.revokeDialog,
                    body:
                        pendingRemoval.kind === "teamKey"
                            ? d.keys.revokeDialog.bodyTeam
                            : d.keys.revokeDialog.body,
                }
              : null;

    return (
        <Stack spacing={3}>
            {/* ── API keys ─────────────────────────────────────────── */}
            <Stack spacing={1.5}>
                <Stack alignItems="center" direction="row" spacing={1}>
                    <KeyRoundedIcon sx={{ fontSize: 18 }} />
                    <Typography level="title-md">{d.keys.title}</Typography>
                </Stack>
                <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                    {d.keys.blurb}{" "}
                    {/* Someone who already has a key looks HERE for the
                        reference, not on the marketing site. Opens in a
                        new tab so it never costs them an unsaved form. */}
                    <Link href="/developers" rel="noreferrer" target="_blank">
                        {d.docsLink}
                    </Link>
                </Typography>
                {/* Claude and ChatGPT connect with a sign-in, not a key: point the
                    person who came here for one at the panel above. A button, not
                    a #hash link: the hash would be the router's to handle. */}
                <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                    {d.keys.connectPointer}{" "}
                    <Link component="button" type="button" onClick={openConnectAppPanel}>
                        {d.keys.connectPointerLink}
                    </Link>
                </Typography>
                <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                    {d.keys.keyVsPlugin}{" "}
                    <Link href="/docs/connecting" rel="noopener noreferrer" target="_blank">
                        {d.keys.keyVsPluginLink}
                    </Link>
                </Typography>

                {freshKey && (
                    <Alert
                        color="warning"
                        startDecorator={<WarningAmberRoundedIcon />}
                        sx={{ alignItems: "flex-start" }}
                        variant="soft"
                    >
                        <Stack spacing={1} sx={{ minWidth: 0, width: "100%" }}>
                            <Typography level="title-sm">{d.oneShot.title}</Typography>
                            <Typography level="body-xs">{d.oneShot.body}</Typography>
                            <Stack alignItems="center" direction="row" spacing={1}>
                                <Input
                                    size="sm"
                                    sx={{ flex: 1, fontFamily: "monospace", minWidth: 0 }}
                                    value={freshKey}
                                    readOnly
                                />
                                <CopyIconButton
                                    thing={d.oneShot.thingKey}
                                    value={freshKey}
                                    variant="soft"
                                />
                            </Stack>
                            <Button
                                color="neutral"
                                size="sm"
                                sx={{ alignSelf: "flex-start" }}
                                variant="soft"
                                onClick={() => setFreshKey(null)}
                            >
                                {d.oneShot.dismiss}
                            </Button>
                        </Stack>
                    </Alert>
                )}

                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <Input
                        placeholder={d.keys.namePlaceholder}
                        size="sm"
                        sx={{ flex: 1, minWidth: 0 }}
                        value={keyName}
                        onChange={(e) => setKeyName(e.target.value)}
                    />
                    <Select
                        size="sm"
                        sx={{ minWidth: 120 }}
                        value={keyScope}
                        onChange={(_, v) => {
                            const scope = (v as "read" | "write") ?? "read";
                            setKeyScope(scope);
                            // The server refuses it on a read key.
                            if (scope !== "write") setKeyAllowDestructive(false);
                        }}
                    >
                        <Option value="read">{d.keys.scopeRead}</Option>
                        <Option value="write">{d.keys.scopeWrite}</Option>
                    </Select>
                    <Select
                        aria-label={d.keys.expiryLabel}
                        size="sm"
                        sx={{ minWidth: 120 }}
                        value={keyExpiryDays}
                        onChange={(_, v) => setKeyExpiryDays(v ?? DEFAULT_API_KEY_EXPIRY_DAYS)}
                    >
                        {API_KEY_EXPIRY_DAYS.map((days) => (
                            <Option key={days} value={days}>
                                {fmt(d.keys.expiryDays, { count: days })}
                            </Option>
                        ))}
                    </Select>
                    <Button
                        disabled={!keyName.trim()}
                        loading={keyBusy}
                        size="sm"
                        startDecorator={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                        onClick={onCreateKey}
                    >
                        {d.keys.create}
                    </Button>
                </Stack>
                {keyScope === "write" && (
                    <Checkbox
                        checked={keyAllowDestructive}
                        color="danger"
                        label={d.keys.allowDestructive}
                        size="sm"
                        slotProps={{ label: { sx: { fontSize: "0.8125rem" } } }}
                        onChange={(e) => setKeyAllowDestructive(e.target.checked)}
                    />
                )}

                {loaded && keys.length === 0 && (
                    <EmptyState body={d.keys.empty} data-empty="api-keys" size="xs" />
                )}
                {keys.map((k) => (
                    <Sheet
                        key={k.id}
                        sx={{ borderRadius: 8, p: 1.25, minWidth: 0 }}
                        variant="soft"
                    >
                        {rename?.id === k.id ? (
                            <Box
                                component="form"
                                sx={{ display: "flex", flexWrap: "wrap", gap: 1, minWidth: 0 }}
                                onKeyDown={(e: React.KeyboardEvent) => {
                                    // Escape leaves the field, not the Settings dialog.
                                    if (e.key !== "Escape") return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    endRename(k.id);
                                }}
                                onSubmit={(e: React.FormEvent) => {
                                    e.preventDefault();
                                    void onRenameKey();
                                }}
                            >
                                <Input
                                    size="sm"
                                    sx={{ flex: "1 1 180px", minWidth: 0 }}
                                    value={rename.name}
                                    slotProps={{
                                        input: {
                                            "aria-label": fmt(d.keys.renameNamed, {
                                                name: k.name,
                                            }),
                                            maxLength: 100,
                                            autoComplete: "off",
                                        },
                                    }}
                                    autoFocus
                                    onChange={(e) => setRename({ id: k.id, name: e.target.value })}
                                />
                                <Button
                                    disabled={!rename.name.trim()}
                                    loading={rename.busy}
                                    size="sm"
                                    type="submit"
                                >
                                    {d.keys.renameSave}
                                </Button>
                                <Button
                                    color="neutral"
                                    size="sm"
                                    variant="plain"
                                    onClick={() => endRename(k.id)}
                                >
                                    {d.keys.renameCancel}
                                </Button>
                                {rename.failed && (
                                    <Typography
                                        color="danger"
                                        level="body-xs"
                                        role="alert"
                                        sx={{ width: "100%" }}
                                    >
                                        {d.keys.renameFailed}
                                    </Typography>
                                )}
                            </Box>
                        ) : (
                            <Stack
                                alignItems="center"
                                direction="row"
                                flexWrap="wrap"
                                spacing={1}
                                sx={{ minWidth: 0 }}
                                useFlexGap
                            >
                                <Box sx={{ minWidth: 0, flex: "1 1 160px" }}>
                                    <Typography level="title-sm" noWrap>
                                        {k.name}
                                    </Typography>
                                    <Typography
                                        level="body-xs"
                                        sx={{ opacity: 0.7, fontFamily: "monospace" }}
                                        noWrap
                                    >
                                        {k.prefix}…
                                    </Typography>
                                    <Typography level="body-xs" sx={{ opacity: 0.7 }} noWrap>
                                        {expiryLabel(k)}
                                    </Typography>
                                    {k.suspendedAt && (
                                        <Button
                                            loading={resumingKey === k.id}
                                            size="sm"
                                            sx={{ mt: 0.75 }}
                                            aria-label={fmt(d.keys.reEnableNamed, {
                                                name: k.name,
                                            })}
                                            onClick={() => void onResumeKey(k.id)}
                                        >
                                            {d.keys.reEnable}
                                        </Button>
                                    )}
                                    {k.suspendedAt && resumeFailed === k.id && (
                                        <Typography color="danger" level="body-xs" role="alert">
                                            {d.keys.reEnableFailed}
                                        </Typography>
                                    )}
                                </Box>
                                {/* Wraps under the name where there is no room beside it. */}
                                <Stack
                                    alignItems="center"
                                    direction="row"
                                    spacing={1}
                                    sx={{ ml: "auto" }}
                                >
                                    {k.suspendedAt && (
                                        <Chip color="warning" size="sm" variant="soft">
                                            {d.keys.paused}
                                        </Chip>
                                    )}
                                    {k.allowDestructive && (
                                        <Chip color="danger" size="sm" variant="soft">
                                            {d.keys.destructiveChip}
                                        </Chip>
                                    )}
                                    <Chip size="sm" variant="soft">
                                        {k.scope === "write"
                                            ? d.keys.scopeWrite
                                            : d.keys.scopeRead}
                                    </Chip>
                                    <AppTooltip title={d.keys.rename}>
                                        <IconButton
                                            aria-label={fmt(d.keys.renameNamed, { name: k.name })}
                                            autoFocus={renameDone === k.id}
                                            size="sm"
                                            variant="plain"
                                            onClick={() => setRename({ id: k.id, name: k.name })}
                                        >
                                            <EditRoundedIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </AppTooltip>
                                    <AppTooltip title={d.keys.revoke}>
                                        <IconButton
                                            color="danger"
                                            size="sm"
                                            variant="plain"
                                            aria-label={fmt(d.teamKeys.revokeNamed, {
                                                name: k.name,
                                            })}
                                            onClick={() =>
                                                setPendingRemoval({
                                                    kind: "key",
                                                    id: k.id,
                                                    name: k.name,
                                                })
                                            }
                                        >
                                            <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </AppTooltip>
                                </Stack>
                            </Stack>
                        )}
                    </Sheet>
                ))}
            </Stack>

            {/* ── Team keys (owner or editor) ──────────────────────── */}
            {/* Every live key bound to this team, whoever minted it. An
                editor's team key acts on the team for up to a year, and
                the list above shows the caller's own keys only, so
                without this the owner could neither see nor stop it. */}
            {teamId && teamKeys && (
                <Stack spacing={1.5}>
                    <Stack alignItems="center" direction="row" spacing={1}>
                        <GroupsRoundedIcon sx={{ fontSize: 18 }} />
                        <Typography level="title-md">{d.teamKeys.title}</Typography>
                    </Stack>
                    <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                        {d.teamKeys.blurb}
                    </Typography>
                    {teamKeys.length === 0 && (
                        <EmptyState body={d.teamKeys.empty} data-empty="team-keys" size="xs" />
                    )}
                    {teamKeys.map((k) => (
                        <Sheet
                            key={k.id}
                            sx={{ borderRadius: 8, p: 1.25, minWidth: 0 }}
                            variant="soft"
                        >
                            <Stack
                                alignItems="center"
                                direction="row"
                                spacing={1}
                                sx={{ minWidth: 0 }}
                            >
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                    <Typography level="title-sm" noWrap>
                                        {k.name}
                                    </Typography>
                                    <Typography level="body-xs" sx={{ opacity: 0.7 }} noWrap>
                                        {fmt(d.teamKeys.createdBy, {
                                            name:
                                                k.userName ||
                                                k.userEmail ||
                                                d.teamKeys.unknownMember,
                                        })}
                                    </Typography>
                                    <Typography level="body-xs" sx={{ opacity: 0.7 }} noWrap>
                                        <Box component="span" sx={{ fontFamily: "monospace" }}>
                                            {k.prefix}…
                                        </Box>{" "}
                                        · {expiryLabel(k)}
                                    </Typography>
                                </Box>
                                {/* Only its owner can re-enable it, from their own list above. */}
                                {k.suspendedAt && (
                                    <Chip color="warning" size="sm" variant="soft">
                                        {d.keys.paused}
                                    </Chip>
                                )}
                                {k.allowDestructive && (
                                    <Chip color="danger" size="sm" variant="soft">
                                        {d.keys.destructiveChip}
                                    </Chip>
                                )}
                                <Chip size="sm" variant="soft">
                                    {k.scope === "write" ? d.keys.scopeWrite : d.keys.scopeRead}
                                </Chip>
                                {/* An editor sees every key but ends only a viewer's or their
                                    own; the server decides, this only hides the button. */}
                                {k.revocable !== false && (
                                    <AppTooltip title={d.keys.revoke}>
                                        <IconButton
                                            color="danger"
                                            size="sm"
                                            variant="plain"
                                            aria-label={fmt(d.teamKeys.revokeNamed, {
                                                name: k.name,
                                            })}
                                            onClick={() =>
                                                setPendingRemoval({
                                                    kind: "teamKey",
                                                    id: k.id,
                                                    name: k.name,
                                                })
                                            }
                                        >
                                            <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </AppTooltip>
                                )}
                            </Stack>
                        </Sheet>
                    ))}
                </Stack>
            )}

            {/* The AI apps connected by members that can work in this team (MIP-1371):
                renders nothing unless the caller is the owner or an editor. */}
            {teamId && <TeamConnectedAppsSection teamId={teamId} />}

            {/* ── AI app use counts (owner only; hides itself otherwise) ── */}
            {teamId && <AgentUseSection teamId={teamId} />}

            {/* ── Security log (owner only; hides itself otherwise) ── */}
            {teamId && <SecurityLogSection teamId={teamId} />}

            {/* ── Webhooks ─────────────────────────────────────────── */}
            <Stack spacing={1.5}>
                <Stack alignItems="center" direction="row" spacing={1}>
                    <WebhookRoundedIcon sx={{ fontSize: 18 }} />
                    <Typography level="title-md">{d.webhooks.title}</Typography>
                </Stack>
                <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                    {d.webhooks.blurb}
                </Typography>

                {hooksAllowed === false && (
                    <Typography level="body-sm">{d.webhooks.managerOnly}</Typography>
                )}
                {hooksAllowed && (
                    <>
                        {freshSecret && (
                            <Alert
                                color="warning"
                                startDecorator={<WarningAmberRoundedIcon />}
                                sx={{ alignItems: "flex-start" }}
                                variant="soft"
                            >
                                <Stack spacing={1} sx={{ minWidth: 0, width: "100%" }}>
                                    <Typography level="title-sm">
                                        {d.oneShot.secretTitle}
                                    </Typography>
                                    <Typography level="body-xs">{d.oneShot.secretBody}</Typography>
                                    <Stack alignItems="center" direction="row" spacing={1}>
                                        <Input
                                            size="sm"
                                            sx={{ flex: 1, fontFamily: "monospace", minWidth: 0 }}
                                            value={freshSecret}
                                            readOnly
                                        />
                                        <CopyIconButton
                                            thing={d.oneShot.thingSecret}
                                            value={freshSecret}
                                            variant="soft"
                                        />
                                    </Stack>
                                    <Button
                                        color="neutral"
                                        size="sm"
                                        sx={{ alignSelf: "flex-start" }}
                                        variant="soft"
                                        onClick={() => setFreshSecret(null)}
                                    >
                                        {d.oneShot.dismiss}
                                    </Button>
                                </Stack>
                            </Alert>
                        )}

                        <Input
                            error={!!hookError}
                            placeholder={d.webhooks.urlPlaceholder}
                            size="sm"
                            sx={{ minWidth: 0 }}
                            value={hookUrl}
                            onChange={(e) => {
                                setHookUrl(e.target.value);
                                setHookError(null);
                            }}
                        />
                        <Stack direction="row" flexWrap="wrap" spacing={1.5} useFlexGap>
                            {WEBHOOK_EVENTS.map((ev) => (
                                <Checkbox
                                    key={ev}
                                    checked={hookEvents.includes(ev)}
                                    label={ev}
                                    size="sm"
                                    onChange={(e) =>
                                        setHookEvents((prev) =>
                                            e.target.checked
                                                ? [...prev, ev]
                                                : prev.filter((x) => x !== ev)
                                        )
                                    }
                                />
                            ))}
                        </Stack>
                        {/* Project filter — OPTIONAL. Nothing selected means every
                    project, which is what this endpoint did before scope
                    existed, so the copy has to say so or an empty picker
                    reads as "you will receive nothing". */}
                        {scopeOptions.projects.length > 0 && (
                            <Box sx={{ minWidth: 0 }}>
                                <Typography level="body-xs" sx={{ opacity: 0.7, mb: 0.5 }}>
                                    {hookProjectIds.length === 0
                                        ? d.webhooks.projectScopeAll
                                        : d.webhooks.projectScopeSome}
                                </Typography>
                                <Stack direction="row" flexWrap="wrap" spacing={1.5} useFlexGap>
                                    {scopeOptions.projects.map((p) => (
                                        <Checkbox
                                            key={p.id}
                                            checked={hookProjectIds.includes(p.id)}
                                            label={p.name}
                                            size="sm"
                                            onChange={(e) =>
                                                setHookProjectIds((prev) =>
                                                    e.target.checked
                                                        ? [...prev, p.id]
                                                        : prev.filter((x) => x !== p.id)
                                                )
                                            }
                                        />
                                    ))}
                                </Stack>
                            </Box>
                        )}

                        {/* Channel allow-list — REQUIRED once a chat event is
                    ticked, and only rendered then. DMs are absent from
                    `scopeOptions.channels` entirely: offering one and
                    then rejecting it would have implied that routing a
                    private conversation to an external URL is a
                    supported idea that merely failed validation. */}
                        {wantsChat && (
                            <Box sx={{ minWidth: 0 }}>
                                <Typography level="body-xs" sx={{ opacity: 0.7, mb: 0.5 }}>
                                    {d.webhooks.channelScopeRequired}
                                </Typography>
                                {scopeOptions.channels.length === 0 ? (
                                    <Typography color="warning" level="body-xs">
                                        {d.webhooks.noEligibleChannels}
                                    </Typography>
                                ) : (
                                    <Stack
                                        direction="row"
                                        flexWrap="wrap"
                                        spacing={1.5}
                                        useFlexGap
                                    >
                                        {scopeOptions.channels.map((c) => (
                                            <Checkbox
                                                key={c.id}
                                                checked={hookChannelIds.includes(c.id)}
                                                label={c.title}
                                                size="sm"
                                                onChange={(e) =>
                                                    setHookChannelIds((prev) =>
                                                        e.target.checked
                                                            ? [...prev, c.id]
                                                            : prev.filter((x) => x !== c.id)
                                                    )
                                                }
                                            />
                                        ))}
                                    </Stack>
                                )}
                            </Box>
                        )}

                        {hookError && (
                            <Typography color="danger" level="body-xs">
                                {hookError}
                            </Typography>
                        )}
                        <Button
                            loading={hookBusy}
                            size="sm"
                            startDecorator={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                            sx={{ alignSelf: "flex-start" }}
                            disabled={
                                !teamId ||
                                !hookUrl.trim() ||
                                hookEvents.length === 0 ||
                                (wantsChat && hookChannelIds.length === 0)
                            }
                            onClick={onCreateHook}
                        >
                            {d.webhooks.create}
                        </Button>

                        {loaded && hooks.length === 0 && (
                            <EmptyState body={d.webhooks.empty} data-empty="webhooks" size="xs" />
                        )}
                        {hooks.map((h) => (
                            <Sheet
                                key={h.id}
                                sx={{ borderRadius: 8, p: 1.25, minWidth: 0 }}
                                variant="soft"
                            >
                                <Stack
                                    alignItems="center"
                                    direction="row"
                                    spacing={1}
                                    sx={{ minWidth: 0 }}
                                >
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography level="title-sm" noWrap>
                                            {h.url}
                                        </Typography>
                                        <Typography level="body-xs" sx={{ opacity: 0.7 }} noWrap>
                                            {h.events.join(", ")}
                                        </Typography>
                                    </Box>
                                    {/* The server disables an endpoint after 10
                                consecutive failures, and pauses one whose
                                maker no longer manages the team; support can
                                switch one off too. Saying so is the difference
                                between "our webhooks stopped" and a support
                                ticket. */}
                                    {!h.isActive &&
                                        (h.consecutiveFailures >= MAX_WEBHOOK_FAILURES ? (
                                            <Chip color="danger" size="sm" variant="soft">
                                                {d.webhooks.disabled}
                                            </Chip>
                                        ) : (
                                            <PausedChip
                                                label={d.webhooks.paused}
                                                why={
                                                    h.pausedBy === "support"
                                                        ? d.webhooks.pausedBySupport
                                                        : h.pausedBy === null
                                                          ? null
                                                          : d.webhooks.pausedWhy
                                                }
                                            />
                                        ))}
                                    <CopyIconButton thing={d.oneShot.thingUrl} value={h.url} />
                                    <AppTooltip title={d.webhooks.delete}>
                                        <IconButton
                                            color="danger"
                                            size="sm"
                                            variant="plain"
                                            aria-label={fmt(d.webhooks.deleteNamed, {
                                                name: h.url,
                                            })}
                                            onClick={() =>
                                                setPendingRemoval({
                                                    kind: "webhook",
                                                    id: h.id,
                                                    name: h.url,
                                                })
                                            }
                                        >
                                            <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </AppTooltip>
                                </Stack>
                            </Sheet>
                        ))}
                    </>
                )}
            </Stack>

            {/* Revoke and delete take effect at once and have no undo (the key's
                token is checked on every request; a webhook's signing secret goes
                with it), so each asks first (MIP-1301). */}
            {pendingRemoval && removalCopy && (
                <ConfirmDialog
                    cancelLabel={t.common.actions.cancel}
                    confirmLabel={removalCopy.confirm}
                    description={removalCopy.body}
                    entityName={pendingRemoval.name}
                    title={removalCopy.title}
                    closeOnConfirm
                    destructive
                    open
                    onClose={() => setPendingRemoval(null)}
                    onConfirm={async () => {
                        const target = pendingRemoval;
                        const done =
                            target.kind === "key"
                                ? await revokeApiKey(accessToken, target.id)
                                : target.kind === "teamKey"
                                  ? teamId != null &&
                                    (await revokeTeamApiKey(accessToken, teamId, target.id))
                                  : await deleteWebhook(accessToken, target.id);
                        // A refusal stays in the dialog with a message; a plain `false`
                        // would keep it open and say nothing.
                        if (!done) throw new Error(t.common.errors.generic);
                        void refresh();
                    }}
                />
            )}
            {recentAuthDialog}
        </Stack>
    );
};
