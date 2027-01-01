import axios from "axios";

import { authApi } from "../../../services/api";
import { UserProps } from "../../../types/admin";
import { taskNotePath } from "../../../utils/note";

// MIP-4235: the client of `GET /api/v2/note/decisions/`, the list of a team's decision notes.

export type DecisionView = "people" | "ai" | "all";

export type DecisionNoteRef = {
    noteType: "personal" | "task";
    noteId: number;
    projectId: number | null;
    taskId: number | null;
    title: string;
};

/** Who chose. `null`: the note does not say, so neither does the list. */
export type DecidedBy =
    | { kind: "person"; userId: string | null; name: string | null }
    | { kind: "ai"; app: string | null }
    | null;

export type Decision = DecisionNoteRef & {
    why: string;
    date: string;
    decidedBy: DecidedBy;
    projectName: string | null;
    taskKey: string | null;
    replacedBy: (DecisionNoteRef & { inPart: boolean }) | null;
};

export type DecisionPage = {
    /** The view the server answered: its first one when none was asked for. */
    view: DecisionView;
    /** Under the project and the search. */
    counts: Record<DecisionView, number>;
    /** Without any filter. */
    total: number;
    peopleTotal: number;
    projects: { projectId: number; projectName: string }[];
    items: Decision[];
    nextOffset: number | null;
};

export type DecisionQuery = {
    view?: DecisionView | null;
    projectId?: number | null;
    query?: string;
    offset?: number;
    limit?: number;
};

export const DECISIONS_PATH = "/workspace/notes/decisions";

export const isDecisionsPath = (pathname: string): boolean =>
    pathname === DECISIONS_PATH || pathname === `${DECISIONS_PATH}/`;

export const decisionNotePath = (note: DecisionNoteRef): string =>
    note.noteType === "task" && note.projectId !== null
        ? taskNotePath(note.projectId, note.taskId, note.noteId)
        : `/workspace/notes/my/${note.noteId}`;

export const decisionKey = (note: DecisionNoteRef): string => `${note.noteType}:${note.noteId}`;

/** `"absent"`: this server has no such read (an older one), so the app shows no Decisions. */
export const loadDecisions = async (
    myself: UserProps,
    accessToken: string | null,
    { view, projectId, query, offset, limit }: DecisionQuery = {},
    { quiet = false }: { quiet?: boolean } = {}
): Promise<DecisionPage | "absent" | undefined> => {
    try {
        const api = authApi(accessToken);
        if (!api) return undefined;
        const res = await api.get("/note/decisions/", {
            params: {
                team_id: myself.teamId,
                view: view ?? undefined,
                project_id: projectId ?? undefined,
                q: query?.trim() || undefined,
                offset: offset || undefined,
                limit,
            },
            ...(quiet ? { suppressErrorToast: true } : {}),
        });
        return Array.isArray(res.data?.items) ? (res.data as DecisionPage) : undefined;
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            if (error.response?.status === 404) return "absent";
            console.error("API error:", error.response?.status, error.response?.data);
        } else {
            console.error("Unexpected error:", error);
        }
        return undefined;
    }
};
