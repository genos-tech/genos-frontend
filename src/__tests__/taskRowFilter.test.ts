import { describe, expect, it } from "vitest";

import {
    FilterProps,
    predefinedEffortLevelFilters,
    predefinedPriorityFilters,
    predefinedStatusFilters,
} from "../features/tasks/types/TaskTableTypes";
import { statusPick } from "../features/tasks/utils/statusFilter";
import {
    buildRowFilter,
    MEMBER_ALL,
    MEMBER_NONE,
    MILESTONE_ALL,
    MILESTONE_NONE,
    RowFacts,
    RowFilterSelection,
    SPRINT_ALL,
    SPRINT_NONE,
} from "../features/tasks/utils/taskRowFilter";
import type { ProjectStatusDef } from "../types/tasks";

/** The shared per-row task filter (MIP-3053): what the table and the project chat both ask. */

const status = (label: string): FilterProps =>
    predefinedStatusFilters.find((f) => f.label === label)!;
const priority = (label: string): FilterProps =>
    predefinedPriorityFilters.find((f) => f.label === label)!;
const effort = (label: string): FilterProps =>
    predefinedEffortLevelFilters.find((f) => f.label === label)!;
const tag = (label: string): FilterProps => ({
    label,
    filterModel: { items: [] },
    lightModeColor: "#000",
    darkModeColor: "#fff",
});

const NONE_NARROWED: RowFilterSelection = {
    status: [status("All")],
    tags: [tag("All")],
    priorities: [priority("All")],
    effortLevels: [effort("All")],
    sprintKeys: [SPRINT_ALL],
    milestoneKeys: [MILESTONE_ALL],
    memberKeys: [MEMBER_ALL],
};

const TODAY = new Date(2026, 11, 10).getTime(); // 2026-12-10, local midnight

const row = (over: Partial<RowFacts> = {}): RowFacts => ({
    effectiveStatus: "Open",
    assigneeIds: [],
    ...over,
});

const filter = (over: Partial<RowFilterSelection> = {}, rows: ProjectStatusDef[] = []) =>
    buildRowFilter({ ...NONE_NARROWED, ...over }, rows, TODAY);

const projectStatus = (over: Partial<ProjectStatusDef>): ProjectStatusDef => ({
    statusId: 1,
    name: "Ready",
    category: "Open",
    builtinKey: null,
    color: "",
    sortOrder: 0,
    isDefault: false,
    isArchived: false,
    canTurnOff: true,
    canDelete: true,
    ...over,
});

describe("buildRowFilter: nothing narrowed", () => {
    it("lets every row through, whatever it holds", () => {
        const f = filter();
        expect(f.all(row())).toBe(true);
        expect(
            f.all(
                row({
                    effectiveStatus: "Deleted",
                    priority: "Critical",
                    concatTags: "/a/",
                    sprintId: 4,
                    milestoneId: 9,
                    assigneeIds: ["u1", "u2"],
                    dueDate: "2020-01-01",
                })
            )
        ).toBe(true);
    });

    it("reports no dimension as active", () => {
        const f = filter();
        expect(f.milestoneFilterActive).toBe(false);
        expect(f.memberFilterActive).toBe(false);
        expect(f.milestoneIdSet.size).toBe(0);
    });
});

