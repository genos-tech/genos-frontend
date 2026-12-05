import { STORES } from "../config";
import { BaseRepository } from "./base";

// One row per loader (e.g. "activity", "dm", "tasks:<projectId>"). The
// `serverTime` value is the ISO timestamp returned by the backend's
// delta endpoint; the next sync replays it as `?since=`, so the server
// is the authority on "as-of when did I last see this data." Using a
// server-supplied watermark (rather than max(ts_updated_at) of returned
// rows) is what makes the sync race-safe against writes that commit
// during a query.
export interface CheckpointRecord {
    key: string;
    serverTime: string;
    lastUpdated: string;
    // Only on the `DELETED_USER_IDS_KEY` row: see below.
    deletedUserIds?: string[];
    // Only on a `tasks:v2:<projectId>` row (MIP-2000): the task statuses the store holds for
    // that project. Absent = all of them (every record written before this field existed),
    // so an old browser keeps its watermark. A watermark always describes ONE set.
    statuses?: string[];
    // Only on the activity row (MIP-2722): when the whole window was last fetched.
    fullAt?: string;
    // Only on the activity row: the team the watermark was taken for.
    teamId?: string;
}

/** What a loader stores next to its watermark. */
export type CheckpointMeta = Pick<CheckpointRecord, "statuses" | "fullAt" | "teamId">;

// The roster's deleted-account ids (MIP-1820), kept in the checkpoint store so
// they live and die with the roster's own watermark: a team switch clears this
// store and the full roster load that follows sends them again.
const DELETED_USER_IDS_KEY = "teamMembers:deletedUserIds";

export class CheckpointRepository extends BaseRepository<CheckpointRecord> {
    constructor() {
        super(STORES.SYNC_CHECKPOINTS);
    }

    async getCheckpoint(key: string): Promise<string | null> {
        const res = await this.get(key);
        if (!res.success || !res.data) return null;
        return res.data.serverTime;
    }

    // Only call AFTER the corresponding sync's IDB writes have committed,
    // so an in-flight failure leaves the watermark unmoved and the next
    // sync retries the same window.
    async setCheckpoint(key: string, serverTime: string, meta?: CheckpointMeta): Promise<void> {
        await this.put({
            key,
            serverTime,
            lastUpdated: new Date().toISOString(),
            ...(meta?.statuses ? { statuses: meta.statuses } : {}),
            ...(meta?.fullAt ? { fullAt: meta.fullAt } : {}),
            ...(meta?.teamId ? { teamId: meta.teamId } : {}),
        });
    }

    // The whole record, for a loader that keeps more than the watermark. Null when the
    // loader never synced (or forgot its watermark).
    async getCheckpointRecord(key: string): Promise<CheckpointRecord | null> {
        const res = await this.get(key);
        return res.success && res.data ? res.data : null;
    }

    // Ids of accounts the roster said are deleted. A deleted account never
    // comes back, so this only ever grows (the server sends the whole list each
    // time; an id missing from a later answer is not a revival).
    async getDeletedUserIds(): Promise<string[]> {
        const res = await this.get(DELETED_USER_IDS_KEY);
        if (!res.success || !res.data) return [];
        const ids = res.data.deletedUserIds;
        return Array.isArray(ids) ? ids : [];
    }

    async addDeletedUserIds(ids: readonly string[], serverTime: string): Promise<void> {
        if (ids.length === 0) return;
        const merged = new Set(await this.getDeletedUserIds());
        const before = merged.size;
        for (const id of ids) merged.add(id);
        if (merged.size === before) return;
        await this.put({
            key: DELETED_USER_IDS_KEY,
            serverTime,
            lastUpdated: new Date().toISOString(),
            deletedUserIds: [...merged].sort(),
        });
    }

    // Forget one watermark, so the next sync of that loader asks for
    // everything again.
    //
    // Whoever empties a store owes this call. A watermark says "I already
    // hold everything up to here", and after a `clear()` that is a lie the
    // server will happily agree with: it answers the next `?since=` with
    // the handful of rows that changed and the client keeps serving an
    // almost-empty store forever, with no error anywhere to explain it.
    async forgetCheckpoint(key: string): Promise<void> {
        await this.delete(key);
    }

    // Same, for the scoped keys of one loader ("tasks:7", "tasks:8", ...),
    // whose store is shared and therefore cleared as a whole.
    async forgetCheckpointsWithPrefix(prefix: string): Promise<void> {
        const res = await this.getAll();
        if (!res.success || !res.data) return;
        for (const row of res.data) {
            if (row.key.startsWith(prefix)) await this.delete(row.key);
        }
    }
}
