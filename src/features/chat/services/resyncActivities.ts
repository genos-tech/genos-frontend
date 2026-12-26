/**
 * Reads the Activity feed again after the socket was away: rows raised and reads made in the gap
 * are not replayed by the server (MIP-3723). Same delta as the page load and the wake refresh,
 * then the sidebar re-derives its list and count from the store.
 */

import { activityChannel } from "../../../db/workers/channels";
import { V3_ACTIVITIES_READ_EVENT } from "./handleV3ActivitiesRead";
import { getMyself } from "./handleV3Activity";

export async function resyncActivities(accessToken: string): Promise<void> {
    try {
        await activityChannel.request("loadActivityHistory", {
            accessToken,
            myself: getMyself(),
        });
        window.dispatchEvent(
            new CustomEvent(V3_ACTIVITIES_READ_EVENT, { detail: { activityIds: [] } })
        );
    } catch (e) {
        // The next wake refresh or page load reads it.
        console.error("[resyncActivities] failed", e);
    }
}
