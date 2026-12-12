import { workdaysBetweenIso } from "./computeSchedule";
import type { MilestoneStanding } from "./milestoneVerdict";

/**
 * Spare working days of a milestone, as its Runway bar draws them: from the earliest finish to
 * the date it is judged against, below zero for days over. Null where the row gives no finish
 * (only waiting, no date, no open task, or every open task due later).
 */
export const spareDaysOf = ({
    verdict,
    due,
    finish,
    workingDays,
}: Pick<MilestoneStanding, "verdict" | "due" | "finish" | "workingDays">): number | null => {
    if (verdict !== "late" && verdict !== "miss" && verdict !== "ok") return null;
    const spare = workdaysBetweenIso(finish, due, workingDays);
    if (spare == null) return null;
    // A date on a day off can count no working day: late or missing is still over.
    return verdict === "ok" ? Math.max(spare, 0) : Math.min(spare, -1);
};
