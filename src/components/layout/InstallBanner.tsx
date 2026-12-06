import { ReactNode, useState } from "react";
import AddBoxOutlined from "@mui/icons-material/AddBoxOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import InstallMobileRounded from "@mui/icons-material/InstallMobileRounded";
import IosShareRounded from "@mui/icons-material/IosShareRounded";
import { Box, Button, IconButton, Sheet, Stack, Typography } from "@mui/joy";
import { useTheme } from "@mui/joy/styles";

import { isDismissed, markDismissed } from "../../hooks/common/useInstallBannerEligible";
import {
    isIOSDevice,
    isStandaloneDisplay,
    useInstallPrompt,
} from "../../hooks/common/useInstallPrompt";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import { ModalFrame } from "../ui/modal/ModalFrame";

// One numbered row of the iOS how-to dialog.
const HowToStep = ({ step, icon, text }: { step: number; icon: ReactNode; text: string }) => (
    <Stack alignItems="center" direction="row" spacing={1.5}>
        <Box
            sx={{
                width: 40,
                height: 40,
                borderRadius: "12px",
                display: "grid",
                placeItems: "center",
                bgcolor: g.accent.subtle,
                color: g.accent.text,
                flexShrink: 0,
            }}
        >
            {icon}
        </Box>
        <Typography level="body-sm" sx={{ flex: 1 }}>
            <Typography component="span" fontWeight="lg">
                {step}.{" "}
            </Typography>
            {text}
        </Typography>
    </Stack>
);

/**
 * Bottom banner (above the mobile tab bar) offering to install the app.
 *
 * Only renders when:
 *   - the viewport is mobile (desktop keeps the browser's omnibox affordance)
 *   - not already running as an installed app
 *   - not dismissed in the last 30 days
 *   - there is a way forward: a captured `beforeinstallprompt` (Chromium
 *     shows an Install button) or iOS (no prompt API — shows Share →
 *     Add to Home Screen instructions, which is also what enables push there)
 */
export const InstallBanner = () => {
    const isMobile = useIsMobile();
    const { canPrompt, promptInstall } = useInstallPrompt();
    const [dismissed, setDismissed] = useState<boolean>(isDismissed());
    const [installing, setInstalling] = useState(false);
    const [howOpen, setHowOpen] = useState(false);
    const { t } = useTranslation();
    const theme = useTheme();

    const onIOS = isIOSDevice();

    if (!isMobile) return null;
    if (dismissed) return null;
    if (isStandaloneDisplay()) return null;
    if (!canPrompt && !onIOS) return null;

    const handleDismiss = () => {
        markDismissed();
        setDismissed(true);
    };

    const handleInstall = async () => {
        setInstalling(true);
        const accepted = await promptInstall();
        setInstalling(false);
        // Accepted installs also hide via the standalone check on next
        // launch; declining the native dialog counts as a dismissal.
        markDismissed();
        setDismissed(true);
        void accepted;
    };

    const showIOSHowTo = onIOS && !canPrompt;

    return (
        <>
            {/* One slim line: icon, title, action, close (Ken, 2026-12-06). The longer
                explanation moved out: the iOS "How?" dialog carries it. */}
            <Sheet
                // The floating Genos button rises above this banner (and a composer
                // above it) rather than cover its close button.
                data-fab-avoid="banner"
                variant="outlined"
                sx={{
                    position: "fixed",
                    left: 8,
                    right: 8,
                    bottom: "calc(var(--BottomTabBar-height, 60px) + 8px)",
                    zIndex: 1199,
                    pl: 1.5,
                    pr: 0.5,
                    py: 0,
                    // The banner floats over page content, so it is an opaque
                    // raised surface (a translucent tint would let the page
                    // show through).
                    background: g.surface.raised,
                    border: `1px solid ${g.border.default}`,
                    borderRadius: g.radius.lg,
                    boxShadow: g.shadow.md,
                }}
            >
                <Stack alignItems="center" direction="row" spacing={1}>
                    <InstallMobileRounded sx={{ color: g.accent.text, flexShrink: 0 }} />
                    <Typography
                        level="title-sm"
                        sx={{ minWidth: 0, flex: 1, wordBreak: "keep-all" }}
                        noWrap
                    >
                        {t.services.pwaInstall.title}
                    </Typography>
                    {canPrompt && (
                        <Button
                            loading={installing}
                            size="sm"
                            sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                            onClick={handleInstall}
                        >
                            {t.services.pwaInstall.install}
                        </Button>
                    )}
                    {/* iOS has no install API, so the banner's action is
                        opening the two-step instructions instead — a banner
                        titled "Install" with nothing to tap reads as broken. */}
                    {showIOSHowTo && (
                        <Button
                            size="sm"
                            sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                            onClick={() => setHowOpen(true)}
                        >
                            {t.services.pwaInstall.how}
                        </Button>
                    )}
                    {/* 44 px hit area, same look as before. */}
                    <IconButton
                        aria-label={t.common.actions.close}
                        color="neutral"
                        size="sm"
                        sx={{ minWidth: 44, minHeight: 44, flexShrink: 0 }}
                        variant="plain"
                        onClick={handleDismiss}
                    >
                        <CloseRounded />
                    </IconButton>
                </Stack>
            </Sheet>

            <ModalFrame
                open={howOpen}
                size="md"
                title={t.services.pwaInstall.howTitle}
                zIndex={theme.zIndex.modal}
                actions={
                    <Button onClick={() => setHowOpen(false)}>{t.common.actions.done}</Button>
                }
                onClose={() => setHowOpen(false)}
            >
                <Stack spacing={2}>
                    <HowToStep
                        icon={<IosShareRounded />}
                        step={1}
                        text={t.services.pwaInstall.howStep1}
                    />
                    <HowToStep
                        icon={<AddBoxOutlined />}
                        step={2}
                        text={t.services.pwaInstall.howStep2}
                    />
                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                        {t.services.pwaInstall.howNote}
                    </Typography>
                </Stack>
            </ModalFrame>
        </>
    );
};
