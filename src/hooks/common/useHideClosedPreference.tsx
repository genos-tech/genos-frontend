import { useCallback, useState } from "react";

// Whether the task graph and its views leave closed work out (MIP-3150): one choice for all of
// them, remembered in this browser. Hidden until the person asks to see it.

export const HIDE_CLOSED_KEY = "genos-task-diagram-hide-closed";

const readPreference = (): boolean => {
    try {
        return window.localStorage.getItem(HIDE_CLOSED_KEY) !== "false";
    } catch {
        // Private mode / quota: the default.
        return true;
    }
};

export const useHideClosedPreference = (): [boolean, (next: boolean) => void] => {
    const [hideClosed, setState] = useState(readPreference);

    const setHideClosed = useCallback((next: boolean) => {
        setState(next);
        try {
            window.localStorage.setItem(HIDE_CLOSED_KEY, String(next));
        } catch {
            // Private mode / quota: the in-memory value still drives this session.
        }
    }, []);

    return [hideClosed, setHideClosed];
};
