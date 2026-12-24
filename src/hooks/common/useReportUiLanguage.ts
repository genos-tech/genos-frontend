import { useEffect } from "react";

import { useAuth } from "../../context/authState";
import { inWebPart } from "../../features/webPart/webPart";
import { useTranslation } from "../../i18n";
import { isLocale, LOCALE_STORAGE_KEY } from "../../i18n/localeSource";
import { authApi } from "../../services/api";
import { useTokenSession } from "./useTokenSession";

const PREF_URL = "/user/preferences/language/";
/** The language this device took from the account, as opposed to one picked on it. */
export const ADOPTED_LOCALE_KEY = "genos-locale-adopted";

/**
 * Should the client write the active locale to the server?
 *
 * Pure for testability, mirroring `shouldReportTimezone`: never write when
 * they already agree, or every boot becomes a needless UPDATE.
 */
export const shouldReportLanguage = ({
    active,
    stored,
}: {
    /** The i18n provider's active locale ("en", "ja", ...). */
    active: string;
    /** What the server currently has; `""` when it has never been told. */
    stored: string;
}): boolean => active !== "" && active !== stored;

/**
 * Keep `CustomUser.language` in step with the active UI locale.
 *
 * The email notification channel renders in the user's language, and the
 * server has no other source for it — the exact counterpart of
 * `useReportBrowserTimezone`, with one deliberate difference: it re-runs
 * when the locale CHANGES (not just once per session), so switching the
 * app to 日本語 also switches the emails.
 *
 * Silent — a failure just means English emails, which is the fallback
 * behaviour anyway.
 */
export const useReportUiLanguage = (): void => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const { locale, setLocale } = useTranslation();

    useEffect(() => {
        const api = sessionKey ? authApi(getToken()) : null;
        // The phone app's language is the phone's, and says nothing about the account's (MIP-3500).
        if (!api || !locale || inWebPart()) return;

        const chosen = window.localStorage.getItem(LOCALE_STORAGE_KEY);
        const follows = !chosen || chosen === window.localStorage.getItem(ADOPTED_LOCALE_KEY);
        if (!follows) window.localStorage.removeItem(ADOPTED_LOCALE_KEY);

        let cancelled = false;
        (async () => {
            try {
                const res = await api.get<{ language: string }>(PREF_URL);
                if (cancelled) return;
                const stored = res.data.language ?? "";
                // A device that never chose opens in the account's language
                // (MIP-2763) instead of writing its browser's over it.
                // Except an "en" met by a device that has neither chosen nor adopted
                // anything: until MIP-2836 the workspace saved "en" for everyone, so that
                // value is not a choice, and adopting it would turn a Japanese UI English.
                // The device's language is reported over it instead.
                const unreliable = !chosen && stored === "en";
                if (follows && !unreliable && stored !== locale && isLocale(stored)) {
                    window.localStorage.setItem(ADOPTED_LOCALE_KEY, stored);
                    setLocale(stored);
                    return;
                }
                if (!shouldReportLanguage({ active: locale, stored })) return;
                await authApi(getToken())?.patch(PREF_URL, { language: locale });
            } catch {
                /* see the docstring — a failure just leaves English in use */
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [sessionKey, getToken, locale, setLocale]);
};
