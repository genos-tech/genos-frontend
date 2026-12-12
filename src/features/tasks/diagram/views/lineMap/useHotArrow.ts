// Which arrow of the Line map is under the pointer (MIP-3148): its × shows.
import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough to move the mouse from an arrow onto its ×. */
const LEAVE_MS = 200;

/** The arrow under the pointer, whose × shows. */
export const useHotArrow = () => {
    const [hot, setHot] = useState<string | null>(null);
    const timer = useRef<number | undefined>(undefined);
    const enter = useCallback((key: string) => {
        window.clearTimeout(timer.current);
        setHot(key);
    }, []);
    const keep = useCallback(() => window.clearTimeout(timer.current), []);
    const leave = useCallback(() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHot(null), LEAVE_MS);
    }, []);
    const clear = useCallback(() => {
        window.clearTimeout(timer.current);
        setHot(null);
    }, []);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    return { hot, enter, keep, leave, clear };
};
