import { useTranslation } from "../../../i18n";
import { ColorThemeProvider } from "../../../theme/ColorThemeProvider";
import { ErrorState } from "./ErrorState";

const LoadFailed = ({ size }: { size: "md" | "sm" }) => {
    const { t } = useTranslation();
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
        <LoadFailed size="md" />
    </ColorThemeProvider>
);
