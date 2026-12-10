import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    buildCardMatcher,
    CardFacet,
    DEFAULT_PM_FILTER_STATE,
    emptyCustomFilter,
    filterCards,
    firstUnreadInView,
    isNarrowing,
    PM_PRESETS,
    PmCustomFilter,
    PmFilterState,
    PmPreset,
    presetFilter,
    readStoredState,
    sameCustomFilter,
    sanitizeState,
    selectionOf,
    stateKey,
    stateOfFilter,
    writeStoredState,
} from "../features/chat/utils/pmCardFilter";
import { statusPick } from "../features/tasks/utils/statusFilter";
import type { ProjectStatusDef } from "../types/tasks";

/** The project chat's card filter, as logic (MIP-3053). */

const TODAY = new Date(2026, 11, 10).getTime();

const facet = (over: Partial<CardFacet> = {}): CardFacet => ({
    taskId: 1,
    isMilestone: false,
    status: "Open",
    customStatusId: null,
    effectiveStatus: "Open",
    priority: "Normal",
    effortLevel: null,
    tags: [],
    milestoneId: null,
    sprintId: null,
    assigneeIds: [],
    dueDate: null,
    mine: [],
    ...over,
});

const facts = (...list: CardFacet[]) => new Map(list.map((f) => [f.taskId, f]));
const preset = (p: PmPreset): PmFilterState => ({ kind: "preset", preset: p });
const custom = (over: Partial<PmCustomFilter>): PmFilterState => ({
    kind: "custom",
    filter: { ...emptyCustomFilter(), ...over },
});
const matcher = (
    state: PmFilterState,
    list: CardFacet[],
    rows: readonly ProjectStatusDef[] = []
) => buildCardMatcher(state, facts(...list), rows, TODAY);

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

describe("presets", () => {
    it("All tasks narrows nothing, the other three do", () => {
        expect(isNarrowing(preset("all"))).toBe(false);
        expect(isNarrowing(preset("mine"))).toBe(true);
        expect(isNarrowing(preset("open"))).toBe(true);
        expect(isNarrowing(preset("mineOpen"))).toBe(true);
        expect(isNarrowing(DEFAULT_PM_FILTER_STATE)).toBe(false);
    });

    it("Open tasks keeps the four unfinished statuses, and not Closed, Rejected or Deleted", () => {
        expect(presetFilter("open").status).toEqual(["Open", "WIP", "Blocked", "Pending"]);
    });

    it("each preset is the custom filter it stands for, and a custom filter equal to one is that preset", () => {
        for (const p of PM_PRESETS) {
            expect(stateOfFilter(presetFilter(p))).toEqual(preset(p));
        }
    });

    it("an empty Customize is All tasks", () => {
        expect(stateOfFilter(emptyCustomFilter())).toEqual(preset("all"));
        expect(isNarrowing(custom({}))).toBe(false);
    });

    it("a custom filter that is not a preset stays custom", () => {
        const filter = { ...presetFilter("mine"), priorities: ["High"] };
        expect(stateOfFilter(filter)).toEqual({ kind: "custom", filter });
    });

    it("the roles only matter while the filter is about the viewer", () => {
        const a = { ...emptyCustomFilter(), roles: ["assignee" as const] };
        expect(sameCustomFilter(a, emptyCustomFilter())).toBe(true);
        const mineA = { ...a, involvement: "me" as const };
        const mineAll = { ...emptyCustomFilter(), involvement: "me" as const };
        expect(sameCustomFilter(mineA, mineAll)).toBe(false);
    });

    it("the key differs between states, and is stable for one", () => {
        expect(stateKey(preset("mine"))).toBe(stateKey(preset("mine")));
        expect(stateKey(preset("mine"))).not.toBe(stateKey(preset("open")));
        expect(stateKey(custom({ tags: ["a"] }))).not.toBe(stateKey(custom({ tags: ["b"] })));
    });
});

