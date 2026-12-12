/**
 * The Workload view (MIP-3133), "Who carries what": the numbers are the dashboard's "Team
 * Capacity" numbers for the same tasks, the sentence on top, the order of the tasks and the
 * explanations. Layout (narrow, right to left, light and dark) is checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildCapacityMap } from "../features/tasks/components/dashboard/taskHomeHelpers";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import { buildWorkload, UNASSIGNED } from "../features/tasks/diagram/views/workloadModel";
import WorkloadView from "../features/tasks/diagram/views/WorkloadView";
import { deriveEffectiveTasks } from "../features/tasks/utils/effectiveTasks";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card", () => ({ AssigneeAvatar: () => null }));

/** A Saturday. */
const TODAY = "2026-12-12";
const NAMES: Record<string, string> = { u1: "Aiko", u2: "Ben", u3: "Chloe" };

type Row = {
    id: number;
    who?: string | null;
    effort?: string | null;
    priority?: string;
    due?: string | null;
    status?: string;
};

const rowOf = (r: Row) => ({
    id: String(r.id),
    displayId: `ONB-${r.id}`,
    title: `Task ${r.id}`,
    status: r.status ?? "Open",
    priority: r.priority ?? "Normal",
    effortLevel: r.effort === undefined ? "Low" : r.effort,
    dueDate: r.due ?? null,
    startDate: null,
    assigneeId: r.who === undefined ? "u1" : r.who,
    assigneeName: r.who === null ? null : NAMES[r.who ?? "u1"],
    parentTaskId: "1",
    isMilestone: false,
});

const graphOf = (rows: Row[], rootDue: string | null = "2026-12-23"): TaskGraph => ({
    rootTaskId: 1,
    externalTasks: [],
    dependencyEdges: [],
    tasks: [
        {
            id: "1",
            displayId: "ONB-1",
            title: "Milestone",
            status: "Open",
            isMilestone: true,
            dueDate: rootDue,
            parentTaskId: null,
        },
        ...rows.map(rowOf),
    ] as unknown as TaskGraph["tasks"],
});

const TEAM: Row[] = [
    { id: 2, effort: "High", due: "2026-12-10", priority: "High" },
    { id: 3, effort: "Extensive", due: "2026-12-22" },
    { id: 4, effort: "Extensive" },
    { id: 5, who: "u2", effort: "Moderate", due: "2026-12-12" },
    { id: 6, who: "u3", effort: null, due: "2026-12-18" },
    { id: 7, who: null, effort: "Moderate" },
    // Done and dropped work: done counts in "of N", dropped counts nowhere.
    { id: 8, effort: "High", status: "Closed" },
    { id: 9, effort: "Extensive", status: "Rejected" },
    { id: 10, effort: "Extensive", status: "Deleted" },
];

