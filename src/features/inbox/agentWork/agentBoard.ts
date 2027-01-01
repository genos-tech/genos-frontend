// The wire of the Inbox's "Agent work" tab (MIP-4201): `GET /api/v2/agent/board/` (genos-api).
// It answers only about the signed-in person's own AI apps, in one team. A server without it
// answers 404, and the tab is then not there at all.

import axios from "axios";

import { authApi } from "../../../services/api";

export type BoardSummary = {
    /** This person has connected an AI app at some time. */
    connected: boolean;
    /** Set only while the free first month is what gives the person their plan. */
    trialEndsAt: string | null;
};

export type BoardUpdate = {
    kind: "comment" | "status";
    /** The comment's text, or the new status. */
    value: string;
    at: string;
    /** The person's own AI app, or null when a person wrote it (then `name`). */
    app: string | null;
    name: string | null;
};

export type BoardRow = {
    taskId: number;
    displayId: string;
    title: string;
    projectId: number | null;
    projectName: string;
    app: string | null;
    /** The time the section's words are about; null for planned work. */
    at: string | null;
    dueDate: string | null;
    updates: BoardUpdate[];
};

export const BOARD_LISTS = ["active", "finished", "unconfirmed", "planned"] as const;
export type BoardListName = (typeof BOARD_LISTS)[number];
export type BoardList = { rows: BoardRow[]; total: number };
export type AgentBoard = BoardSummary &
    Record<BoardListName, BoardList> & {
        /** The person's date as the server counts it, `YYYY-MM-DD`. */
        today: string;
    };

/** `missing`: the server has no such endpoint. `failed`: keep what is shown. */
export type BoardResult<T> =
    | { status: "ok"; data: T }
    | { status: "missing" }
    | { status: "failed" };

type Wire = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value !== "" ? value : null;

const mapSummary = (w: Wire): BoardSummary => ({
    connected: w.connected === true,
    trialEndsAt: textOrNull(w.trial_ends_at),
});

const mapUpdate = (w: Wire): BoardUpdate => ({
    kind: w.kind === "status" ? "status" : "comment",
    value: text(w.kind === "status" ? w.status : w.text),
    at: text(w.at),
    app: textOrNull(w.app),
    name: textOrNull(w.name),
});

const mapRow = (w: Wire): BoardRow | null => {
    if (typeof w.task_id !== "number") return null;
    return {
        taskId: w.task_id,
        displayId: text(w.display_id),
        title: text(w.title),
        projectId: typeof w.project_id === "number" ? w.project_id : null,
        projectName: text(w.project_name),
        app: textOrNull(w.app),
        at: textOrNull(w.at),
        dueDate: textOrNull(w.due_date),
        updates: Array.isArray(w.updates) ? (w.updates as Wire[]).map(mapUpdate) : [],
    };
};

const mapList = (w: unknown): BoardList => {
    const list = (w ?? {}) as Wire;
    const rows = Array.isArray(list.items)
        ? (list.items as Wire[]).map(mapRow).filter((row): row is BoardRow => row !== null)
        : [];
    return { rows, total: typeof list.total === "number" ? list.total : rows.length };
};

const read = async <T>(
    accessToken: string | null,
    params: Record<string, string | number>,
    map: (data: Wire) => T
): Promise<BoardResult<T>> => {
    const api = authApi(accessToken);
    if (!api) return { status: "failed" };
    try {
        const res = await api.get("/agent/board/", { params, suppressErrorToast: true });
        // Anything that is not this answer (a proxy's page, an older server) is "not here".
        const data = res.data as Wire | undefined;
        if (!data || typeof data.connected !== "boolean") return { status: "missing" };
        return { status: "ok", data: map(data) };
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
            return { status: "missing" };
        }
        return { status: "failed" };
    }
};

export const loadBoardSummary = (accessToken: string | null, teamId: string) =>
    read(accessToken, { team_id: teamId, summary: 1 }, mapSummary);

export const loadAgentBoard = (accessToken: string | null, teamId: string) =>
    read(
        accessToken,
        { team_id: teamId },
        (data): AgentBoard => ({
            ...mapSummary(data),
            today: text(data.today),
            active: mapList(data.active),
            finished: mapList(data.finished),
            unconfirmed: mapList(data.unconfirmed),
            planned: mapList(data.planned),
        })
    );
