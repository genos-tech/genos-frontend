import { useCallback, useEffect, useState } from "react";

import {
    parseTaskGraphView,
    type TaskGraphViewId,
} from "../../features/tasks/diagram/views/taskGraphViews";
import { onPreferenceSynced, pushPreference } from "./syncedPreferences";

// The view the task graph opens first (MIP-3113): the person's own choice, "Open this first".
// Read from localStorage; the account holds a copy (`syncedPreferences`, MIP-2763), so a second
// device and a new sign-in open the same view. Same pattern as `useCalendarViewPreference`.

export const TASK_DIAGRAM_VIEW_KEY = "genos-task-diagram-view";

const readPreference = (): TaskGraphViewId => {
    if (typeof window === "undefined") return "graph";
    try {
        return parseTaskGraphView(window.localStorage.getItem(TASK_DIAGRAM_VIEW_KEY));
    } catch {
        // Private mode / quota — fall through to the default.
        return "graph";
    }
};

export const useTaskDiagramViewPreference = (): [
    TaskGraphViewId,
    (v: TaskGraphViewId) => void,
] => {
    const [view, setViewState] = useState<TaskGraphViewId>(readPreference);

    useEffect(
        () => onPreferenceSynced(TASK_DIAGRAM_VIEW_KEY, () => setViewState(readPreference())),
        []
    );

    const setView = useCallback((next: TaskGraphViewId) => {
        setViewState(next);
        try {
            window.localStorage.setItem(TASK_DIAGRAM_VIEW_KEY, next);
            pushPreference(TASK_DIAGRAM_VIEW_KEY);
        } catch {
            // Private mode / quota — the in-memory value still drives this session.
        }
    }, []);

    return [view, setView];
};
