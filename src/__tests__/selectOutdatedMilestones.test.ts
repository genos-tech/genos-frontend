/**
 * `selectOutdatedMilestones` / `getOutdatedMilestoneIds` — the "past
 * milestones" set: Closed milestones tied to an ENDED (completed/archived)
 * sprint. This set is hidden from the board/table + member filter and shown
 * only in the sidebar's "Past milestones" folder, so its boundaries matter:
 * an Open milestone in an old sprint is NOT outdated (still work to do), a
 * recently-Closed milestone in an active sprint is NOT outdated, and Deleted
 * milestones are deliberately excluded (they'd otherwise silently hide tasks).
 */

import { describe, expect, it } from "vitest";

import type { Milestone, Sprint } from "../features/tasks/sprint-milestone/types";
import {
    getOutdatedMilestoneIds,
    groupMilestonesByYearAndSprint,
    MILESTONE_SPRINT_UNKNOWN,
    MILESTONE_YEAR_UNKNOWN,
    selectOutdatedMilestones,
    selectSidebarLiveMilestones,
    selectSidebarPastMilestones,
    selectVisibleMilestones,
} from "../features/tasks/sprint-milestone/utils/sortMilestones";

const sprint = (sprintId: number, status: Sprint["status"], isDeleted = false): Sprint =>
    ({ sprintId, status, isDeleted }) as unknown as Sprint;

const datedSprint = (
    sprintId: number,
    name: string,
    endDate: string,
    status: Sprint["status"] = "archived"
): Sprint => ({ sprintId, name, endDate, status, isDeleted: false }) as unknown as Sprint;

const milestone = (
    milestoneId: number,
    status: string,
    sprintId: number | null,
    over: Partial<Milestone> = {}
): Milestone =>
    ({
        milestoneId,
        title: `M${milestoneId}`,
        status,
        sprintId,
        isDeleted: false,
        dueDate: null,
        assignees: [],
        ...over,
    }) as unknown as Milestone;

// Sprint 1 = archived (ended), Sprint 2 = active (ongoing).
const SPRINTS = [sprint(1, "archived"), sprint(2, "active"), sprint(3, "completed")];

describe("selectOutdatedMilestones", () => {
    it("includes a Closed milestone in an ended sprint", () => {
        const out = selectOutdatedMilestones([milestone(10, "Closed", 1)], SPRINTS);
        expect(out.map((m) => m.milestoneId)).toEqual([10]);
    });

    it("includes Closed milestones from BOTH completed and archived sprints", () => {
        const out = selectOutdatedMilestones(
            [milestone(10, "Closed", 1), milestone(11, "Closed", 3)],
            SPRINTS
        );
        expect(out.map((m) => m.milestoneId).sort()).toEqual([10, 11]);
    });

    it("excludes a Closed milestone in an ACTIVE sprint (recently done, still relevant)", () => {
        expect(selectOutdatedMilestones([milestone(20, "Closed", 2)], SPRINTS)).toEqual([]);
    });

    it("excludes an OPEN milestone even in an ended sprint (still work to do)", () => {
        expect(selectOutdatedMilestones([milestone(30, "Open", 1)], SPRINTS)).toEqual([]);
        expect(selectOutdatedMilestones([milestone(31, "WIP", 1)], SPRINTS)).toEqual([]);
    });

    it("excludes a Closed milestone with NO sprint", () => {
        expect(selectOutdatedMilestones([milestone(40, "Closed", null)], SPRINTS)).toEqual([]);
    });

    it("excludes Deleted / soft-deleted milestones (they'd hide tasks with no way back)", () => {
        expect(selectOutdatedMilestones([milestone(50, "Deleted", 1)], SPRINTS)).toEqual([]);
        expect(
            selectOutdatedMilestones([milestone(51, "Closed", 1, { isDeleted: true })], SPRINTS)
        ).toEqual([]);
    });

    it("ignores a Closed milestone whose sprint is itself deleted (not 'ended')", () => {
        const out = selectOutdatedMilestones(
            [milestone(60, "Closed", 9)],
            [sprint(9, "archived", true)]
        );
        expect(out).toEqual([]);
    });
});

