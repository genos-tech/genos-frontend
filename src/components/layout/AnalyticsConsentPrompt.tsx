import { useLayoutEffect, useState } from "react";
import { Button, Link, Sheet, Stack, Typography } from "@mui/joy";

import { inAppWebMode } from "../../features/webPart/webPart";
import { useTranslation } from "../../i18n";
import { chooseConsent, useAnalyticsConsent } from "../../services/marketingConsent";
import { g } from "../../theme/tokens";
import { touchTargetSx } from "../ui/touchTargets";

/** The space between the banner and the tab bar on a phone. */
const GAP = 8;
const ROOM_VAR = "--app-consent-h";

/**
 * The one-time analytics question in the app (MIP-1781). Counsel (2026-11-21): consent is
 * needed, so analytics is off until "Accept", for everyone, with no location lookup.
 *
 * Shown on the first app load of someone with no stored choice: a new user, an existing user
 * (their old on-by-default setting is not a choice), or a visitor who did not answer on a
 * marketing page. A choice made on a marketing page, or here, is one stored record
 * (`services/consentStorage`), so it is asked once per browser; Settings > Privacy & analytics
 * changes it any time.
 *
 * Never asked inside the phone app (MIP-3829): its web view forgets the answer, and analytics
 * stays off there.
 *
 * A region in the page, not a dialog: nothing takes focus and the workspace stays usable while
 * it is open. On a phone it is as wide as the screen, so it publishes its height as
 * `--app-consent-h` and the full-height screens end above it (MIP-3542). "Accept" and "Reject" are the same component with the same
 * variant and size, so neither is the louder choice. The wording was confirmed by Ken on
 * 2026-11-22 (MIP-1800). It now also names the six product events (MIP-3333): "Accept" here
 * is what records that this text was seen (`services/consentStorage`).
 */
export const AnalyticsConsentPrompt = () => {
    const { t } = useTranslation();
    const { needed } = useAnalyticsConsent();
    const [box, setBox] = useState<HTMLDivElement | null>(null);

    // The room the banner takes at the bottom: its height and the gap under it. Measured, so it
    // holds for every language and width. Only the phone screens read it; from `md` up the
    // banner is a card in the corner.
    useLayoutEffect(() => {
        if (!box) return undefined;
        const root = document.documentElement;
        const publish = () => root.style.setProperty(ROOM_VAR, `${box.offsetHeight + GAP}px`);
        publish();
        const observer =
            typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(publish);
        observer?.observe(box, { box: "border-box" });
        return () => {
            observer?.disconnect();
            root.style.removeProperty(ROOM_VAR);
        };
    }, [box]);

    if (!needed || inAppWebMode()) return null;
    const copy = t.settings.privacy.consent;
    return (
        <Sheet
            ref={setBox}
            aria-label={copy.region}
            // The floating Genos button rises above this box rather than cover its buttons.
            data-fab-avoid="banner"
            role="region"
            variant="outlined"
            sx={{
                position: "fixed",
                insetInlineEnd: { xs: 8, md: 16 },
                insetInlineStart: { xs: 8, md: "auto" },
                bottom: {
                    xs: `calc(var(--BottomTabBar-height, 60px) + ${GAP}px)`,
                    md: 16,
                },
                // Under the modals (1300) and far under the toasts (13500): it never hides what
                // the person is doing, and a toast is never hidden by it.
                zIndex: 1199,
                maxWidth: { md: 440 },
                p: 2,
                background: g.surface.raised,
                border: `1px solid ${g.border.default}`,
                borderRadius: g.radius.lg,
                boxShadow: g.shadow.md,
                // 44px buttons on a touch screen (MIP-1319).
                ...touchTargetSx("& .MuiButton-root"),
            }}
        >
            <Stack spacing={1.5}>
                <Stack spacing={0.5}>
                    <Typography level="title-sm">{copy.title}</Typography>
                    <Typography level="body-xs">
                        {copy.body}{" "}
                        <Link href="/privacy" rel="noopener noreferrer" target="_blank">
                            {copy.privacy}
                        </Link>
                    </Typography>
                </Stack>
                <Stack direction="row" spacing={1}>
                    <Button
                        color="neutral"
                        size="sm"
                        sx={{ flex: 1 }}
                        variant="outlined"
                        onClick={() => chooseConsent("accepted", "app")}
                    >
                        {copy.accept}
                    </Button>
                    <Button
                        color="neutral"
                        size="sm"
                        sx={{ flex: 1 }}
                        variant="outlined"
                        onClick={() => chooseConsent("rejected", "app")}
                    >
                        {copy.reject}
                    </Button>
                </Stack>
            </Stack>
        </Sheet>
    );
};
