/**
 * The Workload view's "By due window" board (MIP-3134): the same numbers as the dashboard's
 * "Team Capacity" for the same tasks, a block as tall as its points, the switch remembered like
 * the view pin, and the explanations. Layout (narrow, right to left) is checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildCapacityMap } from "../features/tasks/components/dashboard/taskHomeHelpers";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { POINT_HEIGHT } from "../features/tasks/diagram/views/WorkloadBoard";
import WorkloadView from "../features/tasks/diagram/views/WorkloadView";
import { deriveEffectiveTasks } from "../features/tasks/utils/effectiveTasks";
import { setPreferenceSink, SYNCED_PREFERENCES } from "../hooks/common/syncedPreferences";
import { WORKLOAD_GROUPING_KEY } from "../hooks/common/useWorkloadViewPreference";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card", () => ({ AssigneeAvatar: () => null }));

/** A Saturday. */
const TODAY = "2026-12-12";
const NAMES: Record<string, string> = { u1: "Aiko", u2: "Ben" };

const task = (id: number, over: Record<string, unknown> = {}) => ({
    id: String(id),
    displayId: `ONB-${id}`,
    title: `Task ${id}`,
    status: "Open",
    priority: "Normal",
    effortLevel: "Low",
    dueDate: null,
    startDate: null,
    assigneeId: "u1",
    assigneeName: NAMES[(over.assigneeId as string) ?? "u1"] ?? null,
    parentTaskId: "1",
    isMilestone: false,
    ...over,
});

const graph: TaskGraph = {
    rootTaskId: 1,
    externalTasks: [],
    dependencyEdges: [],
    tasks: [
        task(1, { isMilestone: true, parentTaskId: null, dueDate: "2026-12-23" }),
        task(2, { effortLevel: "High", dueDate: "2026-12-10" }),
        task(3, { effortLevel: "Extensive", dueDate: "2026-12-12" }),
        task(4, { effortLevel: "Moderate" }),
        task(5, { effortLevel: "Minimal" }),
        task(6, { assigneeId: "u2", effortLevel: null, dueDate: "2026-12-19" }),
        task(7, { assigneeId: null, effortLevel: "Moderate", dueDate: "2026-12-20" }),
        task(8, { status: "Closed", effortLevel: "High" }),
    ] as unknown as TaskGraph["tasks"],
};

const mount = () => {
    const data = {
        graph,
        error: null,
        setError: vi.fn(),
        openPreview: vi.fn(),
    } as unknown as TaskGraphData;
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <WorkloadView data={data} schedule={computeSchedule(graph, TODAY)} hideClosed />
        </CssVarsProvider>
    );
    return { data, ...view };
};
const radio = (name: string) => screen.getByRole("radio", { name });
const cell = (id: string) => document.querySelector(`[data-cell="${id}"]`) as HTMLElement;

