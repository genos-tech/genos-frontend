import { useReportUiLanguage } from "./useReportUiLanguage";

/**
 * Runs `useReportUiLanguage`. Renders nothing.
 *
 * A component, not a call in `AppBody`: `AppBody` renders `I18nProvider`, so a hook in its body
 * reads the no-provider stub ("en", and a `setLocale` that does nothing and is new on every
 * render). That asked for the preference on every render and saved "en" to the account (MIP-2836).
 */
export const UiLanguageBridge = () => {
    useReportUiLanguage();
    return null;
};