describe("getOutdatedMilestoneIds", () => {
    it("returns the ids of exactly the outdated milestones", () => {
        const ids = getOutdatedMilestoneIds(
            [
                milestone(10, "Closed", 1), // outdated
                milestone(20, "Closed", 2), // active sprint → not
                milestone(30, "Open", 1), // open → not
            ],
            SPRINTS
        );
        expect([...ids].sort()).toEqual([10]);
    });
});

describe("groupMilestonesByYearAndSprint", () => {
    // Sprint A/B end in 2026, Sprint C in 2025.
    const DATED_SPRINTS = [
        datedSprint(1, "Sprint A", "2026-03-31"),
        datedSprint(2, "Sprint B", "2026-06-30"),
        datedSprint(3, "Sprint C", "2025-09-30", "completed"),
    ];

    it("builds a year → sprint → milestone tree, newest year and sprint first", () => {
        const groups = groupMilestonesByYearAndSprint(
            [
                milestone(100, "Closed", 2), // 2026 / Sprint B
                milestone(101, "Closed", 1), // 2026 / Sprint A
                milestone(102, "Closed", 2), // 2026 / Sprint B
                milestone(103, "Closed", 3), // 2025 / Sprint C
            ],
            DATED_SPRINTS
        );

        expect(groups.map((g) => g.year)).toEqual(["2026", "2025"]);

        const y2026 = groups[0];
        // Within a year, sprints order by end date descending (B ends after A).
        expect(y2026.sprints.map((s) => s.sprintName)).toEqual(["Sprint B", "Sprint A"]);
        // Milestones keep their incoming order within a sprint bucket.
        expect(y2026.sprints[0].milestones.map((m) => m.milestoneId)).toEqual([100, 102]);
        expect(y2026.sprints[1].milestones.map((m) => m.milestoneId)).toEqual([101]);

        const y2025 = groups[1];
        expect(y2025.sprints).toHaveLength(1);
        expect(y2025.sprints[0].milestones.map((m) => m.milestoneId)).toEqual([103]);
    });

    it("falls back to the milestone's own due date when it has no sprint", () => {
        const groups = groupMilestonesByYearAndSprint(
            [milestone(200, "Closed", null, { dueDate: "2024-01-15" })],
            DATED_SPRINTS
        );
        expect(groups.map((g) => g.year)).toEqual(["2024"]);
        expect(groups[0].sprints[0].sprintId).toBeNull();
        expect(groups[0].sprints[0].sprintName).toBe(MILESTONE_SPRINT_UNKNOWN);
    });

    it("puts undatable milestones in a trailing '—' bucket", () => {
        const groups = groupMilestonesByYearAndSprint(
            [
                milestone(300, "Closed", null), // no sprint, no due date → unknown
                milestone(301, "Closed", 2), // 2026
            ],
            DATED_SPRINTS
        );
        expect(groups.map((g) => g.year)).toEqual(["2026", MILESTONE_YEAR_UNKNOWN]);
    });
});

