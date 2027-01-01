import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";

import { useTokenSession } from "../../hooks/common/useTokenSession";
import {
    BriefingTask,
    BriefingToday,
    loadBriefingToday,
    loadSuggestedNext,
    markLooked,
    sinceForView,
} from "./briefingToday";
import { forgetToday, recallBriefing, rememberBriefing, todayTurn } from "./todayMemory";

export type BriefingTodayStatus = "loading" | "ready" | "unavailable" | "error";

export type BriefingTodayView = {
    status: BriefingTodayStatus;
    data: BriefingToday | null;
    /** The time the "changed" list counts from, as an ISO string (the API's own answer). */
    since: string | null;
    /** `data` is on screen and a newer answer is on its way. */
    updating?: boolean;
    /** The request for "Look at these first" failed; the rest of `data` is this answer's. */
    suggestedFailed?: boolean;
    /** When `data` came from the server, in ms. With status `error` it may be out of date. */
    loadedAt?: number;
    refresh: () => void;
};

type Answer = {
    /** Whose answer this is: a team or account switch must not show the one before. */
    owner: string;
    status: BriefingTodayStatus;
    data: BriefingToday | null;
    updating: boolean;
    loadedAt?: number;
    suggestedFailed?: boolean;
};

const NONE: Answer = { owner: "", status: "loading", data: null, updating: false };

/**
 * The today briefing for the Tasks dashboard tab and the Genos page card (MIP-1005, MIP-1696).
 * Read once per mount (and per refresh): the answer is computed from a dozen sources on the
 * server, so it is never polled. "Look at these first" is asked for after the rest (MIP-3854),
 * so the page does not wait for it; until it comes, the list on screen keeps its place. While
 * an answer is on its way, the last one this page was given is shown (MIP-3884, `todayMemory`). When the viewer leaves, "last looked" moves to now, so the
 * next visit lists what changed in between. Failures are a status, never an exception.
 */
export const useBriefingToday = (
    accessToken: string | null,
    teamId: string | null | undefined,
    userId: string | null | undefined,
    enabled = true,
    // The Today tab shows everything, so leaving it counts as having looked. The Genos page
    // card shows three rows: leaving it must not use up the changes the viewer never saw.
    markOnLeave = true
): BriefingTodayView => {
    const [answer, setAnswer] = useState<Answer>(NONE);
    const [reload, setReload] = useState(0);
    // Fixed for the life of the view, so a refresh asks the same question.
    const sinceRef = useRef<string | null>(null);
    // The last "Look at these first" known for one person and team, to hold its place.
    const knownRef = useRef<{
        owner: string;
        rows: BriefingTask[];
        from: BriefingToday["window"];
    } | null>(null);
    const owner = `${teamId ?? ""}|${userId ?? ""}`;

    useEffect(() => {
        if (!enabled || !teamId || !userId) return undefined;
        return markOnLeave ? () => markLooked(userId, teamId) : undefined;
    }, [enabled, markOnLeave, teamId, userId]);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    // A layout effect, so a kept answer is on screen in the first paint.
    useLayoutEffect(() => {
        if (!enabled || !teamId || !userId) return undefined;
        const controller = new AbortController();
        const last = recallBriefing(userId, teamId);
        // With a kept answer the same question is asked again, so its list does not change
        // under the reader (after a first visit "since I last looked" would empty it).
        const since =
            reload > 0 ? sinceRef.current : last ? last.since : sinceForView(userId, teamId);
        sinceRef.current = since;
        const askedAt = todayTurn();
        if (knownRef.current?.owner !== owner) {
            knownRef.current =
                last && !last.data.suggestedNextLater
                    ? {
                          owner,
                          rows: last.data.suggestedNext,
                          from: last.data.suggestedSource ?? last.data.window,
                      }
                    : null;
        }
        setAnswer((shown) => {
            const own = shown.owner === owner && shown.data ? shown : null;
            const kept = own ? null : last;
            const data = own?.data ?? kept?.data ?? null;
            return data
                ? {
                      owner,
                      status: "ready",
                      data,
                      loadedAt: own ? own.loadedAt : kept?.at,
                      updating: true,
                  }
                : { owner, status: "loading", data: null, updating: false };
        });
        const show = (data: BriefingToday, loadedAt: number, updating: boolean) => {
            if (!data.suggestedNextLater && !data.suggestedSource) {
                knownRef.current = { owner, rows: data.suggestedNext, from: data.window };
            }
            rememberBriefing(askedAt, userId, teamId, since, data);
            setAnswer({ owner, status: "ready", data, loadedAt, updating });
        };
        // Not this person's to read any more: nothing of it stays.
        const drop = () => {
            knownRef.current = null;
            forgetToday();
        };
        // "Look at these first", once the rest is on screen. `first` is that answer.
        const addSuggested = async (first: BriefingToday, loadedAt: number): Promise<void> => {
            const next = await loadSuggestedNext(getToken(), teamId, since, controller.signal);
            if (controller.signal.aborted) return;
            // The same `window` object, so it is still the same answer (`withQuickActions`).
            const whole = { ...first, suggestedNextLater: undefined };
            if (next.status === "ok") {
                show({ ...whole, suggestedNext: next.tasks }, loadedAt, false);
            } else if (next.status === "unavailable") {
                // Refused, or a server without this request yet: keep nothing, and say so. A
                // retry asks for the whole page, which says which of the two it is.
                drop();
                setAnswer({
                    owner,
                    status: "ready",
                    data: { ...whole, suggestedNext: [] },
                    loadedAt,
                    updating: false,
                    suggestedFailed: true,
                });
            } else {
                setAnswer((shown) => ({ ...shown, updating: false, suggestedFailed: true }));
            }
        };
        // What is on screen stays when the newer answer could not be had.
        const failed = () =>
            setAnswer((shown) => ({ ...shown, owner, status: "error", updating: false }));
        (async () => {
            try {
                const result = await loadBriefingToday(
                    getToken(),
                    teamId,
                    since,
                    controller.signal
                );
                if (controller.signal.aborted) return;
                if (result.status === "unavailable") {
                    drop();
                    setAnswer({ owner, status: "unavailable", data: null, updating: false });
                } else if (result.status === "error") {
                    failed();
                } else if (!result.data.suggestedNextLater) {
                    show(result.data, Date.now(), false);
                } else {
                    const loadedAt = Date.now();
                    const known = knownRef.current;
                    // The rows on screen stay where they are until the new list comes.
                    const data = known
                        ? {
                              ...result.data,
                              suggestedNextLater: undefined,
                              suggestedNext: known.rows,
                              suggestedSource: known.from,
                          }
                        : result.data;
                    show(data, loadedAt, known !== null && known.rows.length > 0);
                    await addSuggested(result.data, loadedAt);
                }
            } catch (error) {
                if (!axios.isCancel(error)) failed();
            }
        })();
        return () => controller.abort();
    }, [enabled, getToken, sessionKey, owner, reload, teamId, userId]);

    const refresh = useCallback(() => setReload((n) => n + 1), []);
    const own = answer.owner === owner ? answer : NONE;
    return {
        status: own.status,
        data: own.data,
        since: own.data?.window.since ?? sinceRef.current,
        updating: own.updating,
        suggestedFailed: own.suggestedFailed,
        loadedAt: own.loadedAt,
        refresh,
    };
};
