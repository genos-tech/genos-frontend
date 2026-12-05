import { useEffect } from "react";

import { reconcilePreferences, setPreferenceSink } from "./syncedPreferences";
import { useUiSettings } from "./uiSettingsState";

/** Connects `syncedPreferences` to the account's settings store. Renders nothing. */
export const SyncedPreferencesBridge = () => {
    const { revision, get, set } = useUiSettings();

    useEffect(() => {
        setPreferenceSink(set);
        return () => setPreferenceSink(null);
    }, [set]);

    useEffect(() => {
        // 0 = the server has not answered: an empty cache says nothing about
        // what the account holds.
        if (!revision) return;
        reconcilePreferences((key) => get<unknown>(key, null));
        // Once per answer from the server; the user's own changes go through the sink.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revision]);

    return null;
};