describe("workload numbers", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
    });
    afterEach(() => vi.useRealTimers());

    it("are the dashboard's Team Capacity numbers for the same tasks", () => {
        const tasks = graphOf(TEAM).tasks as TaskTableProps[];
        // Exactly what `useTaskHomeData` runs for its capacity card.
        const dashboard = buildCapacityMap(
            deriveEffectiveTasks(new Map(tasks.map((t) => [String(t.id), t]))),
            "No one"
        );
        const view = buildWorkload(tasks, "No one");
        expect(view.people).toHaveLength(dashboard.size);
        for (const person of view.people) {
            const entry = dashboard.get(person.id);
            expect([person.points, person.count, person.buckets]).toEqual([
                entry?.total,
                entry?.count,
                entry?.buckets,
            ]);
            expect(person.tasks).toHaveLength(person.count);
            expect(person.tasks.reduce((a, t) => a + t.points, 0)).toBe(person.points);
        }
        // And written out, so a change to the shared scale shows here.
        expect(view.people.map((p) => [p.id, p.points, p.count])).toEqual([
            ["u1", 14, 3],
            ["u2", 3, 1],
            ["u3", 1, 1],
            [UNASSIGNED, 3, 1],
        ]);
        expect(view.people[0].buckets).toEqual({
            overdue: 4,
            today: 0,
            week: 0,
            later: 5,
            none: 5,
        });
        expect([view.openPoints, view.allPoints, view.persons]).toEqual([21, 25, 3]);
        expect(view.evenShare).toBe(6);
        expect([view.noEffort, view.noDue]).toEqual([1, 2]);
    });

    it("orders a person's tasks by Task Weight, highest first", () => {
        const view = buildWorkload(graphOf(TEAM).tasks as TaskTableProps[], "No one");
        expect(view.people[0].tasks.map((t) => [t.taskId, t.weight])).toEqual([
            [2, 20],
            [3, 9],
            [4, 3],
        ]);
    });

    it("says too much from 1.5 times an even share, and never with one person", () => {
        const flags = (rows: Row[]) =>
            buildWorkload(graphOf(rows).tasks as TaskTableProps[], "No one").people.map(
                (p) => p.tooMuch
            );
        // 8 and 2: an even share is 5, and 8 is over 1.5 times it.
        expect(
            flags([
                { id: 2, effort: "Extensive" },
                { id: 4, effort: "Moderate" },
                { id: 3, who: "u2", effort: "Low" },
            ])
        ).toEqual([true, false]);
        // 3 and 1: 1.5 times the share of 2, but one point more is no overload.
        expect(
            flags([
                { id: 2, effort: "Moderate" },
                { id: 3, who: "u2", effort: "Minimal" },
            ])
        ).toEqual([false, false]);
        // 4 and 3: nobody.
        expect(
            flags([
                { id: 2, effort: "High" },
                { id: 3, who: "u2", effort: "Moderate" },
            ])
        ).toEqual([false, false]);
        expect(flags([{ id: 2, effort: "Extensive" }])).toEqual([false]);
    });
});

