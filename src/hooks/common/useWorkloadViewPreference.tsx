import { useCallback, useEffect, useState } from "react";

import { onPreferenceSynced, pushPreference } from "./syncedPreferences";

// How the Workload view groups the work (MIP-3134): by person, or as a board by due window.
// The person's own choice, kept like the view pin: localStorage, with a copy on the account.

export type WorkloadGrouping = "person" | "window";

export const WORKLOAD_GROUPING_KEY = "genos-task-workload-view";

const readPreference = (): WorkloadGrouping => {
    try {
        return window.localStorage.getItem(WORKLOAD_GROUPING_KEY) === "window"
            ? "window"
            : "person";
    } catch {
        // Private mode / quota: the default.
        return "person";
    }
};

export const useWorkloadViewPreference = (): [
    WorkloadGrouping,
    (next: WorkloadGrouping) => void,
] => {
    const [grouping, setState] = useState<WorkloadGrouping>(readPreference);

    useEffect(
        () => onPreferenceSynced(WORKLOAD_GROUPING_KEY, () => setState(readPreference())),
        []
    );

    const setGrouping = useCallback((next: WorkloadGrouping) => {
        setState(next);
        try {
            window.localStorage.setItem(WORKLOAD_GROUPING_KEY, next);
            pushPreference(WORKLOAD_GROUPING_KEY);
        } catch {
            // Private mode / quota: the in-memory value still drives this session.
        }
    }, []);

    return [grouping, setGrouping];
};