describe("Workload board by due window", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
        window.localStorage.clear();
    });
    afterEach(() => {
        vi.useRealTimers();
        setPreferenceSink(null);
    });

    it("opens by person, and remembers the board like the view pin", () => {
        const sink = vi.fn();
        setPreferenceSink(sink);
        const first = mount();
        expect(radio("By person").getAttribute("aria-checked")).toBe("true");
        expect(screen.queryByTestId("workload-board")).toBeNull();
        fireEvent.click(radio("By due window"));
        expect(screen.getByTestId("workload-board")).toBeTruthy();
        expect(screen.queryByTestId("workload-task")).toBeNull();
        expect(sink).toHaveBeenCalledWith("taskWorkloadView", "window");
        expect(window.localStorage.getItem(WORKLOAD_GROUPING_KEY)).toBe("window");
        first.unmount();
        mount();
        expect(screen.getByTestId("workload-board")).toBeTruthy();
        expect(SYNCED_PREFERENCES.some((p) => p.localKey === WORKLOAD_GROUPING_KEY)).toBe(true);
    });

    it("keeps folded people folded across the switch", () => {
        mount();
        fireEvent.click(screen.getByRole("button", { name: "Aiko", expanded: true }));
        fireEvent.click(radio("By due window"));
        fireEvent.click(radio("By person"));
        expect(screen.getByRole("button", { name: "Aiko", expanded: false })).toBeTruthy();
    });

    it("shows the dashboard's Team Capacity numbers, person by window", () => {
        mount();
        fireEvent.click(radio("By due window"));
        const tasks = graph.tasks as TaskTableProps[];
        const dashboard = buildCapacityMap(
            deriveEffectiveTasks(new Map(tasks.map((t) => [String(t.id), t]))),
            "No one"
        );
        expect(dashboard.size).toBe(3);
        for (const entry of dashboard.values()) {
            for (const [bucket, points] of Object.entries(entry.buckets)) {
                const el = cell(`${entry.id}:${bucket}`);
                const blocks = within(el).queryAllByTestId("board-block");
                const drawn = blocks.reduce((sum, b) => sum + Number(b.dataset.points), 0);
                expect(drawn).toBe(points);
                if (points > 0) expect(el.textContent).toContain(`${points} point`);
            }
            const row = document.querySelector(`[data-person="${entry.id}"]`)!;
            expect(row.textContent).toContain(`${entry.total} point`);
        }
    });

    it("draws a block as tall as its points and opens the task from it", () => {
        const { data } = mount();
        fireEvent.click(radio("By due window"));
        const [block] = within(cell("u1:today")).getAllByTestId("board-block");
        expect(getComputedStyle(block).height).toBe(`${5 * POINT_HEIGHT}px`);
        fireEvent.click(within(block).getByRole("button", { name: "Task 3" }));
        expect(data.openPreview).toHaveBeenCalledWith(3);
    });

    it("writes the weight as words on the block, with no coloured mark", () => {
        mount();
        fireEvent.click(radio("By due window"));
        const blocks = screen.getAllByTestId("board-block");
        for (const block of blocks) {
            expect(block.textContent).toMatch(/weight \d+/);
            expect(block.querySelector('[role="img"]')).toBeNull();
        }
    });

    it("keeps each window total and the narrow stack's flag on the Tab key", () => {
        mount();
        fireEvent.click(radio("By due window"));
        const totals = document.querySelectorAll<HTMLElement>('[data-cell] [data-hint^="Effort"]');
        expect(totals.length).toBeGreaterThan(0);
        for (const total of totals) expect(total.tabIndex).toBe(0);
    });

    it("names each window's dates and says why tasks are under No date", () => {
        mount();
        fireEvent.click(radio("By due window"));
        const page = screen.getByTestId("workload-view").textContent!;
        expect(page).toContain("due before Dec 12");
        expect(page).toContain("Dec 13 to Dec 19");
        expect(page).toContain("from Dec 20");
        expect(page).toContain("A taller block is a bigger task.");
        // In the column's explanation, not as a paragraph in its head.
        const why = "Tasks without a due date land here. Set one on a task to move it.";
        expect(page).not.toContain(why);
        const head = screen.getByRole("region", { name: "No date" }).querySelector("[data-hint]");
        expect(head?.getAttribute("data-hint")).toContain(why);
    });

    it("explains the switch and the block on hover", async () => {
        mount();
        vi.useRealTimers();
        // Read out on the focused button, not only drawn on hover.
        const described = radio("By due window").getAttribute("aria-describedby")!;
        expect(document.getElementById(described)?.textContent).toContain(
            "split by when it is due"
        );
        fireEvent.mouseOver(radio("By due window"));
        expect((await screen.findByRole("tooltip")).textContent).toContain(
            "split by when it is due"
        );
    });

    it("says nothing in a window nobody has work in", () => {
        window.localStorage.setItem(WORKLOAD_GROUPING_KEY, "window");
        const empty = {
            ...graph,
            tasks: graph.tasks.filter((t) => Number(t.id) < 3),
        };
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <WorkloadView
                    data={{ graph: empty, error: null } as unknown as TaskGraphData}
                    schedule={computeSchedule(empty, TODAY)}
                    hideClosed
                />
            </CssVarsProvider>
        );
        const today = screen.getByRole("region", { name: "Today" });
        expect(today.textContent).toContain("nothing");
    });
});