describe("status", () => {
    it("matches the categories picked, as a union", () => {
        const f = filter({ status: [status("Open"), status("WIP")] });
        expect(f.status("Open", null)).toBe(true);
        expect(f.status("WIP", null)).toBe(true);
        expect(f.status("Closed", null)).toBe(false);
        expect(f.status("Blocked", null)).toBe(false);
    });

    it("an All among the picks narrows nothing", () => {
        const f = filter({ status: [status("All"), status("Open")] });
        expect(f.status("Closed", null)).toBe(true);
    });

    it("matches a project status by id, and its category by name, as a union", () => {
        const rows = [
            projectStatus({ statusId: 1, category: "Open", isDefault: true }),
            projectStatus({ statusId: 7, name: "Ready", category: "Open" }),
        ];
        const f = filter({ status: [statusPick(7)] }, rows);
        expect(f.status("Open", 7)).toBe(true);
        expect(f.status("Open", 1)).toBe(false);
        expect(f.status("Open", null)).toBe(false); // the default row, not the picked one
        const both = filter({ status: [statusPick(7), status("WIP")] }, rows);
        expect(both.status("WIP", null)).toBe(true);
        expect(both.status("Open", 7)).toBe(true);
    });

    it("narrows nothing by a picked project status until the statuses are loaded", () => {
        const f = filter({ status: [statusPick(7)] }, []);
        expect(f.status("Closed", null)).toBe(true);
    });

    it("Expired alone narrows by due date, not by status", () => {
        const f = filter({ status: [status("Expired")] });
        expect(f.status("Closed", null)).toBe(true);
        expect(f.expired("2026-12-09")).toBe(true);
        expect(f.expired("2026-12-10")).toBe(false); // due today is not expired (MIP-1816)
        expect(f.expired("2026-12-11")).toBe(false);
        expect(f.expired(null)).toBe(false);
        expect(f.expired(undefined)).toBe(false);
    });

    it("Expired with a status needs both", () => {
        const f = filter({ status: [status("Open"), status("Expired")] });
        expect(f.all(row({ effectiveStatus: "Open", dueDate: "2026-12-01" }))).toBe(true);
        expect(f.all(row({ effectiveStatus: "Open", dueDate: "2026-12-20" }))).toBe(false);
        expect(f.all(row({ effectiveStatus: "WIP", dueDate: "2026-12-01" }))).toBe(false);
    });

    it("does not look at the due date unless Expired is picked", () => {
        expect(filter().expired(null)).toBe(true);
        expect(filter({ status: [status("Open")] }).expired(null)).toBe(true);
    });
});

describe("tags", () => {
    it("matches a row that holds any of the tags picked, by substring of /a/b/", () => {
        const f = filter({ tags: [tag("bugfix"), tag("ui")] });
        expect(f.tags("/bugfix/")).toBe(true);
        expect(f.tags("/frontend/ui/")).toBe(true);
        expect(f.tags("/frontend/")).toBe(false);
    });

    it("is a substring match, as the table's has always been", () => {
        expect(filter({ tags: [tag("fix")] }).tags("/bugfix/")).toBe(true);
    });

    it("a row with no tags fails a narrowed tag filter, and passes an open one", () => {
        expect(filter({ tags: [tag("ui")] }).tags(null)).toBe(false);
        expect(filter({ tags: [tag("ui")] }).tags("")).toBe(false);
        expect(filter().tags(null)).toBe(true);
    });

    it("an empty selection narrows nothing; All among others does not", () => {
        expect(filter({ tags: [] }).tags("/x/")).toBe(true);
        expect(filter({ tags: [tag("All"), tag("ui")] }).tags("/x/")).toBe(false);
    });
});

describe("priority and effort", () => {
    it("match the labels picked", () => {
        const f = filter({
            priorities: [priority("High"), priority("Critical")],
            effortLevels: [effort("Low")],
        });
        expect(f.priority("High")).toBe(true);
        expect(f.priority("Normal")).toBe(false);
        expect(f.effort("Low")).toBe(true);
        expect(f.effort("High")).toBe(false);
    });

    it("a row with none set matches only a selection that names none", () => {
        const f = filter({ priorities: [priority("High")] });
        expect(f.priority(null)).toBe(false);
        expect(f.priority(undefined)).toBe(false);
        expect(filter().priority(null)).toBe(true);
    });

    it("an EMPTY selection matches nothing (it is not All)", () => {
        expect(filter({ priorities: [] }).priority("High")).toBe(false);
        expect(filter({ effortLevels: [] }).effort("Low")).toBe(false);
    });
});

