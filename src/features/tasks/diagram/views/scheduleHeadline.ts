import { workdaysBetweenIso, type Schedule } from "../utils/computeSchedule";

// The headline over the schedule views (MIP-3113): when the work lands against its target, then
// how many tasks are late, have no spare day, or have a date worked out. Pure, so every view
// and its tests read the same sentence.

export type HeadlineKind =
    /** No open work left to schedule. */
    | "none"
    /** A finish date and no target to compare it with. */
    | "lands"
    /** Finishes on the target, no spare day. */
    | "onTarget"
    | "before"
    | "after";

export type ScheduleHeadline = {
    kind: HeadlineKind;
    /** Expected finish, YYYY-MM-DD. Null for `none`. */
    finish: string | null;
    /** Working days between the finish and the target (always positive), for `before` / `after`. */
    days: number;
    /** What the finish is compared with: the due date, or the end of the sprint. */
    against: "due" | "sprint" | null;
    late: number;
    noSpare: number;
    estimated: number;
};

export const scheduleHeadline = (schedule: Schedule): ScheduleHeadline => {
    let late = 0;
    let noSpare = 0;
    let estimated = 0;
    for (const task of schedule.tasks) {
        if (task.late) late += 1;
        if (task.spareDays === 0) noSpare += 1;
        if (task.estimated) estimated += 1;
    }
    const counts = { late, noSpare, estimated };
    const finish = schedule.expectedFinish;
    if (finish == null) return { kind: "none", finish: null, days: 0, against: null, ...counts };

    // The latest expected date is only a fallback target (the work against itself), so there
    // is nothing to say about spare days then.
    const against =
        schedule.targetSource === "rootDue"
            ? "due"
            : schedule.targetSource === "sprintEnd"
              ? "sprint"
              : null;
    if (against == null || schedule.target == null) {
        return { kind: "lands", finish, days: 0, against: null, ...counts };
    }
    const spare = workdaysBetweenIso(finish, schedule.target) ?? 0;
    if (spare === 0) return { kind: "onTarget", finish, days: 0, against, ...counts };
    return {
        kind: spare > 0 ? "before" : "after",
        finish,
        days: Math.abs(spare),
        against,
        ...counts,
    };
};
