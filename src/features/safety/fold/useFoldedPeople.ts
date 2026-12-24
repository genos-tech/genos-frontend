import { useCallback, useState } from "react";

import { useBlockList } from "../blockStore";
import { useSafetyOn } from "../safetySwitch";

export type IsFolded = (userId: string | null | undefined, fromBlocked?: boolean) => boolean;

/**
 * Whether what this person says is folded for the reader. Their own list decides, so a message
 * that arrives live is folded too; the server's mark (`fromBlocked`) stands in until the list is
 * here. Always false while the switch is off. It asks for nothing: `ReportHost` reads the list.
 */
export const useFoldedPeople = (): IsFolded => {
    const on = useSafetyOn();
    const { status, people } = useBlockList();
    const known = status === "ready";
    return useCallback(
        (userId, fromBlocked) =>
            on && !!userId && (people.has(userId) || (!known && fromBlocked === true)),
        [on, known, people]
    );
};

/** Which folded rows the reader opened, for as long as the list is on screen. */
export const useOpenedFolds = () => {
    const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
    const toggle = useCallback((keys: readonly string[], open: boolean) => {
        setOpened((prev) => {
            const next = new Set(prev);
            keys.forEach((key) => (open ? next.add(key) : next.delete(key)));
            return next;
        });
    }, []);
    return { opened, toggle };
};
