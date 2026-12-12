/**
 * The small fixes to Runway and the schedule headline from the design review (MIP-3151):
 * working days, a headline count that matches the rows' "over", column names, plain words,
 * and a side panel only after a pick. Layout is checked in a browser, not here.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { scheduleHeadline } from "../features/tasks/diagram/views/scheduleHeadline";
import { ScheduleHeadlineLine } from "../features/tasks/diagram/views/ScheduleHeadlineLine";
import { fmt } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";
import { ja } from "../i18n/locales/ja";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("react-virtuoso", () => ({
    Virtuoso: ({
        data,
        itemContent,
    }: {
        data: unknown[];
        itemContent: (i: number, d: unknown) => React.ReactNode;
    }) => (
        <div>
            {data.map((d, i) => (
                <div key={i}>{itemContent(i, d)}</div>
            ))}
        </div>
    ),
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

const root: T = { id: 1, isMilestone: true, dueDate: "2026-12-09", effortLevel: null as never };
// One task past its own due date; a chain of three High tasks runs far past the target.
const lateGraph = () =>
    graphOf(
        [
            root,
            { id: 2, parentTaskId: "1" as never, dueDate: "2026-12-03" },
            { id: 3, parentTaskId: "1" as never, effortLevel: "High" },
            { id: 4, parentTaskId: "1" as never, effortLevel: "High" },
            { id: 5, parentTaskId: "1" as never, effortLevel: "High" },
        ],
        [
            [3, 4],
            [4, 5],
        ]
    );

const theme = buildJoyTheme("purple");
const wrap = (ui: React.ReactElement) =>
    render(<CssVarsProvider theme={theme}>{ui}</CssVarsProvider>);
const view = (graph: TaskGraph, today = TODAY) => {
    const data = {
        graph,
        error: null,
        setError: vi.fn(),
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
    } as unknown as TaskGraphData;
    return wrap(<RunwayView data={data} schedule={computeSchedule(graph, today)} hideClosed />);
};

describe("working days", () => {
    it("the headline says the days it counts are working days", () => {
        // Due Fri Dec 18, one Minimal task today: 9 working days, 11 calendar days.
        const graph = graphOf([
            { ...root, dueDate: "2026-12-18" },
            { id: 2, parentTaskId: "1" as never },
        ]);
        wrap(<ScheduleHeadlineLine schedule={computeSchedule(graph, TODAY)} />);
        expect(screen.getByTestId("schedule-headline").textContent).toContain(
            "Finishes Dec 7, 9 working days before the due date"
        );
    });

    it("every day count in the sentence says working days, in English and Japanese", () => {
        for (const key of ["beforeDue", "beforeSprint", "afterDue", "afterSprint"] as const) {
            expect(fmt(en.tasks.diagram.headline[key], { date: "x", count: 2 })).toContain(
                "2 working days"
            );
            expect(fmt(ja.tasks!.diagram!.headline![key]!, { date: "x", count: 2 })).toContain(
                "2稼働日"
            );
        }
    });
});

describe("the headline counts what the rows show", () => {
    it("counts the tasks whose row says over, not only the ones past their due date", () => {
        const schedule = computeSchedule(lateGraph(), TODAY);
        const overRows = schedule.tasks.filter((t) => (t.spareDays ?? 0) < 0).length;
        expect(overRows).toBeGreaterThan(1);
        expect(scheduleHeadline(schedule)).toMatchObject({ late: 1, over: overRows });

        view(lateGraph());
        expect(screen.getAllByText(/^\d+ days? over$/)).toHaveLength(overRows);
        wrap(<ScheduleHeadlineLine schedule={schedule} />);
        const head = screen.getByTestId("schedule-headline").textContent;
        expect(head).toContain("1 task past its due date");
        expect(head).toContain(`${overRows} tasks over`);
    });

    it("says nothing at all when no open work is left, so the list's message stands alone", () => {
        wrap(<ScheduleHeadlineLine schedule={computeSchedule(graphOf([root]), TODAY)} />);
        expect(screen.queryByTestId("schedule-headline")).toBeNull();
    });
});

describe("Runway rows in plain words", () => {
    it("names the Finish and Spare days columns once", () => {
        view(lateGraph());
        expect(screen.getAllByTestId("runway-columns")).toHaveLength(1);
        expect(within(screen.getByTestId("runway-columns")).getByText("Finish")).toBeTruthy();
        expect(
            within(screen.getByTestId("runway-spare-column")).getByText("Spare days")
        ).toBeTruthy();
    });

    it("says No spare day, not 0d spare", () => {
        const graph = graphOf([
            { ...root, dueDate: "2026-12-07" },
            { id: 2, parentTaskId: "1" as never },
        ]);
        view(graph);
        expect(screen.getByText("No spare day")).toBeTruthy();
        expect(screen.queryByText("0d spare")).toBeNull();
    });

    it("tells a person what to do when there is no task", () => {
        view(graphOf([root]));
        expect(screen.getByText("No tasks yet. Add one in Graph.")).toBeTruthy();
    });
});

describe("the side panel", () => {
    it("is not drawn until a row is picked, and can be closed", () => {
        view(lateGraph());
        expect(screen.queryByTestId("runway-side")).toBeNull();
        const row = document.querySelector<HTMLElement>('[data-runway-row="3"]')!;
        fireEvent.keyDown(row, { key: "Enter" });
        const side = screen.getByTestId("runway-side");
        expect(side.textContent).toMatch(/\d+ working days? over|No spare day/);
        fireEvent.click(within(side).getByRole("button", { name: "Close" }));
        expect(screen.queryByTestId("runway-side")).toBeNull();
    });

    it("is gone for good when its row is closed, and the focus stays in the list", async () => {
        const open = lateGraph();
        const closed = {
            ...open,
            tasks: open.tasks.map((x) => (x.id === "3" ? { ...x, status: "Closed" } : x)),
        } as TaskGraph;
        const ui = (graph: TaskGraph) => (
            <CssVarsProvider theme={theme}>
                <RunwayView
                    data={{ graph, error: null, setError: vi.fn() } as unknown as TaskGraphData}
                    schedule={computeSchedule(graph, TODAY)}
                    hideClosed
                />
            </CssVarsProvider>
        );
        const { rerender } = render(ui(open));
        const row = document.querySelector<HTMLElement>('[data-runway-row="3"]')!;
        fireEvent.keyDown(row, { key: "Enter" });
        within(screen.getByTestId("runway-side")).getByRole("button", { name: "Close" }).focus();
        rerender(ui(closed));
        expect(screen.queryByTestId("runway-side")).toBeNull();
        await waitFor(() =>
            expect(document.activeElement?.hasAttribute("data-runway-row")).toBe(true)
        );
        rerender(ui(open));
        expect(screen.queryByTestId("runway-side")).toBeNull();
    });
});
