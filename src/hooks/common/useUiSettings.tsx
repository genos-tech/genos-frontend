import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "../../context/authState";
import { authApi } from "../../services/api";
import {
    readCache,
    readPending,
    UI_SETTINGS_URL,
    UiSettingsContext,
    UiSettingsContextValue,
    UiSettingsMap,
    writeCache,
    writePending,
} from "./uiSettingsState";
import { useTokenSession } from "./useTokenSession";

const REFETCH_AFTER_MS = 30_000;

export const UiSettingsProvider = ({ children }: { children: ReactNode }) => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);

    // Seed from the localStorage cache so a synced pref is available on
    // first paint even before the server GET returns.
    const [settings, setSettings] = useState<UiSettingsMap>(readCache);
    const [loaded, setLoaded] = useState(false);

    // Always read the freshest map inside `set` without making it a
    // dependency (which would re-create the callback on every change and
    // churn every consumer's effect).
    const settingsRef = useRef(settings);
    settingsRef.current = settings;

    const [revision, setRevision] = useState(0);
    // PATCHes go one at a time: the server merges read-modify-write, and an
    // older value must not land after a newer one.
    const writes = useRef<Promise<void> | null>(null);
    // Keys set while a GET is out; its answer may predate them.
    const setDuringFetch = useRef<UiSettingsMap>({});

    const send = useCallback(
        (key: string, value: unknown) => {
            const api = authApi(getToken());
            if (!api) return;
            writePending({ ...readPending(), [key]: value });
            const settle = () => {
                const pending = readPending();
                if (JSON.stringify(pending[key]) !== JSON.stringify(value)) return;
                delete pending[key];
                writePending(pending);
            };
            const run = () =>
                api.patch(UI_SETTINGS_URL, { [key]: value }).then(settle, (error) => {
                    // A refused value (4xx) is final. An expired token (401/403), offline
                    // and 5xx are retried on the next load.
                    const status = error?.response?.status;
                    if (status >= 400 && status < 500 && status !== 401 && status !== 403) {
                        settle();
                    }
                });
            const next: Promise<void> = (writes.current ? writes.current.then(run) : run()).then(
                () => {
                    if (writes.current === next) writes.current = null;
                }
            );
            writes.current = next;
        },
        [getToken]
    );

    // Load the account's blob once per session, and again when the window gets
    // focus (another device may have changed it). Server value wins over the
    // cache; on failure we keep the cache and still flip `loaded` so
    // consumers stop waiting and use their local values.
    useEffect(() => {
        let cancelled = false;
        let fetchedAt = 0;
        setLoaded(false);
        const api = sessionKey ? authApi(getToken()) : null;
        if (!api) {
            // Signed out: no account blob to load. Consumers fall back to
            // their localStorage values; leave `loaded` false so they don't
            // treat "server has no value" as authoritative.
            return;
        }
        const load = async () => {
            fetchedAt = Date.now();
            setDuringFetch.current = {};
            try {
                const res = await authApi(getToken())?.get<{ ui_settings: UiSettingsMap }>(
                    UI_SETTINGS_URL
                );
                if (!res) return;
                if (cancelled) return;
                const server =
                    res.data?.ui_settings && typeof res.data.ui_settings === "object"
                        ? res.data.ui_settings
                        : {};
                const unsent = readPending();
                const blob = { ...server, ...unsent, ...setDuringFetch.current };
                for (const key of Object.keys(blob)) if (blob[key] === null) delete blob[key];
                settingsRef.current = blob;
                setSettings(blob);
                writeCache(blob);
                setRevision((n) => n + 1);
                for (const [key, value] of Object.entries(unsent)) send(key, value);
            } catch {
                // Endpoint missing / network error — keep the cached blob.
            } finally {
                if (!cancelled) setLoaded(true);
            }
        };
        void load();
        const onFocus = () => {
            if (Date.now() - fetchedAt > REFETCH_AFTER_MS) void load();
        };
        window.addEventListener("focus", onFocus);
        return () => {
            cancelled = true;
            window.removeEventListener("focus", onFocus);
        };
    }, [sessionKey, getToken, send]);

    const get = useCallback(
        <T,>(key: string, fallback: T): T => {
            const value = settings[key];
            return value === undefined || value === null ? fallback : (value as T);
        },
        [settings]
    );

    const set = useCallback(
        (key: string, value: unknown) => {
            const next = { ...settingsRef.current };
            if (value === null || value === undefined) {
                delete next[key];
            } else {
                next[key] = value;
            }
            // Now, not on the next render: several keys can be set in one tick.
            settingsRef.current = next;
            setDuringFetch.current[key] = value ?? null;
            setSettings(next);
            writeCache(next);
            // The optimistic state already applied.
            send(key, value ?? null);
        },
        [send]
    );

    const value = useMemo<UiSettingsContextValue>(
        () => ({ loaded, revision, get, set }),
        [loaded, revision, get, set]
    );

    return <UiSettingsContext.Provider value={value}>{children}</UiSettingsContext.Provider>;
};
