import { useCallback, useState, useSyncExternalStore } from "react";

import { authApi } from "../../services/api";
import { useTokenSession } from "../common/useTokenSession";

/** Who is in one project, as the person signed in may see it (`GET /project/profile/`). */
export type ProjectPeople = {
    name: string;
    /** Members, admitted guests and the owner. */
    memberIds: ReadonlySet<string>;
    /** Whether this person may add others: the server takes it from any member of the project's
     *  own team, and the app not in an archived or shared-from-another-team project. */
    mayAdd: boolean;
};

type Viewer = { userId?: string | null; teamId?: string | null };

// Keyed by viewer and team as well as project (MIP-1586): the server answers per viewer, and
// this memory lives as long as the tab. Never trusted as current: every open asks again.
const known = new Map<string, ProjectPeople>();
const inFlight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};
const changed = () => listeners.forEach((listener) => listener());

const keyOf = (projectId: number, viewer: Viewer) =>
    `${viewer.teamId ?? ""}|${viewer.userId ?? ""}|${projectId}`;

type Row = { userId?: unknown; memberRole?: unknown };

const read = (answer: Record<string, unknown>, viewer: Viewer): ProjectPeople | null => {
    if (!Array.isArray(answer.projectMembers)) return null;
    const rows = answer.projectMembers as Row[];
    const memberIds = new Set<string>();
    for (const row of rows) if (row.userId != null) memberIds.add(String(row.userId));
    // Guests are in the project but not in `projectMembers` (MIP-4315). Absent on an older server.
    const guestIds = Array.isArray(answer.projectGuestIds)
        ? answer.projectGuestIds.map(String)
        : [];
    for (const id of guestIds) memberIds.add(id);
    const owner = answer.ownerUserId == null ? null : String(answer.ownerUserId);
    if (owner) memberIds.add(owner);
    const me = String(viewer.userId ?? "");
    const guest =
        owner !== me &&
        (guestIds.includes(me) ||
            rows.find((row) => String(row.userId) === me)?.memberRole === "guest");
    return {
        name: typeof answer.projectName === "string" ? answer.projectName : "",
        memberIds,
        mayAdd:
            memberIds.has(me) &&
            !guest &&
            answer.archived !== true &&
            (answer.teamId == null || answer.teamId === viewer.teamId),
    };
};

const load = (projectId: number, viewer: Viewer, accessToken: string | null): Promise<void> => {
    const key = keyOf(projectId, viewer);
    const running = inFlight.get(key);
    if (running) return running;
    const started = (async () => {
        try {
            const res = await authApi(accessToken)?.get(
                `/project/profile/?team_id=${viewer.teamId ?? ""}&project_id=${projectId}`
            );
            const people = res ? read(res.data ?? {}, viewer) : null;
            // A failed read keeps what was heard before. The server answers 404 to somebody
            // outside the project, so for them nobody is marked.
            if (people) known.set(key, people);
        } catch (error) {
            console.error("[useProjectPeople] could not read the project's members:", error);
        }
    })().finally(() => {
        inFlight.delete(key);
        changed();
    });
    inFlight.set(key, started);
    return started;
};

/** Somebody was just added: they are no longer marked, before the next read says so. */
export const noteAddedToProject = (projectId: number, viewer: Viewer, userId: string) => {
    const key = keyOf(projectId, viewer);
    const people = known.get(key);
    if (!people) return;
    known.set(key, { ...people, memberIds: new Set([...people.memberIds, userId]) });
    changed();
};

/** Reads again, and says whether they are in it: somebody else may have added them already. */
export const readIsInProject = async (
    projectId: number,
    viewer: Viewer,
    accessToken: string | null,
    userId: string
): Promise<boolean> => {
    await load(projectId, viewer, accessToken);
    return known.get(keyOf(projectId, viewer))?.memberIds.has(String(userId)) === true;
};

/** Test hook: forget what earlier tests learned. */
export const resetProjectPeople = () => {
    known.clear();
    inFlight.clear();
};

/**
 * Does not fetch by itself: call `refresh` when somebody needs to know (a list opens, a task
 * with an assignee is shown).
 */
export const useProjectPeople = (
    projectId: number | null | undefined,
    accessToken: string | null,
    viewer: Viewer
) => {
    const { userId, teamId } = viewer;
    const key = projectId == null || !accessToken ? null : keyOf(projectId, viewer);
    const people = useSyncExternalStore(subscribe, () =>
        key === null ? null : (known.get(key) ?? null)
    );
    const [askedFor, setAskedFor] = useState<string | null>(null);
    const [settledFor, setSettledFor] = useState<string | null>(null);
    const { getToken } = useTokenSession(accessToken);

    const refresh = useCallback(() => {
        if (projectId == null || key === null) return;
        setAskedFor(key);
        void load(projectId, { userId, teamId }, getToken()).then(() => setSettledFor(key));
    }, [projectId, userId, teamId, key, getToken]);

    return {
        people,
        /** The first read is out: nobody can say yet who is in the project. */
        loading: people === null && key !== null && askedFor === key && settledFor !== key,
        refresh,
    };
};
