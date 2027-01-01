import { useCallback, useEffect, useId, useRef, useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import LaptopRoundedIcon from "@mui/icons-material/LaptopRounded";
import SmartphoneRoundedIcon from "@mui/icons-material/SmartphoneRounded";
import {
    Alert,
    Box,
    Button,
    Chip,
    FormControl,
    FormLabel,
    Input,
    Sheet,
    Stack,
    Typography,
} from "@mui/joy";

import { getMfaStatus } from "./services/mfa";
import {
    confirmPausedPasskey,
    createPasskeyOnDevice,
    finishPasskeyRegistration,
    listPasskeys,
    Passkey,
    PasskeyList,
    PasskeyRefusal,
    PasskeyResult,
    removePasskey,
    renamePasskey,
    RESET_REVIEW,
    startPasskeyRegistration,
} from "./services/passkeys";

import { AppTooltip } from "../../components/ui/AppTooltip";
import { Spinner } from "../../components/ui/feedback/Skeleton";
import { toast } from "../../components/ui/feedback/toastStore";
import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { useRecentAuthPrompt } from "../../components/ui/modal/RecentAuthDialog";
import { MoreMenu } from "../../components/ui/MoreMenu";
import { useAuth } from "../../context/authState";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../i18n";
import { passkeysSupported } from "../../services/passkeyCeremony";
import type { RecentAuthAsk } from "../../services/recentAuth";
import { g } from "../../theme/tokens";
import { inMacApp } from "../desktop/macApp";
import { inWebPart } from "../webPart/webPart";
import { formatPasskeyWhen } from "./passkeyWhen";

const LABEL_MAX_LENGTH = 64;

// The default name the server gives is "<device> · <browser>". A renamed passkey that no longer
// says what it is gets the key.
const deviceIcon = (label: string) => {
    if (/\b(iPhone|iPad|Android)\b/.test(label)) return <SmartphoneRoundedIcon />;
    if (/\b(Mac|Windows|Linux|Chromebook)\b/.test(label)) return <LaptopRoundedIcon />;
    return <KeyRoundedIcon />;
};

/** What "Confirm it's you" has to ask for before the call can run again, if anything. */
const confirmationFor = (r: PasskeyResult<unknown>): RecentAuthAsk | false => {
    if (r.ok) return false;
    if (r.code === "recent_auth") return true;
    return r.code === "recent_passkey" && "passkey";
};

/**
 * Settings > Security: the person's passkeys (MIP-2982). List, add, rename and remove, and confirm
 * one that a password reset paused (MIP-3018).
 *
 * The section draws nothing until the server has answered, and nothing at all when it says
 * passkeys are switched off. Adding and removing ask "Confirm it's you" when the server wants it.
 * A browser that cannot make passkeys still lists them, so they can be removed from there.
 */
export const PasskeySection = () => {
    const { t, locale } = useTranslation();
    const { accessToken } = useAuth();
    const m = t.security.passkeys;
    const errors = t.security.errors;
    const titleId = useId();
    const addRef = useRef<HTMLButtonElement>(null);
    const supported = passkeysSupported();

    const [list, setList] = useState<PasskeyList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [renaming, setRenaming] = useState<Passkey | null>(null);
    const [name, setName] = useState("");
    const [renameError, setRenameError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [removing, setRemoving] = useState<Passkey | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const { guard, dialog: confirmItsYou } = useRecentAuthPrompt({
        description: m.confirmDescription,
    });
    // A paused passkey comes back with the password only, never with another passkey.
    const { guard: passwordGuard, dialog: confirmWithPassword } = useRecentAuthPrompt({
        description: m.confirmPausedDescription,
        passwordOnly: true,
    });
    const [confirmingId, setConfirmingId] = useState<string | null>(null);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    const refresh = useCallback(async () => {
        setList(await listPasskeys(getToken()));
    }, [getToken]);

    useEffect(() => {
        let cancelled = false;
        void listPasskeys(getToken()).then((next) => {
            if (!cancelled) setList(next);
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);

    // Only an account that signs in with email and password can reset it, which is what the Remove
    // question offers. The two-step status says so (`eligible`); no answer reads as "no".
    const [canReset, setCanReset] = useState(false);
    const hasPasskeys = list?.status === "ok" && list.passkeys.length > 0;
    useEffect(() => {
        if (!hasPasskeys) return;
        let cancelled = false;
        void getMfaStatus(getToken()).then((status) => {
            if (!cancelled) setCanReset(!!status?.eligible);
        });
        return () => {
            cancelled = true;
            // Another session must not inherit this account's answer.
            setCanReset(false);
        };
    }, [getToken, sessionKey, hasPasskeys]);

    if (!list || list.status === "off") return null;

    const wording = (code: PasskeyRefusal): string => {
        switch (code) {
            case "recent_signin":
                return m.signInAgain;
            case "limit":
                return m.limitReached;
            case "invalid_label":
                return m.invalidName;
            case "expired":
                return errors.noSetup;
            case "throttled":
                return errors.throttled;
            case "network":
                return errors.network;
            default:
                return errors.generic;
        }
    };

    const openRename = (passkey: Passkey) => {
        setError(null);
        setRenameError(null);
        setName(passkey.label);
        setRenaming(passkey);
    };

    const add = async () => {
        setError(null);
        setAdding(true);
        try {
            const started = await guard(
                (token) => startPasskeyRegistration(getToken(), token),
                confirmationFor
            );
            if (!started.ok) {
                // Still asking here means the person closed "Confirm it's you".
                if (!confirmationFor(started)) setError(wording(started.code));
                return;
            }
            const made = await createPasskeyOnDevice(started.data.options);
            if (made.status === "cancelled") return;
            if (made.status !== "ok") {
                setError(made.status === "already_registered" ? m.alreadyHere : errors.generic);
                return;
            }
            const saved = await finishPasskeyRegistration(
                getToken(),
                started.data.challengeId,
                made.credential
            );
            if (!saved.ok) {
                setError(wording(saved.code));
                return;
            }
            setList((current) =>
                current?.status === "ok"
                    ? { status: "ok", passkeys: [saved.data, ...current.passkeys] }
                    : current
            );
            toast.success(m.added);
            openRename(saved.data);
        } finally {
            setAdding(false);
        }
    };

    const saveName = async () => {
        if (!renaming || saving) return;
        const label = name.trim();
        if (!label) return;
        if (label === renaming.label) {
            setRenaming(null);
            return;
        }
        setSaving(true);
        setRenameError(null);
        const res = await renamePasskey(getToken(), renaming.id, label);
        setSaving(false);
        if (!res.ok && res.code !== "gone") {
            setRenameError(wording(res.code));
            return;
        }
        setRenaming(null);
        await refresh();
    };

    const remove = async (passkey: Passkey) => {
        // Close the question first: "Confirm it's you" may open next.
        setRemoving(null);
        setError(null);
        setRemovingId(passkey.id);
        try {
            const res = await guard(
                (token) => removePasskey(getToken(), passkey.id, token),
                confirmationFor
            );
            if (confirmationFor(res)) return;
            // `gone`: removed somewhere else already, which is what was asked for.
            if (!res.ok && res.code !== "gone") {
                setError(wording(res.code));
                return;
            }
            toast.success(m.removed);
            // The row's menu button goes with the row; keep the keyboard in the section.
            addRef.current?.focus();
            await refresh();
        } finally {
            setRemovingId(null);
        }
    };

    const confirmPaused = async (passkey: Passkey) => {
        setError(null);
        setConfirmingId(passkey.id);
        try {
            const res = await passwordGuard(
                (token) => confirmPausedPasskey(getToken(), passkey.id, token),
                confirmationFor
            );
            if (confirmationFor(res)) return;
            if (res.ok) {
                toast.success(m.confirmed);
                // The button goes with the paused line; keep the keyboard in the section.
                addRef.current?.focus();
            } else if (res.code !== "gone") {
                setError(wording(res.code));
            }
            await refresh();
        } finally {
            setConfirmingId(null);
        }
    };

    const passkeys = list.status === "ok" ? list.passkeys : [];

    return (
        <Box aria-labelledby={titleId} component="section" data-testid="passkey-section">
            <Typography id={titleId} level="title-sm">
                {m.title}
            </Typography>
            <Typography level="body-xs" sx={{ mt: 0.5, mb: 1.5 }}>
                {m.description}
            </Typography>

            {list.status === "error" ? (
                <Alert
                    color="danger"
                    size="sm"
                    endDecorator={
                        <Button
                            color="danger"
                            size="sm"
                            variant="soft"
                            onClick={() => void refresh()}
                        >
                            {t.security.twoFactor.retry}
                        </Button>
                    }
                >
                    {t.security.twoFactor.loadFailed}
                </Alert>
            ) : (
                <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
                    {passkeys.length > 0 && (
                        <Sheet
                            component="ul"
                            variant="outlined"
                            sx={{
                                alignSelf: "stretch",
                                borderRadius: g.radius.md,
                                listStyle: "none",
                                m: 0,
                                p: 0,
                            }}
                        >
                            {passkeys.map((passkey, index) => (
                                <Box
                                    key={passkey.id}
                                    component="li"
                                    data-testid="passkey-row"
                                    sx={{
                                        alignItems: "flex-start",
                                        borderTop: index ? "1px solid" : "none",
                                        borderColor: "divider",
                                        display: "flex",
                                        gap: 1.25,
                                        px: 1.5,
                                        py: 1.25,
                                    }}
                                >
                                    <Box
                                        sx={{ color: g.text.secondary, display: "flex", mt: 0.25 }}
                                        aria-hidden
                                    >
                                        {deviceIcon(passkey.label)}
                                    </Box>
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        <Stack
                                            direction="row"
                                            sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
                                        >
                                            <Typography
                                                id={`${titleId}-${passkey.id}`}
                                                level="title-sm"
                                                sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                                            >
                                                <bdi>{passkey.label}</bdi>
                                            </Typography>
                                            {passkey.synced && (
                                                <AppTooltip maxWidth={240} title={m.syncedHelp}>
                                                    <Chip
                                                        color="neutral"
                                                        size="sm"
                                                        tabIndex={0}
                                                        variant="soft"
                                                    >
                                                        {m.synced}
                                                    </Chip>
                                                </AppTooltip>
                                            )}
                                        </Stack>
                                        <Typography level="body-xs">
                                            {fmt(m.addedOn, {
                                                date: new Date(
                                                    passkey.createdAt
                                                ).toLocaleDateString(locale, {
                                                    dateStyle: "medium",
                                                }),
                                            })}
                                            {" · "}
                                            {passkey.lastUsedAt
                                                ? fmt(m.lastUsed, {
                                                      when: formatPasskeyWhen(
                                                          passkey.lastUsedAt,
                                                          locale
                                                      ),
                                                  })
                                                : m.neverUsed}
                                        </Typography>
                                        {passkey.suspended && (
                                            <Typography color="warning" level="body-xs">
                                                {passkey.suspendedReason === RESET_REVIEW
                                                    ? m.pausedReset
                                                    : m.paused}
                                            </Typography>
                                        )}
                                        {passkey.suspended &&
                                            passkey.suspendedReason === RESET_REVIEW && (
                                                <Button
                                                    aria-describedby={`${titleId}-${passkey.id}`}
                                                    color="neutral"
                                                    loading={confirmingId === passkey.id}
                                                    size="sm"
                                                    sx={{ mt: 0.75 }}
                                                    variant="outlined"
                                                    onClick={() => void confirmPaused(passkey)}
                                                >
                                                    {m.confirmPaused}
                                                </Button>
                                            )}
                                    </Box>
                                    {removingId === passkey.id ? (
                                        <Spinner size="sm" />
                                    ) : (
                                        <MoreMenu
                                            ariaLabel={fmt(m.actionsFor, { name: passkey.label })}
                                            placement="bottom-end"
                                            items={[
                                                {
                                                    id: "rename",
                                                    kind: "rename",
                                                    label: m.rename,
                                                    icon: <EditRoundedIcon />,
                                                    // A paused passkey keeps its name.
                                                    visible: !passkey.suspended,
                                                    onClick: () => openRename(passkey),
                                                },
                                                {
                                                    id: "remove",
                                                    kind: "delete",
                                                    label: m.remove,
                                                    icon: <DeleteOutlineRoundedIcon />,
                                                    danger: true,
                                                    onClick: () => {
                                                        setError(null);
                                                        setRemoving(passkey);
                                                    },
                                                },
                                            ]}
                                        />
                                    )}
                                </Box>
                            ))}
                        </Sheet>
                    )}
                    {error && (
                        <Alert color="danger" role="alert" size="sm">
                            {error}
                        </Alert>
                    )}
                    {/* The phone app cannot make one; it can still take one away (MIP-3500). */}
                    {inWebPart() ? null : supported ? (
                        <Button
                            ref={addRef}
                            loading={adding}
                            size="sm"
                            startDecorator={<AddRoundedIcon />}
                            onClick={() => void add()}
                        >
                            {m.add}
                        </Button>
                    ) : (
                        <Alert color="neutral" size="sm" variant="soft">
                            {inMacApp() ? m.unsupportedMacApp : m.unsupported}
                        </Alert>
                    )}
                </Stack>
            )}

            <ModalFrame
                open={!!renaming}
                size="sm"
                title={m.renameTitle}
                actions={
                    <>
                        <Button color="neutral" variant="plain" onClick={() => setRenaming(null)}>
                            {t.common.actions.cancel}
                        </Button>
                        <Button
                            disabled={!name.trim()}
                            loading={saving}
                            onClick={() => void saveName()}
                        >
                            {t.common.actions.save}
                        </Button>
                    </>
                }
                onClose={() => setRenaming(null)}
            >
                <Stack spacing={1.5}>
                    <FormControl error={!!renameError}>
                        <FormLabel>{m.nameLabel}</FormLabel>
                        <Input
                            autoComplete="off"
                            slotProps={{ input: { maxLength: LABEL_MAX_LENGTH } }}
                            value={name}
                            autoFocus
                            onChange={(e) => setName(e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onKeyDown={(e) => {
                                // Enter that ends an IME conversion (Japanese, Chinese) is
                                // not "save".
                                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                    e.preventDefault();
                                    void saveName();
                                }
                            }}
                        />
                    </FormControl>
                    {renameError && (
                        <Alert color="danger" role="alert" size="sm">
                            {renameError}
                        </Alert>
                    )}
                </Stack>
            </ModalFrame>

            <ConfirmDialog
                cancelLabel={t.common.actions.cancel}
                confirmLabel={m.remove}
                description={canReset ? m.removeBodyPassword : m.removeBody}
                entityName={removing?.label}
                open={!!removing}
                title={m.removeTitle}
                destructive
                onClose={() => setRemoving(null)}
                onConfirm={() => {
                    if (removing) void remove(removing);
                }}
            />
            {confirmItsYou}
            {confirmWithPassword}
        </Box>
    );
};
