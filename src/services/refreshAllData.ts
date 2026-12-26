import { activityChannel, inboxChannel } from "../db/workers/channels";
import { requestTeamRoster } from "../features/admin/services/requestTeamRoster";
import { markInboxSyncing } from "../features/inbox/inboxResyncEvent";
import { loadProjectTasksAtBoot } from "../features/tasks/services/loadProjectTasks";
import { isHeld } from "../features/webPart/askWhen";
import { inWebPart } from "../features/webPart/webPart";
import { UserProps } from "../types/admin";
import { channelService } from "./channel/channelService";
import { syncStatus, type SyncScope } from "./syncStatus";

// Re-runs the same set of API→IndexedDB loaders that `loadInitialData`
// performs at boot, then signals the in-React hooks to repull from IDB
// into state. Used by `useWakeRefresh` so a user returning from a long
// idle (closed laptop overnight, network drop) sees fresh data instead
// of whatever was in IDB before the offline stretch.
//
// The two-step (IDB refresh THEN React re-pull) is necessary because
// the hooks read IDB only on their own mount effect; just updating IDB
// doesn't repaint the UI.

interface RefreshAllDataArgs {
    myself: UserProps;
    accessToken: string | null;
    currentProjectId: number | null;
    // In-hook re-pullers, exposed by the existing management hooks. We
    // accept them as args rather than importing the hooks here because
    // each hook owns its own React state that only that instance can
    // update.
    // `channelsRefreshed` settles when the channel list asked for here is in
    // the channel store: read the store then, instead of asking again.
    onIDBRefreshed: (channelsRefreshed: Promise<void>) => Promise<void> | void;
}

// Channel requests can hang on a bad network; cap each one so a single
// stuck call doesn't block the others (Promise.allSettled below limits
// the blast radius, but a timeout also frees up the worker channel).
const REQUEST_TIMEOUT_MS = 20_000;

const withTimeout = <T>(p: Promise<T>, label: string): Promise<T> => {
    return new Promise((resolve, reject) => {
        const t = window.setTimeout(() => {
            reject(new Error(`[refreshAllData] ${label} timed out`));
        }, REQUEST_TIMEOUT_MS);
        p.then(
            (v) => {
                window.clearTimeout(t);
                resolve(v);
            },
            (e) => {
                window.clearTimeout(t);
                reject(e);
            }
        );
    });
};

export const refreshAllData = async ({
    myself,
    accessToken,
    currentProjectId,
    onIDBRefreshed,
}: RefreshAllDataArgs): Promise<void> => {
    if (!accessToken || !myself.userId) {
        // Auth not ready yet — nothing to refresh. The normal boot flow
        // will pick this up once auth resolves.
        return;
    }

    // Chat history (messages) is owned by `channelService` and caught up
    // by the WS reconnect resync. But the chat-list `unreadCount` is NOT:
    // it's recomputed server-side from the `ReadCursor` and only lands via
    // `listChannels()`. A wake can fire from `visibilitychange` WITHOUT a
    // socket reconnect (the WS often survives a short background stretch),
    // so we can't lean on the reconnect handler to refresh it. Re-pull the
    // channel list here so a read that happened on another device shows up
    // when the user returns to this one. `refreshChannels` is best-effort
    // and swallows its own errors, so it doesn't need the `withTimeout`
    // wrapper the worker-channel calls use.
    // A screen of the phone app lists them once it is drawn (`useServiceInitialization`), and
    // its start does not wait for them (MIP-3743).
    const channelsRefreshed = isHeld("channels")
        ? Promise.resolve()
        : channelService.refreshChannels();
    // Stamp the inbox sync clock so the focus resync does not repeat this one.
    markInboxSyncing();
    // `scopes[i]` names what `tasks[i]` loads, for `syncStatus` (MIP-1298); the
    // channel list reports itself from `listChannels`.
    // The project's task load is `null`: `loadProjectTasks` reports itself, under
    // the project's own scope, and a project that is gone must not be re-marked as
    // failed here (MIP-1323).
    const scopes: (SyncScope | null)[] = ["members"];
    const tasks: Array<Promise<unknown>> = [
        withTimeout(requestTeamRoster(myself, accessToken), "loadTeamMembers"),
    ];
    // A screen of the phone app shows no inbox and no activity: they are not read there (MIP-3743).
    if (!inWebPart()) {
        scopes.push("inbox", "activity");
        tasks.push(
            withTimeout(inboxChannel.request("loadInbox", { myself, accessToken }), "loadInbox"),
            withTimeout(
                // A delta plus the ids still unread: a read on another device clears its badge
                // here, without re-downloading the window (MIP-2722).
                activityChannel.request("loadActivityHistory", { myself, accessToken }),
                "loadActivityHistory"
            )
        );
    }
    if (currentProjectId != null && currentProjectId > 0) {
        scopes.push(null);
        // Go through the `loadProjectTasks` wrapper (not `tasksChannel` directly): on boot
        // `useProjectManagement` fetches the same project's tasks, and `loadProjectTasksAtBoot` makes
        // the two callers share ONE request (MIP-2723: that load now starts before this one is asked,
        // so overlap in time can no longer be what joins them).
        tasks.push(
            withTimeout(
                loadProjectTasksAtBoot(myself, currentProjectId, accessToken),
                "loadProjectTasks"
            )
        );
    }

    // `allSettled` so one failed channel doesn't block the rest. A failure is
    // logged and recorded in `syncStatus`, which is what the "couldn't sync"
    // banner and the empty-state `ErrorState`s read; the rows already in IDB
    // stay on screen.
    syncStatus.begin();
    try {
        const results = await Promise.allSettled(tasks);
        results.forEach((r, i) => {
            if (r.status === "rejected") {
                console.warn("[refreshAllData] channel call failed", r.reason);
            }
            const scope = scopes[i];
            if (scope) syncStatus.report(scope, r.status === "fulfilled");
        });

        // Step 2: push the freshly-cached IDB data into React state. The
        // caller owns this because only their hook instances can mutate
        // their state.
        try {
            await onIDBRefreshed(channelsRefreshed);
        } catch (err) {
            console.error("[refreshAllData] onIDBRefreshed threw", err);
        }
    } finally {
        syncStatus.end();
    }
};
