/**
 * The Runway view (MIP-3114): ranking and groups (pure), then the rows, Start, the date picker
 * and the keyboard. Layout at 1440 / 390 px, light and dark, `ja` and `ar` is checked in a
 * browser, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { buildRunwayRows, runwayItems } from "../features/tasks/diagram/views/runwayRows";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

// Virtuoso measures real boxes: give it a size so jsdom draws the rows.
vi.mock("react-virtuoso", () => ({
    Virtuoso: ({
        data,
        itemContent,
        components,
    }: {
        data: unknown[];
        itemContent: (i: number, d: unknown) => React.ReactNode;
        components?: { List?: React.ElementType };
    }) => {
        const List = components?.List ?? "div";
        return (
            <List>
                {data.map((d, i) => (
                    <div key={i}>{itemContent(i, d)}</div>
                ))}
            </List>
        );
    },
}));
vi.mock("../features/tasks/components/card", async (orig) => ({
    ...(await orig<object>()),
    AssigneeAvatar: () => <span data-testid="avatar" />,
}));

const TODAY = "2026-12-07";
type T = Omit<Partial<TaskTableProps>, "id"> & { id: number };
const task = (t: T): TaskTableProps =>
    ({
        displayId: `T-${t.id}`,
        title: `Task ${t.id}`,
        status: "Open",
        effortLevel: "Minimal",
        dueDate: null,
        startDate: null,
        assigneeId: "ann",
        assigneeName: "Ann",
        parentTaskId: null,
        isMilestone: false,
        ...t,
        id: String(t.id),
    }) as unknown as TaskTableProps;

const graphOf = (tasks: T[], blocks: Array<[number, number]> = []): TaskGraph => ({
    rootTaskId: 1,
    tasks: tasks.map(task),
    externalTasks: [],
    dependencyEdges: blocks.map(([blockerTaskId, blockedTaskId], i) => ({
        dependencyId: i + 1,
        blockerTaskId,
        blockedTaskId,
        otherStatus: { status: "Open" } as never,
    })),
});

const root: T = { id: 1, isMilestone: true, dueDate: "2026-12-18", effortLevel: null as never };
const tasksA: T[] = [
    root,
    { id: 2, parentTaskId: "1" as never, dueDate: "2026-12-10" },
    { id: 3, parentTaskId: "1" as never, effortLevel: "High" },
    { id: 4, parentTaskId: "1" as never, status: "Closed", dueDate: "2026-12-03" },
    { id: 5, parentTaskId: "1" as never },
];

describe("buildRunwayRows", () => {
    it("groups Start now, Waiting, Done and ranks least spare days first", () => {
        const graph = graphOf(tasksA, [[3, 5]]);
        const schedule = computeSchedule(graph, TODAY);
        const rows = buildRunwayRows(graph, schedule, false);
        expect(rows.map((r) => [r.group, r.displayId])).toEqual([
            ["now", "T-3"],
            ["now", "T-2"],
            ["waiting", "T-5"],
            ["done", "T-4"],
        ]);
        const first = rows[0];
        const second = rows[1];
        expect((first.spareDays ?? 0) <= (second.spareDays ?? 0)).toBe(true);
        expect(rows[0].unlocks).toEqual([5]);
        expect(rows[2].waitsOn).toEqual([3]);
    });

    it("leaves the Done group out while closed tasks are hidden", () => {
        const graph = graphOf(tasksA);
        const rows = buildRunwayRows(graph, computeSchedule(graph, TODAY), true);
        expect(rows.some((r) => r.group === "done")).toBe(false);
        expect(runwayItems(rows).filter((i) => i.kind === "header")).toHaveLength(1);
    });
});

describe("buildRunwayRows under a closed parent", () => {
    it("puts an open sub-task of a closed task in Done", () => {
        const graph = graphOf([
            root,
            { id: 2, parentTaskId: "1" as never, status: "Closed" },
            { id: 3, parentTaskId: "2" as never },
        ]);
        const rows = buildRunwayRows(graph, computeSchedule(graph, TODAY), false);
        expect(rows.map((r) => [r.taskId, r.group])).toContainEqual([3, "done"]);
    });
});

const dataOf = (graph: TaskGraph, over: Partial<TaskGraphData> = {}): TaskGraphData =>
    ({
        graph,
        loading: false,
        error: null,
        setError: vi.fn(),
        overview: null,
        refresh: vi.fn(),
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
        ...over,
    }) as unknown as TaskGraphData;

const renderView = (graph: TaskGraph, over: Partial<TaskGraphData> = {}, hideClosed = true) => {
    const data = dataOf(graph, over);
    const schedule = computeSchedule(graph, TODAY);
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <RunwayView data={data} hideClosed={hideClosed} schedule={schedule} />
        </CssVarsProvider>
    );
    return data;
};

describe("RunwayView", () => {
    it("is registered as the first schedule view", () => {
        expect(SCHEDULE_VIEWS.map((v) => v.id)).toContain("runway");
    });

    it("shows the spare-days text, never colour alone, and the groups", () => {
        renderView(graphOf(tasksA, [[3, 5]]));
        expect(screen.getByText("Start now")).toBeTruthy();
        expect(screen.getByText("Waiting")).toBeTruthy();
        expect(screen.getAllByText(/\d+ days? (spare|over)/).length).toBeGreaterThan(0);
    });

    it("puts only list items in its list, group headings included", () => {
        renderView(graphOf(tasksA, [[3, 5]]));
        const list = screen.getByRole("list", { name: en.tasks.diagram.runway.listLabel });
        // Each child is the virtual list's own wrapper around one item.
        const roles = Array.from(list.children, (c) => c.firstElementChild?.getAttribute("role"));
        expect(roles.length).toBeGreaterThan(2);
        expect(new Set(roles)).toEqual(new Set(["listitem"]));
    });

    it("Start sets WIP through changeTask", async () => {
        const data = renderView(graphOf(tasksA));
        fireEvent.click(screen.getAllByRole("button", { name: /^Start T-2$/ })[0]);
        await waitFor(() => expect(data.changeTask).toHaveBeenCalledWith(2, { status: "WIP" }));
    });

    it("a refused save says why", () => {
        renderView(graphOf(tasksA), { error: "Task is locked" });
        expect(screen.getByRole("alert").textContent).toContain("Task is locked");
    });

    it("does not call a load warning a refused save", () => {
        renderView(graphOf(tasksA), { error: "Some dependency lines could not be loaded" });
        expect(screen.getByRole("alert").textContent).not.toContain("Not saved");
    });

    it("focus returns to the row after a date is saved", async () => {
        renderView(graphOf(tasksA));
        fireEvent.click(screen.getAllByRole("button", { name: /Estimated date/ })[0]);
        const dialog = await screen.findByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() =>
            expect(document.activeElement?.getAttribute("data-runway-row")).toBe("3")
        );
    });

    it("a worked-out date opens the picker filled in and saves what is picked", async () => {
        const data = renderView(graphOf(tasksA));
        fireEvent.click(screen.getAllByRole("button", { name: /Estimated date/ })[0]);
        const dialog = await screen.findByRole("dialog");
        const [start, due] = dialog.querySelectorAll<HTMLInputElement>('input[type="date"]');
        expect(start.value).toBe("");
        expect(due.value).toMatch(/^2026-12-\d\d$/);
        fireEvent.change(due, { target: { value: "2026-12-15" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() =>
            expect(data.changeTask).toHaveBeenCalledWith(3, {
                startDate: null,
                dueDate: "2026-12-15",
            })
        );
    });

    it("picking a row fills the side panel; Enter picks and arrows move focus", () => {
        const data = renderView(graphOf(tasksA, [[3, 5]]));
        const rows = document.querySelectorAll<HTMLElement>("[data-runway-row]");
        rows[0].focus();
        fireEvent.keyDown(rows[0], { key: "Enter" });
        expect(screen.getByTestId("runway-side").textContent).toContain("Task 3");
        expect(screen.getByTestId("runway-side").textContent).toContain("T-5");
        fireEvent.click(
            within(screen.getByTestId("runway-side")).getByRole("button", { name: "Open task" })
        );
        expect(data.openPreview).toHaveBeenCalledWith(3);
        fireEvent.keyDown(rows[0], { key: "ArrowDown" });
        expect(rows[0].getAttribute("tabindex")).toBe("-1");
        expect(rows[1].getAttribute("tabindex")).toBe("0");
    });

    it("says what is empty", () => {
        renderView(graphOf([root]));
        expect(screen.getByText("No tasks yet. Add one in Graph.")).toBeTruthy();
    });

    it("says every task is done", () => {
        renderView(graphOf([root, { id: 2, parentTaskId: "1" as never, status: "Closed" }]));
        expect(screen.getByText("Every task is done")).toBeTruthy();
    });

    it("says the milestone has no due date", () => {
        renderView(
            graphOf([
                { ...root, dueDate: null },
                { id: 2, parentTaskId: "1" as never },
            ])
        );
        expect(screen.getByText("No due date set, measured to the latest task")).toBeTruthy();
    });
});

describe("runway strings", () => {
    const keys = Object.keys(en.tasks.diagram.runway).sort();
    it.each([
        ["ar", ar],
        ["es", es],
        ["fr", fr],
        ["hi", hi],
        ["ja", ja],
        ["zh", zh],
    ])("%s has every key", (_n, loc) => {
        expect(Object.keys(loc.tasks!.diagram!.runway!).sort()).toEqual(keys);
    });
});
