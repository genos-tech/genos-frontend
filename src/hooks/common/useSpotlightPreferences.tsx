import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../context/authState";
import { authApi } from "../../services/api";
import {
    DEFAULT_WEB_SEARCH,
    readAiAnswers,
    SpotlightPreferencesContext,
    STORAGE_KEY,
    WEB_SEARCH_PREF_URL,
} from "./spotlightPreferencesState";
import { onPreferenceSynced, pushPreference } from "./syncedPreferences";
import { useTokenSession } from "./useTokenSession";

export const SpotlightPreferencesProvider = ({ children }: { children: ReactNode }) => {
    const { accessToken } = useAuth();

    // aiAnswers — localStorage-backed.
    const [aiAnswers, setAiAnswersState] = useState<boolean>(readAiAnswers);
    // Only the user's own change goes to the account (MIP-2763).
    const changed = useRef(false);
    useEffect(() => onPreferenceSynced(STORAGE_KEY, () => setAiAnswersState(readAiAnswers())), []);
    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ aiAnswers }));
            if (changed.current) pushPreference(STORAGE_KEY);
            changed.current = false;
        } catch {
            // Quota or private-mode failure — ignore. Next session falls
            // back to the default, which is the safer behaviour anyway.
        }
    }, [aiAnswers]);
    const setAiAnswers = useCallback((v: boolean) => {
        changed.current = true;
        setAiAnswersState(v);
    }, []);

    // webSearch — server-backed (per-account). Load once per session; fall
    // back to OFF on any failure so the UI renders something sensible
    // rather than hanging. Mirrors `useAutoCloseOnPrMergePreference`.
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [webSearch, setWebSearchState] = useState<boolean>(DEFAULT_WEB_SEARCH);
    useEffect(() => {
        let cancelled = false;
        const api = sessionKey ? authApi(getToken()) : null;
        if (!api) {
            setWebSearchState(DEFAULT_WEB_SEARCH);
            return;
        }
        (async () => {
            try {
                const res = await api.get<{ spotlight_web_search_enabled: boolean }>(
                    WEB_SEARCH_PREF_URL
                );
                if (!cancelled) setWebSearchState(!!res.data.spotlight_web_search_enabled);
            } catch {
                // Endpoint missing / network error — default OFF.
                if (!cancelled) setWebSearchState(DEFAULT_WEB_SEARCH);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [sessionKey, getToken]);

    const setWebSearch = useCallback(
        async (v: boolean) => {
            const api = authApi(getToken());
            // Optimistic flip so the Switch responds instantly; roll back
            // if the PATCH fails.
            const previous = webSearch;
            setWebSearchState(v);
            if (!api) return;
            try {
                await api.patch(WEB_SEARCH_PREF_URL, { spotlight_web_search_enabled: v });
            } catch {
                setWebSearchState(previous);
            }
        },
        [getToken, webSearch]
    );

    return (
        <SpotlightPreferencesContext.Provider
            value={{ aiAnswers, webSearch, setAiAnswers, setWebSearch }}
        >
            {children}
        </SpotlightPreferencesContext.Provider>
    );
};
