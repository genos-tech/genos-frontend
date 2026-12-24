import { useCallback, useEffect, useId, useRef, useState } from "react";
import SmartphoneRoundedIcon from "@mui/icons-material/SmartphoneRounded";
import { Alert, Box, Button, Sheet, Stack, Typography } from "@mui/joy";

import {
    listSignedInPhones,
    PhoneList,
    SignedInPhone,
    signOutPhone,
    SignOutPhoneResult,
} from "./services/signedInPhones";

import { EmptyState } from "../../components/ui/feedback/EmptyState";
import { toast } from "../../components/ui/feedback/toastStore";
import { InfoTip } from "../../components/ui/InfoTip";
import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { useRecentAuthPrompt } from "../../components/ui/modal/RecentAuthDialog";
import { useAuth } from "../../context/authState";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import { formatPasskeyWhen } from "./passkeyWhen";

type Target = SignedInPhone | "all";

const askFor = (r: SignOutPhoneResult) => r.status === "confirm" && r.ask;

/**
 * Settings > Security: the phones signed in to the Genos app (MIP-3538), with sign-out for one and
 * for all. Draws nothing until the server has answered, and nothing at all when it says the phone
 * app's sign-in is switched off.
 */
export const SignedInPhonesSection = () => {
    const { t, locale } = useTranslation();
    const { accessToken } = useAuth();
    const m = t.security.phones;
    const titleId = useId();
    const titleRef = useRef<HTMLDivElement>(null);

    const [list, setList] = useState<PhoneList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [asking, setAsking] = useState<Target | null>(null);
    const [working, setWorking] = useState<Target | null>(null);
    const { guard, dialog: confirmItsYou } = useRecentAuthPrompt({
        description: m.confirmDescription,
    });

    const { getToken, sessionKey } = useTokenSession(accessToken);
    const refresh = useCallback(async () => {
        setList(await listSignedInPhones(getToken()));
    }, [getToken]);

    useEffect(() => {
        let cancelled = false;
        void listSignedInPhones(getToken()).then((next) => {
            if (!cancelled) setList(next);
        });
        return () => {
            cancelled = true;
        };
    }, [getToken, sessionKey]);

    if (!list || list.status === "off") return null;

    const signedIn = (phone: SignedInPhone) =>
        fmt(m.signedIn, {
            when: new Date(phone.signedInAt).toLocaleString(locale, {
                dateStyle: "medium",
                timeStyle: "short",
            }),
        });

    const signOut = async (target: Target) => {
        // Close the question first: "Confirm it's you" may open next.
        setAsking(null);
        setError(null);
        setWorking(target);
        try {
            const res = await guard(
                (token) => signOutPhone(getToken(), target === "all" ? null : target.id, token),
                askFor
            );
            // Still asking here means the person closed "Confirm it's you".
            if (res.status === "confirm") return;
            if (res.status !== "ok" && res.status !== "gone") {
                // Nothing was signed out, so the list stays as it is, under what went wrong.
                const errors = t.security.errors;
                setError(res.status === "error" ? errors.generic : errors[res.status]);
                return;
            }
            const next = await listSignedInPhones(getToken());
            // "gone" from a server that has it switched off by now signed nobody out.
            if (res.status === "ok" || next.status === "ok") {
                toast.success(target === "all" ? m.allSignedOut : m.signedOut);
            }
            setList(next);
            // The pressed button goes with the row; keep the keyboard in the section.
            titleRef.current?.focus();
        } finally {
            setWorking(null);
        }
    };

    const ask = (target: Target) => {
        setError(null);
        setAsking(target);
    };

    const phones = list.status === "ok" ? list.phones : [];
    const one = asking === "all" ? null : asking;

    return (
        <Box aria-labelledby={titleId} component="section" data-testid="signed-in-phones">
            <Typography
                ref={titleRef}
                id={titleId}
                level="title-sm"
                sx={{ outline: "none" }}
                tabIndex={-1}
            >
                {m.title}
            </Typography>
            <Typography level="body-xs" sx={{ mt: 0.5, mb: 1.5 }}>
                {m.description} <InfoTip title={m.lostHelp}>{m.lost}</InfoTip>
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
                    {m.loadFailed}
                </Alert>
            ) : (
                <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
                    {phones.length === 0 ? (
                        <EmptyState body={m.none} data-empty="signed-in-phones" size="xs" />
                    ) : (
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
                            {phones.map((phone, index) => (
                                <Box
                                    key={phone.id}
                                    component="li"
                                    data-testid="signed-in-phone"
                                    sx={{
                                        alignItems: "center",
                                        borderTop: index ? "1px solid" : "none",
                                        borderColor: "divider",
                                        display: "flex",
                                        gap: 1.25,
                                        px: 1.5,
                                        py: 1.25,
                                    }}
                                >
                                    <Box
                                        sx={{
                                            alignSelf: "flex-start",
                                            color: g.text.secondary,
                                            display: "flex",
                                            mt: 0.25,
                                        }}
                                        aria-hidden
                                    >
                                        <SmartphoneRoundedIcon sx={{ fontSize: 20 }} />
                                    </Box>
                                    <Box
                                        id={`${titleId}-${phone.id}`}
                                        sx={{ flex: 1, minWidth: 0 }}
                                    >
                                        <Typography level="title-sm">{m.iphone}</Typography>
                                        <Typography level="body-xs">
                                            {signedIn(phone)}
                                            {" · "}
                                            {/* Goes to the next line as a whole on a phone. */}
                                            <Box component="span" sx={{ display: "inline-block" }}>
                                                {fmt(m.lastUsed, {
                                                    when: formatPasskeyWhen(
                                                        phone.lastUsedAt,
                                                        locale
                                                    ),
                                                })}
                                            </Box>
                                        </Typography>
                                    </Box>
                                    <Button
                                        aria-describedby={`${titleId}-${phone.id}`}
                                        color="neutral"
                                        disabled={working !== null && working !== phone}
                                        loading={working === phone}
                                        size="sm"
                                        sx={{ flexShrink: 0 }}
                                        variant="outlined"
                                        onClick={() => ask(phone)}
                                    >
                                        {m.signOut}
                                    </Button>
                                </Box>
                            ))}
                        </Sheet>
                    )}
                    {error && (
                        <Alert color="danger" role="alert" size="sm">
                            {error}
                        </Alert>
                    )}
                    {phones.length > 1 && (
                        <Button
                            color="neutral"
                            disabled={working !== null && working !== "all"}
                            loading={working === "all"}
                            size="sm"
                            variant="outlined"
                            onClick={() => ask("all")}
                        >
                            {m.signOutAll}
                        </Button>
                    )}
                </Stack>
            )}

            <ConfirmDialog
                cancelLabel={t.common.actions.cancel}
                confirmLabel={one ? m.signOut : m.signOutAll}
                description={one ? m.signOutBody : m.signOutAllBody}
                entityName={one ? `${m.iphone} · ${signedIn(one)}` : undefined}
                open={asking !== null}
                title={one ? m.signOutTitle : m.signOutAllTitle}
                destructive
                onClose={() => setAsking(null)}
                onConfirm={() => {
                    if (asking) void signOut(asking);
                }}
            />
            {confirmItsYou}
        </Box>
    );
};
