import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";

import { useTokenSession } from "../../hooks/common/useTokenSession";
import { BriefingToday, loadBriefingToday, markLooked, sinceForView } from "./briefingToday";
import { forgetToday, recallBriefing, rememberBriefing, todayTurn } from "./todayMemory";

export type BriefingTodayStatus = "loading" | "ready" | "unavailable" | "error";

export type BriefingTodayView = {
    status: BriefingTodayStatus;
    data: BriefingToday | null;
    /** The time the "changed" list counts from, as an ISO string (the API's own answer). */
    since: string | null;
    /** `data` is on screen and a newer answer is on its way. */
    updating?: boolean;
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
};

const NONE: Answer = { owner: "", status: "loading", data: null, updating: false };

/**
 * The today briefing for the Tasks dashboard tab and the Genos page card (MIP-1005, MIP-1696).
 * One request per mount (and per refresh): the answer is computed from a dozen sources on the
 * server, so it is never polled. While it is on its way, the last answer this page was given is
 * shown (MIP-3884, `todayMemory`). When the viewer leaves, "last looked" moves to now, so the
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
                if (result.status === "ok") {
                    rememberBriefing(askedAt, userId, teamId, since, result.data);
                    setAnswer({
                        owner,
                        status: "ready",
                        data: result.data,
                        loadedAt: Date.now(),
                        updating: false,
                    });
                } else if (result.status === "unavailable") {
                    // Not this person's to read any more: nothing of it stays.
                    forgetToday();
                    setAnswer({ owner, status: "unavailable", data: null, updating: false });
                } else {
                    failed();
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
        loadedAt: own.loadedAt,
        refresh,
    };
};
