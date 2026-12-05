import { useMemo, useSyncExternalStore } from "react";

/**
 * MIP-2860: which milestones the task table / sprint board is filtered to, for the
 * sidebar's milestone rows to highlight.
 *
 * There are two filters. The sidebar's own scope is `useTM.tableMilestoneFilterId`. The
 * header's multi-select is state inside `TaskFilterMenu`, which publishes it here. The
 * value outlives the menu on purpose: leaving for the dashboard does not drop the
 * filter, which is restored from storage when the table or board comes back.
 */
type HeaderSelection = { projectId: number; milestoneIds: readonly number[] };

let header: HeaderSelection | null = null;
const listeners = new Set<() => void>();

export const publishHeaderMilestoneFilter = (
    projectId: number,
    milestoneIds: readonly number[]
) => {
    if (header?.projectId === projectId && header.milestoneIds.join() === milestoneIds.join()) {
        return;
    }
    header = { projectId, milestoneIds };
    listeners.forEach((l) => l());
};

export const resetHeaderMilestoneFilter = () => {
    header = null;
    listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};
const getHeader = () => header;

/**
 * The milestones in the active filter of the project on screen. A sidebar scope wins:
 * picking one clears the multi-select (MIP-1751), even if the menu is not mounted yet.
 */
export const useFilteredMilestoneIds = (
    currentProjectId: number | null | undefined,
    sidebarScopeId: number | null | undefined
): ReadonlySet<number> => {
    const selection = useSyncExternalStore(subscribe, getHeader, () => null);
    return useMemo(() => {
        if (sidebarScopeId != null) return new Set([sidebarScopeId]);
        if (selection == null || selection.projectId !== currentProjectId) {
            return new Set<number>();
        }
        return new Set(selection.milestoneIds);
    }, [selection, currentProjectId, sidebarScopeId]);
};
