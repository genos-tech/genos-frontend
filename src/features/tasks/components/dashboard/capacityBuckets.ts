import type { Tone } from "../../meta/taskTone";
import type { DueBucket } from "../../utils/taskWeight";

// The due windows of effort load, as "Team Capacity" and the task graph's Workload view both
// draw them. Soonest first, so a bar reads left to right as overdue, then later.
export const BUCKET_TONE: Record<DueBucket, Tone> = {
    overdue: "danger",
    today: "warning",
    week: "info",
    later: "neutral",
    none: "muted",
};

export const BUCKETS: readonly DueBucket[] = ["overdue", "today", "week", "later", "none"];