describe("sprint and milestone", () => {
    it("match the ids picked", () => {
        const f = filter({ sprintKeys: [3, 5], milestoneKeys: [10] });
        expect(f.sprint(3)).toBe(true);
        expect(f.sprint(4)).toBe(false);
        expect(f.milestone(10)).toBe(true);
        expect(f.milestone(11)).toBe(false);
        expect(f.milestoneFilterActive).toBe(true);
        expect([...f.milestoneIdSet]).toEqual([10]);
    });

    it("a row with none needs the none key", () => {
        expect(filter({ sprintKeys: [3] }).sprint(null)).toBe(false);
        expect(filter({ sprintKeys: [3, SPRINT_NONE] }).sprint(null)).toBe(true);
        expect(filter({ sprintKeys: [3, SPRINT_NONE] }).sprint(undefined)).toBe(true);
        expect(filter({ milestoneKeys: [MILESTONE_NONE] }).milestone(null)).toBe(true);
        expect(filter({ milestoneKeys: [MILESTONE_NONE] }).milestone(10)).toBe(false);
        expect(filter({ milestoneKeys: [10] }).milestone(null)).toBe(false);
    });

    it("a milestone id of 0 is an id, not a missing one", () => {
        expect(filter({ milestoneKeys: [0] }).milestone(0)).toBe(true);
        expect(filter({ sprintKeys: [0] }).sprint(0)).toBe(true);
    });
});

describe("member", () => {
    it("matches a row with any of its assignees picked", () => {
        const f = filter({ memberKeys: ["u1"] });
        expect(f.memberFilterActive).toBe(true);
        expect(f.member(["u1"])).toBe(true);
        expect(f.member(["u2", "u1"])).toBe(true);
        expect(f.member(["u2"])).toBe(false);
    });

    it("a row with no assignee needs the none key", () => {
        expect(filter({ memberKeys: ["u1"] }).member([])).toBe(false);
        expect(filter({ memberKeys: ["u1", MEMBER_NONE] }).member([])).toBe(true);
        expect(filter({ memberKeys: [MEMBER_NONE] }).member(["u1"])).toBe(false);
    });

    it("the sentinels are never taken for user ids", () => {
        const f = filter({ memberKeys: [MEMBER_ALL, "u1"] });
        expect(f.member([MEMBER_ALL])).toBe(false);
        expect(f.member(["u1"])).toBe(true);
    });
});

describe("all", () => {
    it("needs every dimension", () => {
        const f = filter({
            status: [status("Open")],
            priorities: [priority("High")],
            memberKeys: ["u1"],
        });
        const ok = row({ priority: "High", assigneeIds: ["u1"] });
        expect(f.all(ok)).toBe(true);
        expect(f.all({ ...ok, effectiveStatus: "Closed" })).toBe(false);
        expect(f.all({ ...ok, priority: "Low" })).toBe(false);
        expect(f.all({ ...ok, assigneeIds: ["u2"] })).toBe(false);
    });

    it("fails on any ONE dimension alone, whichever it is", () => {
        const f = filter({
            status: [status("Open"), status("Expired")],
            tags: [tag("ui")],
            priorities: [priority("High")],
            effortLevels: [effort("Low")],
            sprintKeys: [3],
            milestoneKeys: [10],
            memberKeys: ["u1"],
        });
        const ok: RowFacts = {
            effectiveStatus: "Open",
            dueDate: "2026-12-01",
            concatTags: "/ui/",
            priority: "High",
            effortLevel: "Low",
            sprintId: 3,
            milestoneId: 10,
            assigneeIds: ["u1"],
        };
        expect(f.all(ok)).toBe(true);
        const broken: Partial<RowFacts>[] = [
            { effectiveStatus: "Closed" },
            { dueDate: "2026-12-20" },
            { concatTags: "/frontend/" },
            { priority: "Low" },
            { effortLevel: "High" },
            { sprintId: 4 },
            { milestoneId: 11 },
            { assigneeIds: ["u2"] },
        ];
        for (const change of broken) {
            expect(f.all({ ...ok, ...change }), JSON.stringify(change)).toBe(false);
        }
    });
});
