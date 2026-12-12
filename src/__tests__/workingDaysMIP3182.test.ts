import { describe, expect, it } from "vitest";

import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, workSpan } from "../features/tasks/diagram/utils/computeSchedule";
import { workStartDay } from "../features/tasks/diagram/utils/lineMapGeometry";
import { spareDaysOf } from "../features/tasks/diagram/utils/milestoneSpare";
import { milestoneStanding } from "../features/tasks/diagram/utils/milestoneVerdict";
import { previewSchedule } from "../features/tasks/diagram/utils/previewSchedule";
import {
    cleanWorkingDays,
    isWorkingDay,
    workCalendar,
} from "../features/tasks/diagram/utils/workingDays";
import { scheduleHeadline } from "../features/tasks/diagram/views/scheduleHeadline";
import type { TaskTableProps } from "../types/tasks";

// MIP-3182. 2026-12-11 is a Friday, 12-12 a Saturday, 12-13 a Sunday, 12-14 a Monday.
const FRIDAY = "2026-12-11";
const WEEKEND_ONLY = [6, 7];
const ALL_WEEK = [1, 2, 3, 4, 5, 6, 7];

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

const row = (id: number, extra: Partial<TaskTableProps> = {}): TaskTableProps =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Minimal",
        dueDate: null,
        startDate: null,
        assigneeId: "ann",
        parentTaskId: id === 1 ? null : "1",
        isMilestone: id === 1,
        ...extra,
    }) as unknown as TaskTableProps;

const graph = (
    due: string | null,
    tasks: TaskTableProps[],
    workingDays?: number[],
    blocks: Array<[number, number]> = []
): TaskGraph => ({
    rootTaskId: 1,
    workingDays,
    tasks: [row(1, { dueDate: due as never, effortLevel: null as never }), ...tasks],
    externalTasks: [],
    dependencyEdges: blocks.map(([blockerTaskId, blockedTaskId], i) => ({
        dependencyId: i + 1,
        blockerTaskId,
        blockedTaskId,
        otherStatus: { status: "Open" } as never,
    })),
});

describe("the working-day calendar", () => {
    it("reads weekdays as ISO numbers, Monday first", () => {
        expect(isWorkingDay(day("2026-12-14"), [1])).toBe(true);
        expect(isWorkingDay(day("2026-12-13"), [7])).toBe(true);
        expect(isWorkingDay(day("2026-12-12"))).toBe(false);
        expect(cleanWorkingDays([])).toEqual([1, 2, 3, 4, 5]);
    });

    it("adds and counts in any set of days", () => {
        for (const days of [[1, 2, 3, 4, 5], WEEKEND_ONLY, ALL_WEEK, [3], [1, 3, 7]]) {
            const calendar = workCalendar(days);
            for (let start = day("2026-12-07"); start < day("2026-12-21"); start++) {
                // Walked one day at a time, the slow way.
                let at = start;
                for (let k = 1; k <= 9; k++) {
                    do at += 1;
                    while (!isWorkingDay(at, days));
                    expect(calendar.add(start, k)).toBe(at);
                    expect(calendar.spare(start, at)).toBe(k);
                }
                let back = start;
                for (let k = 1; k <= 9; k++) {
                    do back -= 1;
                    while (!isWorkingDay(back, days));
                    expect(calendar.add(start, -k)).toBe(back);
                }
            }
        }
    });
});