describe("selectionOf", () => {
    it("an empty filter is All in every dimension", () => {
        const s = selectionOf(emptyCustomFilter());
        expect(s.status.map((f) => f.label)).toEqual(["All"]);
        expect(s.tags.map((f) => f.label)).toEqual(["All"]);
        expect(s.priorities.map((f) => f.label)).toEqual(["All"]);
        expect(s.effortLevels.map((f) => f.label)).toEqual(["All"]);
        expect(s.sprintKeys).toEqual(["all"]);
        expect(s.milestoneKeys).toEqual(["all"]);
        expect(s.memberKeys).toEqual(["__all__"]);
    });

    it("turns the stored identities into the table's selection", () => {
        const s = selectionOf({
            ...emptyCustomFilter(),
            status: ["Open", "Expired"],
            statusIds: [7],
            priorities: ["High"],
            tags: ["ui"],
            sprintKeys: [3, "none"],
            milestoneKeys: [10],
            memberKeys: ["u1"],
        });
        expect(s.status.map((f) => f.label)).toEqual(["Open", "Expired", "st:7"]);
        expect(s.priorities.map((f) => f.label)).toEqual(["High"]);
        expect(s.tags.map((f) => f.label)).toEqual(["ui"]);
        expect(s.sprintKeys).toEqual([3, "none"]);
    });

    it("ignores a label the table does not know", () => {
        const s = selectionOf({ ...emptyCustomFilter(), status: ["Nonsense"], priorities: ["x"] });
        expect(s.status.map((f) => f.label)).toEqual(["All"]);
        expect(s.priorities.map((f) => f.label)).toEqual(["All"]);
    });
});

