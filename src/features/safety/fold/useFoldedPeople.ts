import { useCallback, useMemo, useState } from "react";

import type { ReactionProps } from "../../../types/common";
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

/** Without the reactions of the people the reader blocked. The same array when there are none. */
export const useShownReactions = (reactions: ReactionProps[]): ReactionProps[] => {
    const isFolded = useFoldedPeople();
    return useMemo(
        () =>
            reactions?.some((r) => isFolded(r.sender?.userId))
                ? reactions.filter((r) => !isFolded(r.sender?.userId))
                : reactions,
        [reactions, isFolded]
    );
};

/** Which folded rows the reader opened, for as long as the list is on screen. A new block closes
 *  them: a row opened before it (the message a link or a click led to) would stay in sight. */
export const useOpenedFolds = () => {
    const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
    const { added } = useBlockList();
    const [seen, setSeen] = useState(added);
    if (seen !== added) {
        setSeen(added);
        setOpened(new Set());
    }
    const toggle = useCallback((keys: readonly string[], open: boolean) => {
        setOpened((prev) => {
            const next = new Set(prev);
            keys.forEach((key) => (open ? next.add(key) : next.delete(key)));
            return next;
        });
    }, []);
    return { opened, toggle };
};