describe("a Monday-to-Friday project with a Saturday due date", () => {
    it("keeps the date and counts to the end of it", () => {
        const schedule = computeSchedule(
            graph("2026-12-12", [row(2, { dueDate: "2026-12-12" as never })]),
            FRIDAY
        );
        const task = schedule.byId.get(2)!;
        expect(task.end).toBe("2026-12-12");
        expect(task.late).toBe(false);
        expect(task.spareDays).toBe(0);
        expect(schedule.target).toBe("2026-12-12");
        expect(scheduleHeadline(schedule).kind).toBe("onTarget");
    });

    it("is not late on the Saturday, and is on the Sunday", () => {
        const g = graph(null, [row(2, { dueDate: "2026-12-12" as never })]);
        expect(computeSchedule(g, "2026-12-12").byId.get(2)!.late).toBe(false);
        const sunday = computeSchedule(g, "2026-12-13").byId.get(2)!;
        expect(sunday.late).toBe(true);
        expect(sunday.spareDays).toBeLessThan(0);
    });

    it("says over, not 0, when Saturday is past a Friday target", () => {
        const schedule = computeSchedule(
            graph(FRIDAY, [row(2, { dueDate: "2026-12-12" as never })]),
            "2026-12-07"
        );
        expect(schedule.byId.get(2)!.spareDays).toBe(-1);
        expect(scheduleHeadline(schedule)).toMatchObject({ kind: "after", days: 1, over: 1 });
        expect(spareDaysOf({ verdict: "miss", due: FRIDAY, finish: "2026-12-12" })).toBe(-1);
    });

    it("ends what blocks a Saturday task early enough for its day of work", () => {
        const schedule = computeSchedule(
            graph(null, [row(2), row(3, { dueDate: "2026-12-12" as never })], undefined, [[2, 3]]),
            "2026-12-07"
        );
        // Task 3 does its day on Friday, so task 2 must be done by Thursday.
        expect(schedule.byId.get(2)!.latestEnd).toBe("2026-12-10");
    });
});

describe("a seven-day project", () => {
    it("counts Saturday and Sunday in estimates and spare days", () => {
        const schedule = computeSchedule(
            graph("2026-12-14", [row(2, { effortLevel: "High" as never })], ALL_WEEK),
            FRIDAY
        );
        const task = schedule.byId.get(2)!;
        expect(task.end).toBe("2026-12-13");
        expect(task.spareDays).toBe(1);
        expect(workSpan(task, schedule.workingDays)).toEqual([day(FRIDAY), day("2026-12-13")]);
        // The same work on Monday to Friday runs into Tuesday: one day over.
        const weekdays = computeSchedule(
            graph("2026-12-14", [row(2, { effortLevel: "High" as never })]),
            FRIDAY
        );
        expect(weekdays.byId.get(2)!.end).toBe("2026-12-15");
        expect(weekdays.byId.get(2)!.spareDays).toBe(-1);
    });

    it("keeps its days while a dot is moved", () => {
        const g = graph("2026-12-14", [row(2, { dueDate: FRIDAY as never })], ALL_WEEK);
        const moved = previewSchedule(g, computeSchedule(g, "2026-12-07"), 2, "2026-12-13");
        expect(moved.byId.get(2)!.end).toBe("2026-12-13");
        expect(moved.byId.get(2)!.spareDays).toBe(1);
    });

    it("reaches a milestone's verdict", () => {
        const milestone = row(1, { dueDate: "2026-12-13" as never, effortLevel: null as never });
        const tasks = [row(2, { effortLevel: "High" as never })];
        const standing = (days?: number[]) =>
            milestoneStanding(milestone, tasks, [], FRIDAY, null, days);
        expect(standing(ALL_WEEK).verdict).toBe("ok");
        expect(standing().verdict).toBe("miss");
    });
});

describe("a weekend-only project", () => {
    it("works Saturday and Sunday and skips the week", () => {
        const schedule = computeSchedule(
            graph("2026-12-19", [row(2, { effortLevel: "High" as never })], WEEKEND_ONLY),
            FRIDAY
        );
        const task = schedule.byId.get(2)!;
        // Three days of work: Saturday, Sunday, then the next Saturday.
        expect(task.end).toBe("2026-12-19");
        expect(task.spareDays).toBe(0);
        expect(workStartDay(day("2026-12-19"), 3, day(FRIDAY), WEEKEND_ONLY)).toBe(
            day("2026-12-12")
        );
    });

    it("counts a weekday due date to the end of that day", () => {
        const schedule = computeSchedule(
            graph("2026-12-16", [row(2, { effortLevel: "High" as never })], WEEKEND_ONLY),
            FRIDAY
        );
        // It can finish on the 19th at the earliest, past Wednesday the 16th.
        expect(schedule.byId.get(2)!.spareDays).toBe(-1);
    });
});
