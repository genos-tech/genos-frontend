import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
    QuickAddRequiredFieldsPreference,
    QuickAddRequiredFieldsPreferenceContext,
    readPreference,
    STORAGE_KEY,
} from "./quickAddRequiredFieldsPreferenceState";
import { onPreferenceSynced, pushPreference } from "./syncedPreferences";

export const QuickAddRequiredFieldsPreferenceProvider = ({
    children,
}: {
    children: ReactNode;
}) => {
    const [prefs, setPrefs] = useState<QuickAddRequiredFieldsPreference>(readPreference);

    // Only the user's own change goes to the account (MIP-2763).
    const changed = useRef(false);
    useEffect(() => onPreferenceSynced(STORAGE_KEY, () => setPrefs(readPreference())), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
            if (changed.current) pushPreference(STORAGE_KEY);
            changed.current = false;
        } catch {
            // Quota / private mode — ignore. Default is the safer fallback.
        }
    }, [prefs]);

    const setEnforce = useCallback((v: boolean) => {
        changed.current = true;
        setPrefs((p) => ({ ...p, enforce: v }));
    }, []);

    const value = useMemo(() => ({ ...prefs, setEnforce }), [prefs, setEnforce]);

    return (
        <QuickAddRequiredFieldsPreferenceContext.Provider value={value}>
            {children}
        </QuickAddRequiredFieldsPreferenceContext.Provider>
    );
};
