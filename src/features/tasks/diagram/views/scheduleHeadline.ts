import { workdaysBetweenIso, type Schedule } from "../utils/computeSchedule";

// The headline over the schedule views (MIP-3113): when the work finishes against its target, then
// how many tasks are past their due date, over, have no spare day, or have a date worked out. Pure, so every view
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
    /** Tasks whose row says "over" (spare days below zero): late ones are among them. */
    over: number;
    noSpare: number;
    estimated: number;
};

export const scheduleHeadline = (schedule: Schedule): ScheduleHeadline => {
    let late = 0;
    let over = 0;
    let noSpare = 0;
    let estimated = 0;
    for (const task of schedule.tasks) {
        if (task.late) late += 1;
        if (task.spareDays != null && task.spareDays < 0) over += 1;
        if (task.spareDays === 0) noSpare += 1;
        if (task.estimated) estimated += 1;
    }
    const counts = { late, over, noSpare, estimated };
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
        // Measured against each other, some task always has no spare day: no warning.
        return { kind: "lands", finish, days: 0, against: null, ...counts, noSpare: 0 };
    }
    const spare = workdaysBetweenIso(finish, schedule.target, schedule.workingDays) ?? 0;
    if (spare === 0) return { kind: "onTarget", finish, days: 0, against, ...counts };
    return {
        kind: spare > 0 ? "before" : "after",
        finish,
        days: Math.abs(spare),
        against,
        ...counts,
    };
};
