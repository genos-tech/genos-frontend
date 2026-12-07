import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { UserProps } from "../../../types/admin";
import { TaskDeliveryProps } from "../../../types/tasks";
import { cachedTaskViewOf } from "../services/cachedTaskDraw";
import { loadTaskDeliveries } from "../services/loadTaskDeliveries";
import { passThroughTicket } from "../services/taskOpenLanding";
import { joinOpenLanding, useTaskOpenLanding } from "./TaskOpenLandingContext";

/**
 * Load one task's delivery links (branch / PR / state), kept fresh while
 * it's on screen.
 *
 * Refetch triggers:
 *   - `taskId` changes (a different task is being shown)
 *   - the window regains focus, bypassing the cache — a PR's state moves
 *     on GitHub (merge, close), which no local event can signal, and
 *     "merge it, alt-tab back" is exactly when the row must be current.
 *     Only the load a focus causes skips the cache: the nonce only grows, so
 *     keying on `focusNonce > 0` made every later load (every task switch,
 *     for the rest of the page's life) skip it as well.
 *
 * Inside a task preview the first answer of an open lands together with the
 * preview's other loaders (see taskOpenLanding.ts); a focus refresh never
 * waits for them.
 */
export const useTaskDeliveries = (
    myself: UserProps,
    taskId: number | null | undefined
): TaskDeliveryProps[] => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    // The rows, and the task they were loaded for.
    const [loaded, setLoaded] = useState<{ id: number | null; rows: TaskDeliveryProps[] }>({
        id: null,
        rows: [],
    });
    const [focusNonce, setFocusNonce] = useState(0);
    const landing = useTaskOpenLanding();
    const handledFocusNonce = useRef(0);

    const numericId = Number(taskId);
    const resolvedId = Number.isFinite(numericId) && numericId > 0 ? numericId : null;

    useEffect(() => {
        const onFocus = () => setFocusNonce((n) => n + 1);
        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, []);

    useEffect(() => {
        if (resolvedId == null) {
            setLoaded({ id: null, rows: [] });
            return;
        }
        // Cancelled-flag guard: a stale load must not clobber the
        // freshly-selected task's rows when clicks outrun fetches.
        let cancelled = false;
        const causedByFocus = focusNonce !== handledFocusNonce.current;
        handledFocusNonce.current = focusNonce;
        const ticket = causedByFocus
            ? passThroughTicket
            : joinOpenLanding(landing, resolvedId, "deliveries");
        (async () => {
            const rows = await loadTaskDeliveries(myself, resolvedId, getToken(), {
                forceRefresh: causedByFocus,
            });
            ticket.land(() => {
                if (!cancelled) setLoaded({ id: resolvedId, rows });
            });
        })();
        return () => {
            cancelled = true;
            ticket.cancel();
        };
        // `myself` is deliberately keyed by its team only: the object is
        // rebuilt on unrelated profile updates.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolvedId, myself.teamId, sessionKey, focusNonce]);

    // A task drawn from this device shows its kept rows until its load answers (MIP-3000).
    const cached = loaded.id === resolvedId ? undefined : cachedTaskViewOf(resolvedId)?.deliveries;
    return cached ?? loaded.rows;
};
