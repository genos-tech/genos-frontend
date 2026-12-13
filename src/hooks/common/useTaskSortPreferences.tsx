import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { SortTier } from "../../features/tasks/utils/sortTask";
import { onPreferenceSynced, pushPreference } from "./syncedPreferences";
import {
    DEFAULT_SPRINT_BOARD_TIERS,
    DEFAULT_TABLE_TIERS,
    readTiers,
    sanitizeTiers,
    SPRINT_BOARD_STORAGE_KEY,
    TABLE_STORAGE_KEY,
    TableSortOverride,
    TaskSortPreferencesContext,
} from "./taskSortPreferencesState";

export const TaskSortPreferencesProvider = ({ children }: { children: ReactNode }) => {
    const [sprintBoardSortTiers, setSprintBoardSortTiersState] = useState<SortTier[]>(() =>
        readTiers(SPRINT_BOARD_STORAGE_KEY, DEFAULT_SPRINT_BOARD_TIERS)
    );
    const [tableSortTiers, setTableSortTiersState] = useState<SortTier[]>(() =>
        readTiers(TABLE_STORAGE_KEY, DEFAULT_TABLE_TIERS)
    );

    const [tableSortOverride, setTableSortOverrideState] = useState<TableSortOverride | null>(
        null
    );

    useEffect(() => {
        const offBoard = onPreferenceSynced(SPRINT_BOARD_STORAGE_KEY, () =>
            setSprintBoardSortTiersState(
                readTiers(SPRINT_BOARD_STORAGE_KEY, DEFAULT_SPRINT_BOARD_TIERS)
            )
        );
        const offTable = onPreferenceSynced(TABLE_STORAGE_KEY, () =>
            setTableSortTiersState(readTiers(TABLE_STORAGE_KEY, DEFAULT_TABLE_TIERS))
        );
        return () => {
            offBoard();
            offTable();
        };
    }, []);

    const setTableSortOverride = useCallback(
        (tiers: SortTier[] | null, projectId: number | null) => {
            setTableSortOverrideState(
                tiers == null ? null : { tiers: sanitizeTiers(tiers), projectId }
            );
        },
        []
    );

    const setSprintBoardSortTiers = useCallback((tiers: SortTier[]) => {
        const sanitized = sanitizeTiers(tiers);
        setSprintBoardSortTiersState(sanitized);
        if (typeof window !== "undefined") {
            try {
                window.localStorage.setItem(SPRINT_BOARD_STORAGE_KEY, JSON.stringify(sanitized));
                pushPreference(SPRINT_BOARD_STORAGE_KEY);
            } catch {
                // ignore
            }
        }
    }, []);

    const setTableSortTiers = useCallback((tiers: SortTier[]) => {
        const sanitized = sanitizeTiers(tiers);
        setTableSortTiersState(sanitized);
        // Saving from the modal is an explicit choice: it replaces any
        // temporary header-click sort.
        setTableSortOverrideState(null);
        if (typeof window !== "undefined") {
            try {
                window.localStorage.setItem(TABLE_STORAGE_KEY, JSON.stringify(sanitized));
                pushPreference(TABLE_STORAGE_KEY);
            } catch {
                // ignore
            }
        }
    }, []);

    const value = useMemo(
        () => ({
            sprintBoardSortTiers,
            setSprintBoardSortTiers,
            tableSortTiers,
            setTableSortTiers,
            tableSortOverride,
            setTableSortOverride,
        }),
        [
            sprintBoardSortTiers,
            setSprintBoardSortTiers,
            tableSortTiers,
            setTableSortTiers,
            tableSortOverride,
            setTableSortOverride,
        ]
    );

    return (
        <TaskSortPreferencesContext.Provider value={value}>
            {children}
        </TaskSortPreferencesContext.Provider>
    );
};