describe("WorkloadView", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
    });
    afterEach(() => vi.useRealTimers());

    const mount = (graph: TaskGraph) => {
        const data = {
            graph,
            error: null,
            setError: vi.fn(),
            openPreview: vi.fn(),
        } as unknown as TaskGraphData;
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <WorkloadView data={data} schedule={computeSchedule(graph, TODAY)} hideClosed />
            </CssVarsProvider>
        );
        return data;
    };
    const page = () => screen.getByTestId("workload-view").textContent ?? "";

    it("is registered as a view with its own summary", () => {
        expect(SCHEDULE_VIEWS.find((v) => v.id === "workload")?.ownSummary).toBe(true);
    });

    it("says who carries too much, today, the due date and what is left", () => {
        mount(graphOf(TEAM));
        expect(page()).toContain(
            "Aiko carries too much: 14 of the 21 effort points left. An even share is about 6."
        );
        expect(page()).toContain("Today is Sat, Dec 12.");
        expect(page()).toContain("This milestone is due Wed, Dec 23, in 11 days.");
        expect(page()).toContain("21 of 25 effort points are left.");
        expect(page()).toContain("Too much: 8 points above an even share");
        expect(page()).not.toMatch(/\d+d\b/);
        const aiko = screen.getByRole("region", { name: "Aiko" });
        expect(within(aiko).getByText("14 points")).toBeTruthy();
        expect(within(aiko).getByText("Overdue, Dec 10")).toBeTruthy();
        expect(screen.getByRole("region", { name: "No one" })).toBeTruthy();
    });

    it("writes one person's case in words, with a due date that has passed", () => {
        mount(graphOf([{ id: 2, effort: "Moderate" }], "2026-12-11"));
        expect(page()).toContain("Aiko carries all the open work: 3 effort points in 1 task.");
        expect(page()).toContain("This milestone was due yesterday, Fri, Dec 11.");
        expect(page()).toContain("one person, so there is nobody to compare with here.");
        expect(screen.queryByTestId("even-share")).toBeNull();
        expect(screen.queryByTestId("even-share-key")).toBeNull();
    });

    it("names the even-share line in the key (MIP-3186)", () => {
        mount(graphOf(TEAM));
        expect(screen.getAllByTestId("even-share").length).toBeGreaterThan(0);
        expect(screen.getAllByTestId("even-share-key")[0].parentElement?.textContent).toBe(
            "Even share"
        );
    });

    it("keeps the key at the bottom, under the people", () => {
        mount(graphOf(TEAM));
        const key = screen.getByTestId("workload-key");
        const aiko = screen.getByRole("region", { name: "Aiko" });
        expect(aiko.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("folds a person's tasks and opens a task from its title", () => {
        const data = mount(graphOf(TEAM));
        fireEvent.click(screen.getByRole("button", { name: "Task 2" }));
        expect(data.openPreview).toHaveBeenCalledWith(2);
        const fold = screen.getByRole("button", { name: "Aiko", expanded: true });
        fireEvent.click(fold);
        expect(screen.queryByRole("button", { name: "Task 2" })).toBeNull();
        expect(fold.getAttribute("aria-expanded")).toBe("false");
    });

    it("explains a number on a tap, and not when a finger only scrolls past", async () => {
        mount(graphOf(TEAM));
        vi.useRealTimers();
        const weight = screen.getByRole("img", { name: "weight 20" });
        fireEvent.touchStart(weight);
        fireEvent.touchMove(weight);
        fireEvent.touchEnd(weight);
        expect(screen.queryByRole("tooltip")).toBeNull();
        fireEvent.click(weight);
        const tip = await screen.findByRole("tooltip");
        expect(tip.textContent).toContain("priority times how soon the task must start");
        fireEvent.keyDown(weight, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    });

    it("draws the weight as the task table's chip", () => {
        mount(graphOf(TEAM));
        const weight = screen.getByRole("img", { name: "weight 20" });
        expect(weight.textContent).toBe("20");
        expect(weight.getAttribute("data-weight-chip")).toBe("20");
    });

    it("gives a task's row one explanation on the Tab key, which says all three", async () => {
        mount(graphOf(TEAM));
        vi.useRealTimers();
        const row = screen.getAllByTestId("workload-task")[0];
        const marks = [...row.querySelectorAll<HTMLElement>("[data-infotip]")];
        expect(marks.map((mark) => mark.tabIndex)).toEqual([-1, -1, -1]);
        const title = row.querySelector("button")!;
        // jsdom has no keyboard focus ring of its own.
        const matches = title.matches.bind(title);
        title.matches = (selector: string) => selector === ":focus-visible" || matches(selector);
        fireEvent.focus(title);
        const tip = await screen.findByRole("tooltip");
        expect(tip.textContent).toContain("priority times how soon the task must start");
        expect(tip.textContent).toContain("effort level High");
        expect(tip.textContent).toContain("due date has passed");
    });

    it("draws a task's effort as a bar, and as an outline when no level is set", () => {
        mount(
            graphOf([
                { id: 2, effort: "High" },
                { id: 3, effort: null },
            ])
        );
        const bars = [...document.querySelectorAll("[data-points-bar]")];
        expect(
            bars.map((b) => [b.getAttribute("data-points-bar"), b.hasAttribute("data-guessed")])
        ).toEqual([
            ["4", false],
            ["1", true],
        ]);
    });

    it("keeps what the colours mean outside the scrolled list", () => {
        mount(graphOf(TEAM));
        expect(screen.getByTestId("workload-colours").textContent).toContain("Overdue");
    });

    it("opens and folds the key from its button", () => {
        mount(graphOf(TEAM));
        // Shown only when the view is narrow, which jsdom cannot tell: hidden here.
        const button = screen.getByText("Key").closest("button") as HTMLButtonElement;
        expect(button.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(button);
        expect(button.getAttribute("aria-expanded")).toBe("true");
    });

    it("says where to add a first task", () => {
        mount(graphOf([]));
        expect(screen.getByText("No tasks yet. Add one in Graph.")).toBeTruthy();
    });

    it("says nothing about one person when nobody is assigned", () => {
        mount(graphOf([{ id: 2, who: null }]));
        expect(page()).toContain("Nobody has the open work yet");
        expect(page()).not.toContain("one person");
        expect(page()).not.toContain("Too much");
    });

    it("says why there is nothing to show", () => {
        mount(graphOf([{ id: 2, status: "Closed" }]));
        expect(screen.getByText("Every task is done")).toBeTruthy();
    });
});
