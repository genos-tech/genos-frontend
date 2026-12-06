import axios from "axios";

import { authApi } from "../../../services/api";
import type { AgentWorkQuery } from "./loadAgentWork";

/**
 * "Changed by a person soon after" block of the Agent Activity tab (MIP-2834): the typed client
 * for `GET /api/v2/agent/track-record/` (genos-api `agent_track_record_views`).
 *
 * The answer holds only the viewer's own apps (the server reads their own rows), so there is no
 * teammate data to filter here. Switched off, or with nothing changed by the viewer's apps, it has
 * no `agents`, and the block is not shown at all. Any failure also hides the block: it never
 * breaks the rest of the tab.
 */

/** The apps the block can list (a person's own writes are not an app). */
export type TrackRecordApp = "claude" | "chatgpt" | "api_key" | "other_app";

export type TrackRecordMeasure =
    | "closes_reopened"
    | "status_changed_back"
    | "due_date_changed_back"
    | "bodies_restored"
    | "bodies_edited";

type Count = { count: number; of: number };

export type TrackRecordAgent = {
    agent: TrackRecordApp;
    closes_reopened: Count;
    status_changed_back: Count;
    due_date_changed_back: Count;
    bodies_restored: Count;
    bodies_edited: Count;
    calls_refused: Count;
    sessions_without_completion_comment: Count;
    /** The app's changes (each counted once) and how many of them a person changed soon after. */
    changes: number;
    changed: number;
};

export type TrackRecordItem = {
    measure: TrackRecordMeasure;
    agent: TrackRecordApp;
    task_id: number;
    display_id: string;
    project_id: number | null;
    title: string;
    person: string;
    agent_activity_id: number;
    person_activity_id: number;
    agent_changed_at: string;
    changed_by_person_at: string;
    hours_between: number;
    /** A status or a date, for the status and due-date measures only. */
    agent_value?: string | null;
    person_value?: string | null;
};

export type TrackRecord = {
    agents: TrackRecordAgent[];
    items: TrackRecordItem[];
};

export type TrackRecordResult = { status: "ok"; record: TrackRecord } | { status: "hidden" };

const EMPTY: TrackRecord = { agents: [], items: [] };

const APPS: readonly string[] = ["claude", "chatgpt", "api_key", "other_app"];

const count = (raw: Partial<Count> | undefined): Count => ({
    count: Number(raw?.count) || 0,
    of: Number(raw?.of) || 0,
});

const normalise = (raw: unknown): TrackRecord => {
    if (!raw || typeof raw !== "object") return EMPTY;
    const body = raw as { agents?: unknown; items?: unknown };
    const agents = (Array.isArray(body.agents) ? body.agents : [])
        .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
        .filter((a) => APPS.includes(String(a.agent)))
        .map(
            (a): TrackRecordAgent => ({
                agent: a.agent as TrackRecordApp,
                closes_reopened: count(a.closes_reopened as Partial<Count>),
                status_changed_back: count(a.status_changed_back as Partial<Count>),
                due_date_changed_back: count(a.due_date_changed_back as Partial<Count>),
                bodies_restored: count(a.bodies_restored as Partial<Count>),
                bodies_edited: count(a.bodies_edited as Partial<Count>),
                calls_refused: count(a.calls_refused as Partial<Count>),
                sessions_without_completion_comment: count(
                    a.sessions_without_completion_comment as Partial<Count>
                ),
                changes: Number(a.changes) || 0,
                changed: Number(a.changed) || 0,
            })
        );
    const items = (Array.isArray(body.items) ? body.items : []).filter(
        (i): i is TrackRecordItem =>
            !!i && typeof i === "object" && APPS.includes(String((i as TrackRecordItem).agent))
    );
    return { agents, items };
};

/** The request's query string: the tab's own filters (the person filter only when it is a person). */
export const trackRecordParams = (query: AgentWorkQuery): URLSearchParams => {
    const params = new URLSearchParams();
    params.set("team_id", query.teamId);
    params.set("days", String(query.days));
    if (query.projectId != null) params.set("project_id", String(query.projectId));
    if (query.agent) params.set("agent", query.agent);
    if (query.userId) params.set("user_id", query.userId);
    return params;
};

/**
 * Load the block's data. Never throws except for a cancelled request: any failure (a 404 from an
 * older API, a 5xx, a network error) is `hidden`, and the global error toast is suppressed.
 */
export const loadAgentTrackRecord = async (
    accessToken: string | null,
    query: AgentWorkQuery,
    options: { signal?: AbortSignal } = {}
): Promise<TrackRecordResult> => {
    const api = authApi(accessToken);
    if (!api || !query.teamId) return { status: "hidden" };
    try {
        const res = await api.get<unknown>("/agent/track-record/", {
            params: trackRecordParams(query),
            signal: options.signal,
            suppressErrorToast: true,
        });
        const record = normalise(res.data);
        return record.agents.length > 0 ? { status: "ok", record } : { status: "hidden" };
    } catch (error) {
        if (axios.isCancel(error)) throw error;
        return { status: "hidden" };
    }
};
