import { memo, useEffect, useSyncExternalStore } from "react";
import { keyframes } from "@emotion/react";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { isPending, subscribePending } from "../../../services/pending/pendingStore";
import { g } from "../../../theme/tokens";
import { LOADING_INDICATOR_DELAY_MS } from "../misc/LoadingIndicator";

const slide = keyframes`
    0% { transform: translateX(-100%); }
    100% { transform: translateX(350%); }
`;

// Reduced motion: nothing travels, the whole line breathes, so a wait still does not look stuck.
const breathe = keyframes`
    0%, 100% { opacity: 0.35; }
    50% { opacity: 1; }
`;

const FADE_MS = 200;

/**
 * The 2 px line at the top of the window while `trackPending` holds a wait (MIP-2775). Mounted
 * once per app shell, takes no props and is the store's only subscriber.
 *
 * It is always in the DOM and driven by CSS transitions: it starts showing only after
 * `LOADING_INDICATOR_DELAY_MS` of waiting (so a fast action never paints it, and no timer has to
 * run while the main thread is busy) and fades out as soon as the wait ends. While idle it is
 * `visibility: hidden`, which also keeps it away from assistive tech.
 */
export const TopProgressBar = memo(function TopProgressBar() {
    const { t } = useTranslation();
    const pending = useSyncExternalStore(subscribePending, isPending, isPending);

    useEffect(() => {
        if (!pending) return;
        document.body.setAttribute("aria-busy", "true");
        return () => document.body.removeAttribute("aria-busy");
    }, [pending]);

    const delay = pending ? `${LOADING_INDICATOR_DELAY_MS}ms` : "0ms";

    return (
        <Box
            aria-label={t.common.feedback.loading}
            data-pending={pending}
            data-testid="top-progress-bar"
            role="progressbar"
            sx={(theme) => ({
                position: "fixed",
                // Below the status bar on devices that draw one over the page (MIP-1665).
                top: "var(--app-top-inset, 0px)",
                insetInline: 0,
                height: 2,
                overflow: "hidden",
                pointerEvents: "none",
                // Above dialogs and menus: the wait may have been started from inside one.
                zIndex: theme.vars.zIndex.tooltip,
                opacity: pending ? 1 : 0,
                visibility: pending ? "visible" : "hidden",
                transitionProperty: "opacity, visibility",
                transitionDuration: `${FADE_MS}ms`,
                transitionDelay: delay,
            })}
        >
            <Box
                sx={{
                    height: "100%",
                    width: "40%",
                    bgcolor: g.accent.solid,
                    // Only while pending: an idle page runs no animation.
                    animation: pending ? `${slide} 1.2s ease-in-out infinite` : "none",
                    "@media (prefers-reduced-motion: reduce)": {
                        width: "100%",
                        animation: pending ? `${breathe} 2s ease-in-out infinite` : "none",
                    },
                }}
            />
        </Box>
    );
});
