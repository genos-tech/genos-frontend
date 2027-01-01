import { useEffect } from "react";

import { tellApp } from "../../../features/webPart/webPart";
import { ThemePreferenceProvider } from "../../../hooks/common/useThemePreference";
import { useTranslation } from "../../../i18n";
import { ColorThemeProvider } from "../../../theme/ColorThemeProvider";
import { ErrorState } from "./ErrorState";

const LoadFailed = ({ size }: { size: "md" | "sm" }) => {
    const { t } = useTranslation();
    // The phone app covers the page until it has something to show, and this is it (MIP-3500).
    useEffect(() => tellApp({ type: "ready", failed: true }), []);
    return (
        <ErrorState
            data-error="screen-load"
            retryLabel={t.common.initialLoad.reload}
            size={size}
            title={t.common.feedback.screenLoadFailed}
            fill
            onRetry={() => window.location.reload()}
        />
    );
};

/**
 * Stands where a lazy screen would be when its code did not arrive. A reload is the way back
 * (the browser keeps the failed import), and only the person starts it: it would drop unsent
 * text.
 */
export const ScreenLoadFailed = () => <LoadFailed size="md" />;

/** For a panel or a popup. */
export const PanelLoadFailed = () => <LoadFailed size="sm" />;

/** The public pages mount their own providers, so their failure screen brings its theme. */
export const PublicPageLoadFailed = () => (
    <ColorThemeProvider>
        <ThemePreferenceProvider>
            <LoadFailed size="md" />
        </ThemePreferenceProvider>
    </ColorThemeProvider>
);