describe("the matcher", () => {
    it("All tasks shows everything, a message with no task included", () => {
        const m = matcher(preset("all"), [facet({ taskId: 1, status: "Closed" })]);
        expect(m(1)).toBe(true);
        expect(m(999)).toBe(true);
        expect(m(null)).toBe(true);
    });

    it("a message with no task is shown only while nothing is filtered", () => {
        expect(matcher(preset("mine"), [])(null)).toBe(false);
        expect(matcher(preset("open"), [])(undefined)).toBe(false);
    });

    it("a card whose task it has no facts for is shown: it hides only what it knows to be unwanted", () => {
        const m = matcher(preset("mine"), [facet({ taskId: 1 })]);
        expect(m(1)).toBe(false); // known, not mine
        expect(m(2)).toBe(true); // unknown
    });

    describe("My tasks", () => {
        it("keeps a task the viewer holds by any role, and drops one they do not", () => {
            const list = [
                facet({ taskId: 1, mine: ["assignee"] }),
                facet({ taskId: 2, mine: ["mentioned"] }),
                facet({ taskId: 3, mine: [] }),
                facet({ taskId: 4, mine: ["commenter", "collaborator"] }),
            ];
            const m = matcher(preset("mine"), list);
            expect([1, 2, 3, 4].map((id) => m(id))).toEqual([true, true, false, true]);
        });

        it("keeps a closed task too: mine is about the person, not the status", () => {
            const m = matcher(preset("mine"), [
                facet({
                    taskId: 1,
                    status: "Closed",
                    effectiveStatus: "Closed",
                    mine: ["reporter"],
                }),
            ]);
            expect(m(1)).toBe(true);
        });
    });

    describe("Open tasks", () => {
        it("keeps the unfinished statuses, and drops Closed, Rejected and Deleted", () => {
            const list = [
                "Open",
                "WIP",
                "Blocked",
                "Pending",
                "Closed",
                "Rejected",
                "Deleted",
            ].map((status, i) => facet({ taskId: i + 1, status, effectiveStatus: status }));
            const m = matcher(preset("open"), list);
            expect(list.map((f) => m(f.taskId))).toEqual([
                true,
                true,
                true,
                true,
                false,
                false,
                false,
            ]);
        });

        it("reads a task under a closed parent as closed, whatever its own status says", () => {
            const m = matcher(preset("open"), [
                facet({ taskId: 1, status: "Open", effectiveStatus: "Closed" }),
            ]);
            expect(m(1)).toBe(false);
        });

        it("a project's own status counts by its category", () => {
            const m = matcher(preset("open"), [
                facet({ taskId: 1, status: "Open", effectiveStatus: "Open", customStatusId: 7 }),
            ]);
            expect(m(1)).toBe(true);
        });
    });

    describe("My open tasks", () => {
        it("needs both", () => {
            const m = matcher(preset("mineOpen"), [
                facet({ taskId: 1, mine: ["assignee"], effectiveStatus: "WIP" }),
                facet({ taskId: 2, mine: ["assignee"], effectiveStatus: "Closed" }),
                facet({ taskId: 3, mine: [], effectiveStatus: "WIP" }),
            ]);
            expect([1, 2, 3].map((id) => m(id))).toEqual([true, false, false]);
        });
    });

    describe("Customize", () => {
        it("only the roles ticked make a task mine", () => {
            const m = matcher(custom({ involvement: "me", roles: ["reporter"] }), [
                facet({ taskId: 1, mine: ["assignee"] }),
                facet({ taskId: 2, mine: ["assignee", "reporter"] }),
            ]);
            expect(m(1)).toBe(false);
            expect(m(2)).toBe(true);
        });

        it("everyone's tasks ignore the roles", () => {
            const m = matcher(custom({ involvement: "anyone", priorities: ["High"] }), [
                facet({ taskId: 1, priority: "High", mine: [] }),
            ]);
            expect(m(1)).toBe(true);
        });

        it("a status picked by id matches that project status, not another of its category", () => {
            const rows = [
                projectStatus({ statusId: 1, category: "Open", isDefault: true }),
                projectStatus({ statusId: 7, category: "Open" }),
            ];
            const m = matcher(
                custom({ statusIds: [7] }),
                [
                    facet({ taskId: 1, customStatusId: 7 }),
                    facet({ taskId: 2, customStatusId: 1 }),
                    facet({ taskId: 3, customStatusId: null }),
                ],
                rows
            );
            expect([1, 2, 3].map((id) => m(id))).toEqual([true, false, false]);
        });

        it("Expired keeps tasks past their due day, and not one due today", () => {
            const m = matcher(custom({ status: ["Expired"] }), [
                facet({ taskId: 1, dueDate: "2026-12-09" }),
                facet({ taskId: 2, dueDate: "2026-12-10" }),
                facet({ taskId: 3, dueDate: null }),
            ]);
            expect([1, 2, 3].map((id) => m(id))).toEqual([true, false, false]);
        });

        it("priority and tags", () => {
            const m = matcher(custom({ priorities: ["High", "Critical"], tags: ["ui"] }), [
                facet({ taskId: 1, priority: "High", tags: ["ui", "x"] }),
                facet({ taskId: 2, priority: "High", tags: ["x"] }),
                facet({ taskId: 3, priority: "Low", tags: ["ui"] }),
                facet({ taskId: 4, priority: "Critical", tags: [] }),
            ]);
            expect([1, 2, 3, 4].map((id) => m(id))).toEqual([true, false, false, false]);
        });

        it("milestone and sprint, with the 'none' choice", () => {
            const m = matcher(custom({ milestoneKeys: [10, "none"], sprintKeys: [3] }), [
                facet({ taskId: 1, milestoneId: 10, sprintId: 3 }),
                facet({ taskId: 2, milestoneId: null, sprintId: 3 }),
                facet({ taskId: 3, milestoneId: 11, sprintId: 3 }),
                facet({ taskId: 4, milestoneId: 10, sprintId: 4 }),
            ]);
            expect([1, 2, 3, 4].map((id) => m(id))).toEqual([true, true, false, false]);
        });

        it("assignee: a milestone counts for any of its assignees, and 'unassigned' is a choice", () => {
            const list = [
                facet({ taskId: 1, assigneeIds: ["u1"] }),
                facet({ taskId: 2, isMilestone: true, assigneeIds: ["u2", "u1"] }),
                facet({ taskId: 3, assigneeIds: ["u2"] }),
                facet({ taskId: 4, assigneeIds: [] }),
            ];
            const one = matcher(custom({ memberKeys: ["u1"] }), list);
            expect([1, 2, 3, 4].map((id) => one(id))).toEqual([true, true, false, false]);
            const orNone = matcher(custom({ memberKeys: ["u1", "__none__"] }), list);
            expect([1, 2, 3, 4].map((id) => orNone(id))).toEqual([true, true, false, true]);
        });

        it("every group has to agree", () => {
            const m = matcher(
                custom({
                    involvement: "me",
                    status: ["WIP"],
                    priorities: ["High"],
                    memberKeys: ["u1"],
                }),
                [
                    facet({
                        taskId: 1,
                        effectiveStatus: "WIP",
                        priority: "High",
                        assigneeIds: ["u1"],
                        mine: ["assignee"],
                    }),
                    facet({
                        taskId: 2,
                        effectiveStatus: "WIP",
                        priority: "High",
                        assigneeIds: ["u1"],
                        mine: [],
                    }),
                    facet({
                        taskId: 3,
                        effectiveStatus: "Open",
                        priority: "High",
                        assigneeIds: ["u1"],
                        mine: ["assignee"],
                    }),
                ]
            );
            expect([1, 2, 3].map((id) => m(id))).toEqual([true, false, false]);
        });
    });
});

describe("filterCards", () => {
    const cards = [{ taskId: 1 }, { taskId: 2 }, { taskId: null }, { taskId: 3 }];

    it("keeps the cards that pass, in order", () => {
        expect(filterCards(cards, (id) => id !== 2)).toEqual([
            { taskId: 1 },
            { taskId: null },
            { taskId: 3 },
        ]);
    });

    it("returns the SAME array when nothing is dropped, so nothing downstream re-renders", () => {
        expect(filterCards(cards, () => true)).toBe(cards);
    });
});

