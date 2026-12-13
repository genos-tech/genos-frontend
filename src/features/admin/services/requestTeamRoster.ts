import { usersChannel } from "../../../db/workers/channels";
import { UserProps } from "../../../types/admin";

// At a page start the boot refresh and an open task preview both sync the roster, a moment
// apart (MIP-2999). A caller joins a sync that STARTED within this window, finished or not,
// as `loadProjectTasksAtBoot` does for the task list.
const JOIN_MS = 8_000;
let last: { key: string; startedAt: number; members: Promise<UserProps[]> } | null = null;

/** For tests: forget the last sync (module state, so one test would join another's). */
export const resetTeamRosterRequest = () => {
    last = null;
};

/** Syncs the team roster and resolves with it. */
export const requestTeamRoster = (
    myself: UserProps,
    accessToken: string
): Promise<UserProps[]> => {
    const key = `${myself.teamId}:${myself.userId}`;
    if (last?.key === key && Date.now() - last.startedAt < JOIN_MS) return last.members;
    const members = usersChannel.request("loadTeamMembers", { myself, accessToken });
    const entry = { key, startedAt: Date.now(), members };
    last = entry;
    // A failed sync is not kept: the next caller asks again.
    members.catch(() => {
        if (last === entry) last = null;
    });
    return members;
};
