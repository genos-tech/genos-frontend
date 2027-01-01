import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../../context/authState";
import { UserProps } from "../../../types/admin";
import { DecisionPage, DecisionView, loadDecisions } from "./decisionsApi";
import { noteDecisionsTotal } from "./decisionsStore";

export type DecisionFilters = {
    /** `null`: the server's first view. */
    view: DecisionView | null;
    projectId: number | null;
    query: string;
};

const PAGE = 50;
const MAX_PAGE = 100;

export type LoadedDecisions = DecisionPage & { filterKey: string };

const keyOf = ({ view, projectId, query }: DecisionFilters) =>
    JSON.stringify([view, projectId, query.trim()]);

/**
 * The rows of one team's list under the filters. The rows stay on screen while the next answer
 * is on its way, and an answer to an older question is dropped.
 */
export const useDecisionList = (
    myself: UserProps,
    filters: DecisionFilters,
    /** False while the list is kept but not shown: nothing is asked then. */
    active: boolean,
    /** Goes up when the notes changed. */
    version: number
) => {
    const { accessToken } = useAuth();
    const [page, setPage] = useState<LoadedDecisions | null>(null);
    const [failed, setFailed] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const seq = useRef(0);
    const pageRef = useRef(page);
    pageRef.current = page;
    const filterKey = keyOf(filters);

    useEffect(() => {
        if (!active || !accessToken) return;
        const n = ++seq.current;
        setLoadingMore(false);
        setFailed(false);
        // A read of the same question keeps as many rows as are shown ("Load more").
        const shown = pageRef.current?.filterKey === filterKey ? pageRef.current.items.length : 0;
        void (async () => {
            let result = await loadDecisions(myself, accessToken, {
                ...filters,
                limit: Math.min(MAX_PAGE, Math.max(PAGE, shown)),
            });
            // More rows were loaded than one answer holds: read on, so none drop off the list.
            while (
                n === seq.current &&
                result &&
                result !== "absent" &&
                result.nextOffset !== null &&
                result.items.length < shown
            ) {
                const more = await loadDecisions(myself, accessToken, {
                    ...filters,
                    offset: result.nextOffset,
                    limit: MAX_PAGE,
                });
                result =
                    more && more !== "absent"
                        ? { ...more, items: [...result.items, ...more.items] }
                        : more;
            }
            if (n !== seq.current) return;
            if (!result || result === "absent") {
                setFailed(true);
                return;
            }
            setPage({ ...result, filterKey });
            noteDecisionsTotal(myself.teamId, result.peopleTotal);
        })();
        // `myself` and `filters` are new objects on many renders; `filterKey` is the question.
    }, [filterKey, active, accessToken, version, attempt, myself.teamId]); // eslint-disable-line react-hooks/exhaustive-deps

    const loadMore = useCallback(async () => {
        const current = pageRef.current;
        // Rows that answer other filters than these have no "more" to ask for.
        if (!current || current.nextOffset === null || current.filterKey !== filterKey) return;
        const n = ++seq.current;
        setLoadingMore(true);
        const result = await loadDecisions(myself, accessToken, {
            ...filters,
            offset: current.nextOffset,
            limit: PAGE,
        });
        if (n !== seq.current) return;
        setLoadingMore(false);
        if (!result || result === "absent") return;
        setPage({
            ...result,
            items: [...current.items, ...result.items],
            filterKey: current.filterKey,
        });
    }, [myself, accessToken, filters, filterKey]);

    return {
        page,
        /** The rows shown answer the filters as they are now. */
        current: page?.filterKey === filterKey,
        failed,
        loadingMore,
        loadMore,
        retry: () => {
            setFailed(false);
            setAttempt((a) => a + 1);
        },
    };
};
