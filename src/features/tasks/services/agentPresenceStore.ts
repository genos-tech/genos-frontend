import { useEffect, useSyncExternalStore } from "react";

import { authApi } from "../../../services/api";

/**
 * One shared, batched read of "which AI sessions are on these tasks" (MIP-3284).
 *
 * Every chip on screen registers its task id; one request per tick asks the batch route
 * `GET /task/agentPresence/?team_id=&task_ids=1,2,3` (genos-api, MIP-3283) for all of them, so a
 * list of 50 rows costs one call a minute, never 50. Ids that just appeared are fetched at once
 * (debounced); every registered id is refreshed each minute while the tab is visible. An error or
 * an old API leaves the chips empty: this is a hint and never breaks anything.
 */
export const PRESENCE_POLL_MS = 60 * 1000;
const DEBOUNCE_MS = 200;
const MAX_IDS = 200;

type Row = unknown;
const EMPTY: Row[] = [];

const counts = new Map<number, number>();
const answers = new Map<number, Row[]>();
const fetched = new Set<number>();
const listeners = new Set<() => void>();
let token: string | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const emit = () => listeners.forEach((l) => l());

const teamId = (): string | null => {
    try {
        return localStorage.getItem("teamId");
    } catch {
        return null;
    }
};

const fetchIds = async (ids: number[]): Promise<void> => {
    const team = teamId();
    const api = authApi(token);
    if (!api || !team || ids.length === 0) return;
    for (let i = 0; i < ids.length; i += MAX_IDS) {
        const chunk = ids.slice(i, i + MAX_IDS);
        try {
            const res = await api.get("/task/agentPresence/", {
                params: { team_id: team, task_ids: chunk.join(",") },
                suppressErrorToast: true,
            });
            const tasks = (res.data as { tasks?: Record<string, Row[]> } | null)?.tasks ?? {};
            for (const id of chunk) {
                if (!counts.has(id)) continue;
                const rows = tasks[String(id)];
                if (Array.isArray(rows) && rows.length > 0) answers.set(id, rows);
                else answers.delete(id);
                fetched.add(id);
            }
        } catch {
            // Calm empty state: keep what the chips already show.
        }
    }
    emit();
};

const refreshAll = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    void fetchIds([...counts.keys()]);
};

const refreshNew = () => {
    debounceTimer = null;
    void fetchIds([...counts.keys()].filter((id) => !fetched.has(id)));
};

const acquire = (id: number) => {
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (!pollTimer) pollTimer = setInterval(refreshAll, PRESENCE_POLL_MS);
    if (!fetched.has(id) && !debounceTimer) debounceTimer = setTimeout(refreshNew, DEBOUNCE_MS);
};

const release = (id: number) => {
    const n = (counts.get(id) ?? 1) - 1;
    if (n > 0) {
        counts.set(id, n);
        return;
    }
    counts.delete(id);
    answers.delete(id);
    fetched.delete(id);
    if (counts.size === 0 && pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
};

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};

/**
 * The raw presence rows of one task: the batch answer once it came, else `fallback` (the task
 * detail's own `agentsRecentlyOnIt`). `undefined` taskId (a row without an id) shows the fallback.
 */
export const useTaskAgentPresence = (
    taskId: number | null | undefined,
    accessToken: string | null,
    fallback?: unknown
): unknown => {
    const id = typeof taskId === "number" && Number.isFinite(taskId) && taskId > 0 ? taskId : null;
    const stored = useSyncExternalStore(
        subscribe,
        () => (id !== null && fetched.has(id) ? (answers.get(id) ?? EMPTY) : undefined),
        () => undefined
    );
    useEffect(() => {
        if (id === null || !accessToken) return;
        token = accessToken;
        acquire(id);
        return () => release(id);
    }, [id, accessToken]);
    return stored ?? fallback;
};

/** Test helper: forget everything. */
export const resetAgentPresenceStore = () => {
    counts.clear();
    answers.clear();
    fetched.clear();
    if (pollTimer) clearInterval(pollTimer);
    if (debounceTimer) clearTimeout(debounceTimer);
    pollTimer = null;
    debounceTimer = null;
};
