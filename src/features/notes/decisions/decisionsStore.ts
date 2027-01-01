import { useEffect, useSyncExternalStore } from "react";

import { useAuth } from "../../../context/authState";
import { UserProps } from "../../../types/admin";
import { loadDecisions } from "./decisionsApi";

// MIP-4235: what the sidebar row needs (is there a list to show, and how many people decided),
// and a `version` that tells an open list to read again when the notes changed.

export type DecisionsSummary = {
    teamId: string | null;
    /** `"unknown"` until a read answered; `"absent"` against a server without the read. */
    state: "unknown" | "ready" | "absent";
    peopleTotal: number;
    version: number;
};

const EMPTY: DecisionsSummary = { teamId: null, state: "unknown", peopleTotal: 0, version: 0 };

let snapshot: DecisionsSummary = EMPTY;
const listeners = new Set<() => void>();
/** The first read of the open team failed: asked again when the row or the page next looks. */
let missed = false;

const publish = (next: DecisionsSummary) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getSnapshot = () => snapshot;

/** Forget everything: the next person to sign in here has their own count. */
export const resetDecisions = () => {
    missed = false;
    publish(EMPTY);
};

/** Read the count again. `false` when the read failed (what was known is kept). */
const refreshSummary = async (myself: UserProps, accessToken: string): Promise<boolean> => {
    const teamId = myself.teamId;
    const page = await loadDecisions(myself, accessToken, { limit: 1 }, { quiet: true });
    // A read that was for another team is not this team's.
    if (snapshot.teamId !== teamId) return true;
    if (!page) {
        missed = snapshot.state === "unknown";
        return false;
    }
    publish(
        page === "absent"
            ? { ...snapshot, state: "absent", peopleTotal: 0 }
            : { ...snapshot, state: "ready", peopleTotal: page.peopleTotal }
    );
    return true;
};

/** An open list read newer numbers than the row's. */
export const noteDecisionsTotal = (teamId: string, peopleTotal: number) => {
    if (snapshot.teamId === teamId && snapshot.peopleTotal !== peopleTotal) {
        publish({ ...snapshot, state: "ready", peopleTotal });
    }
};

/** The change-feed loader: a team whose decisions were never read has nothing to go stale. */
export const refreshDecisionsIfLoaded = (
    myself: UserProps | null | undefined,
    accessToken: string | null
): Promise<boolean> => {
    if (!myself?.teamId || !accessToken || snapshot.teamId !== myself.teamId)
        return Promise.resolve(true);
    if (snapshot.state === "absent") return Promise.resolve(true);
    publish({ ...snapshot, version: snapshot.version + 1 });
    return refreshSummary(myself, accessToken);
};

/** The summary of the open team, read once when a team is first asked for. */
export const useDecisionsSummary = (myself: UserProps): DecisionsSummary => {
    const { accessToken } = useAuth();
    const summary = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const { teamId } = myself;

    useEffect(() => {
        if (!teamId || !accessToken || (snapshot.teamId === teamId && !missed)) return;
        if (snapshot.teamId !== teamId) publish({ ...EMPTY, teamId });
        missed = false;
        void refreshSummary(myself, accessToken);
        // `myself` is a new object on many renders; the team is what the read is about.
    }, [teamId, accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

    return summary.teamId === teamId ? summary : EMPTY;
};