describe("sidebar milestone lists (Closed + no sprint -> Past milestones)", () => {
    const ids = (ms: Milestone[]) => ms.map((m) => m.milestoneId);

    it("moves a Closed no-sprint milestone from the live list to Past", () => {
        const ms = [milestone(10, "Closed", null), milestone(11, "Open", null)];
        expect(ids(selectSidebarLiveMilestones(ms, SPRINTS))).toEqual([11]);
        expect(ids(selectSidebarPastMilestones(ms, SPRINTS))).toEqual([10]);
    });

    it("keeps an Open / WIP no-sprint milestone live", () => {
        const ms = [milestone(10, "Open", null), milestone(11, "WIP", null)];
        expect(ids(selectSidebarLiveMilestones(ms, SPRINTS)).sort()).toEqual([10, 11]);
        expect(selectSidebarPastMilestones(ms, SPRINTS)).toEqual([]);
    });

    it("keeps a Closed milestone in a live sprint on the live list", () => {
        const ms = [milestone(10, "Closed", 2)];
        expect(ids(selectSidebarLiveMilestones(ms, SPRINTS))).toEqual([10]);
        expect(selectSidebarPastMilestones(ms, SPRINTS)).toEqual([]);
    });

    it("keeps a Closed milestone in an ended sprint in Past (as before), merged and sorted", () => {
        const ms = [
            milestone(10, "Closed", 1, { title: "B" }),
            milestone(11, "Closed", null, { title: "A" }),
        ];
        expect(ids(selectSidebarPastMilestones(ms, SPRINTS))).toEqual([11, 10]);
        expect(selectSidebarLiveMilestones(ms, SPRINTS)).toEqual([]);
    });

    it("never lists deleted Closed no-sprint milestones anywhere", () => {
        const ms = [milestone(10, "Closed", null, { isDeleted: true })];
        expect(selectSidebarLiveMilestones(ms, SPRINTS)).toEqual([]);
        expect(selectSidebarPastMilestones(ms, SPRINTS)).toEqual([]);
    });

    it("does NOT widen the shared selectors (filter/picker/dashboard and task hiding)", () => {
        const ms = [milestone(10, "Closed", null)];
        expect(ids(selectVisibleMilestones(ms, SPRINTS))).toEqual([10]);
        expect(selectOutdatedMilestones(ms, SPRINTS)).toEqual([]);
        expect(getOutdatedMilestoneIds(ms, SPRINTS).size).toBe(0);
    });

    it("lists a Rejected milestone in no sidebar list, in any sprint (MIP-3423)", () => {
        const ms = [
            milestone(10, "Rejected", null),
            milestone(11, "Rejected", 1),
            milestone(12, "Rejected", 2),
            milestone(13, "Open", 2),
        ];
        expect(ids(selectSidebarLiveMilestones(ms, SPRINTS, (id) => id === 10))).toEqual([13]);
        expect(selectSidebarPastMilestones(ms, SPRINTS, (id) => id === 11)).toEqual([]);
    });

    it("brings a Rejected milestone back, starred first, once it has another status", () => {
        const fav = (id: number) => id === 10;
        const back = [milestone(10, "Open", null), milestone(13, "Open", 2)];
        expect(ids(selectSidebarLiveMilestones(back, SPRINTS, fav))).toEqual([10, 13]);
    });

    it("keeps Rejected milestones in the shared selectors (filter, picker, table, board)", () => {
        const ms = [milestone(10, "Rejected", null)];
        expect(ids(selectVisibleMilestones(ms, SPRINTS))).toEqual([10]);
        expect(getOutdatedMilestoneIds(ms, SPRINTS).size).toBe(0);
    });

    it("groups a no-sprint Past milestone under a null-sprint bucket in its due-date year", () => {
        const ms = [milestone(10, "Closed", null, { dueDate: "2026-03-01" })];
        const tree = groupMilestonesByYearAndSprint(
            selectSidebarPastMilestones(ms, SPRINTS),
            SPRINTS
        );
        expect(tree).toHaveLength(1);
        expect(tree[0].year).toBe("2026");
        expect(tree[0].sprints[0].sprintId).toBeNull();
    });
});

// MIP-1015: the API moves a milestone to "Blocked" by itself when a
// dependency blocks it. Blocked is ongoing work wherever it sits: never
// "past", never a reason to hide the milestone's tasks.
describe("Blocked milestones are ongoing", () => {
    const blocked = [
        milestone(60, "Blocked", null),
        milestone(61, "Blocked", 2), // active sprint
        milestone(62, "Blocked", 1), // archived sprint
        milestone(63, "Blocked", 3), // completed sprint
    ];
    const ids = (ms: Milestone[]) => ms.map((m) => m.milestoneId).sort((a, b) => a - b);

    it("are visible to the filter, picker and dashboard in every sprint state", () => {
        expect(ids(selectVisibleMilestones(blocked, SPRINTS))).toEqual([60, 61, 62, 63]);
    });

    it("stay on the sidebar's live list and never land in Past milestones", () => {
        expect(ids(selectSidebarLiveMilestones(blocked, SPRINTS))).toEqual([60, 61, 62, 63]);
        expect(selectSidebarPastMilestones(blocked, SPRINTS)).toEqual([]);
    });

    it("are never outdated, so their tasks are never hidden", () => {
        expect(selectOutdatedMilestones(blocked, SPRINTS)).toEqual([]);
        expect(getOutdatedMilestoneIds(blocked, SPRINTS).size).toBe(0);
    });
});
