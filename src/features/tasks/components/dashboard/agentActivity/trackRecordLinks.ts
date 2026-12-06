import type { TrackRecordItem } from "../../../services/loadAgentTrackRecord";

/** Under this many changes an app's counts say too little: the block says so instead. */
export const TRACK_RECORD_MIN_CHANGES = 10;

/** The query that opens a task's Activity tab at the two rows (read by the task panel). */
export const activityRowsQuery = (item: TrackRecordItem): string =>
    `?activity=${encodeURIComponent(`${item.agent_activity_id},${item.person_activity_id}`)}`;