describe("firstUnreadInView", () => {
    const full = ["a", "b", "c", "d", "e"].map((id) => ({ messageIdWithChatId: id }));
    const only = (...ids: string[]) => full.filter((m) => ids.includes(m.messageIdWithChatId));

    it("is the full index when nothing is filtered", () => {
        expect(firstUnreadInView(full, full, 2)).toBe(2);
        expect(firstUnreadInView(full, full, null)).toBeNull();
    });

    it("is the first card still shown at or after it", () => {
        const view = only("a", "d", "e");
        expect(firstUnreadInView(full, view, 1)).toBe(1); // b is hidden: d is the next shown
        expect(firstUnreadInView(full, view, 3)).toBe(1); // d itself
        expect(firstUnreadInView(full, view, 0)).toBe(0);
    });

    it("is null (land at the bottom) when every card from there on is hidden", () => {
        expect(firstUnreadInView(full, only("a", "b"), 3)).toBeNull();
        expect(firstUnreadInView(full, [], 0)).toBeNull();
    });

    it("never lands on a card BEFORE the first unread", () => {
        expect(firstUnreadInView(full, only("a", "c"), 3)).toBeNull();
    });
});

describe("remembering the choice", () => {
    beforeEach(() => window.localStorage.clear());
    afterEach(() => vi.restoreAllMocks());

    it("is All tasks when nothing is stored", () => {
        expect(readStoredState(7)).toEqual(DEFAULT_PM_FILTER_STATE);
    });

    it("round-trips a preset and a custom filter, per project", () => {
        writeStoredState(7, preset("mine"));
        const filter: PmCustomFilter = {
            ...presetFilter("open"),
            priorities: ["High"],
            tags: ["ui"],
            statusIds: [4],
            sprintKeys: [3, "none"],
            milestoneKeys: [10],
            memberKeys: ["u1", "__none__"],
        };
        writeStoredState(8, { kind: "custom", filter });
        expect(readStoredState(7)).toEqual(preset("mine"));
        expect(readStoredState(8)).toEqual({ kind: "custom", filter });
        expect(readStoredState(9)).toEqual(DEFAULT_PM_FILTER_STATE);
    });

    it("storing All tasks stores nothing", () => {
        writeStoredState(7, preset("mine"));
        writeStoredState(7, preset("all"));
        expect(window.localStorage.length).toBe(0);
    });

    it("does not fail when the storage cannot be read or written", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        expect(readStoredState(7)).toEqual(DEFAULT_PM_FILTER_STATE);
        expect(() => writeStoredState(7, preset("mine"))).not.toThrow();
    });

    it("reads garbage as All tasks", () => {
        for (const text of ["", "not json", "null", "[]", '"mine"', "{}", '{"kind":"preset"}']) {
            window.localStorage.setItem("genos:pmCardFilter:v1:7", text);
            expect(readStoredState(7), text).toEqual(DEFAULT_PM_FILTER_STATE);
        }
        expect(sanitizeState({ kind: "preset", preset: "nonsense" })).toEqual(
            DEFAULT_PM_FILTER_STATE
        );
        expect(sanitizeState({ kind: "custom" })).toEqual(DEFAULT_PM_FILTER_STATE);
    });

    it("drops what it does not know and keeps what it does", () => {
        const got = sanitizeState({
            kind: "custom",
            filter: {
                involvement: "me",
                roles: ["assignee", "wizard"],
                status: ["Open", "All", "Nonsense"],
                statusIds: [3, -1, 2.5, "x"],
                priorities: ["High", "All", "Huge"],
                tags: ["ui", 4],
                sprintKeys: [3, "none", "all", "x", 1.5],
                milestoneKeys: [],
                memberKeys: ["u1", "__all__", 7],
            },
        });
        expect(got).toEqual({
            kind: "custom",
            filter: {
                involvement: "me",
                roles: ["assignee"],
                status: ["Open"],
                statusIds: [3],
                priorities: ["High"],
                tags: ["ui"],
                sprintKeys: [3, "none"],
                milestoneKeys: [],
                memberKeys: ["u1"],
            },
        });
    });

    it("a custom filter that has lost every role gets them all back, rather than matching nothing", () => {
        const got = sanitizeState({
            kind: "custom",
            filter: { involvement: "me", roles: ["wizard"] },
        });
        expect(got).toEqual(preset("mine"));
    });

    it("statusPick identities survive the round trip", () => {
        const state = custom({ statusIds: [4, 9] });
        writeStoredState(7, state);
        expect(readStoredState(7)).toEqual(state);
        expect(selectionOf(filterOf(readStoredState(7))).status.map((f) => f.label)).toEqual(
            [statusPick(4), statusPick(9)].map((f) => f.label)
        );
    });
});

const filterOf = (state: PmFilterState): PmCustomFilter =>
    state.kind === "custom" ? state.filter : presetFilter(state.preset);
