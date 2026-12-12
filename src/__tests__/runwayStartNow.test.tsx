/**
 * Runway: a milestone another one blocks still offers the tasks that can start, its blocker is
 * said once over the views, and showing closed tasks goes to them.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { RootBlockersLine } from "../features/tasks/diagram/views/RootBlockersLine";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { enFull as en } from "../i18n/locales/en/full";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

const scrollToIndex = vi.hoisted(() => vi.fn());
vi.mock("react-virtuoso", async () => {
    const { forwardRef, useImperativeHandle } = await import("react");
    return {
        Virtuoso: forwardRef(function List(
            props: { data: unknown[]; itemContent: (i: number, d: unknown) => React.ReactNode },
            ref
        ) {
            useImperativeHandle(ref, () => ({ scrollToIndex, scrollIntoView: vi.fn() }));
            return (
                <div>
                    {props.data.map((d, i) => (
                        <div key={i}>{props.itemContent(i, d)}</div>
                    ))}
                </div>
            );
        }),
    };
});
vi.mock("../features/tasks/components/card", async (orig) => ({
    ...(await orig<object>()),
    AssigneeAvatar: () => <span />,
}));

const TODAY = "2026-12-07";
const text = en.tasks.diagram.runway;
const task = (id: number, over: Partial<TaskTableProps> = {}) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Minimal",
        dueDate: null,
        startDate: null,
        assigneeId: "ann",
        assigneeName: "Ann",
        parentTaskId: "1",
        isMilestone: false,
        ...over,
    }) as unknown as TaskTableProps;

const graph = {
    rootTaskId: 1,
    tasks: [
        task(1, { parentTaskId: null, isMilestone: true, dueDate: "2026-12-18" }),
        task(2),
        task(3, { status: "WIP", dueDate: "2026-12-10" }),
        task(4, { status: "Pending" }),
        task(5, { status: "Closed" }),
    ],
    externalTasks: [task(900, { title: "Public API", parentTaskId: null })],
    dependencyEdges: [
        {
            dependencyId: 1,
            blockerTaskId: 900,
            blockedTaskId: 1,
            otherStatus: { status: "Open" },
            blockerStatus: "Open",
        },
    ],
} as unknown as TaskGraph;
const schedule = computeSchedule(graph, TODAY);
const data = {
    graph,
    error: null,
    setError: vi.fn(),
    changeTask: vi.fn(async () => true),
    openPreview: vi.fn(),
} as unknown as TaskGraphData;
const view = (hideClosed: boolean) => (
    <CssVarsProvider theme={buildJoyTheme("purple")}>
        <RunwayView data={data} hideClosed={hideClosed} schedule={schedule} />
    </CssVarsProvider>
);
const rowOf = (id: number) =>
    within(document.querySelector<HTMLElement>(`[data-runway-row="${id}"]`)!);

describe("Runway of a blocked milestone", () => {
    beforeEach(() => scrollToIndex.mockClear());

    it("offers Start on a task nothing of its own holds back", () => {
        render(view(true));
        expect(rowOf(2).getByRole("button", { name: "Start T-2" })).toBeTruthy();
        expect(document.body.textContent).not.toContain("outside this graph");
    });

    it("shows a started and a pending task with their status", () => {
        render(view(true));
        expect(rowOf(3).getByText("WIP")).toBeTruthy();
        expect(rowOf(4).getByText("Pending")).toBeTruthy();
        expect(rowOf(4).queryByRole("button", { name: "Start T-4" })).toBeNull();
    });

    it("says the due date in the panel", () => {
        render(view(true));
        fireEvent.click(document.querySelector('[data-runway-row="3"]')!);
        expect(screen.getByTestId("runway-side").textContent).toContain("Due DateDec 10");
    });

    it("goes to the Done group when closed tasks are shown, and only then", () => {
        const { rerender } = render(view(true));
        expect(scrollToIndex).not.toHaveBeenCalled();
        rerender(view(false));
        expect(screen.getByText(text.groupDone)).toBeTruthy();
        expect(scrollToIndex).toHaveBeenCalledTimes(1);
        rerender(view(true));
        expect(scrollToIndex).toHaveBeenCalledTimes(1);
    });

    it("names the milestone's blocker once and opens it", () => {
        const onOpen = vi.fn();
        const { rerender } = render(
            <RootBlockersLine graph={graph} ids={schedule.rootBlockerIds!} onOpen={onOpen} />
        );
        fireEvent.click(screen.getByRole("button", { name: /T-900 Public API/ }));
        expect(onOpen).toHaveBeenCalledWith(900);
        rerender(<RootBlockersLine graph={graph} ids={[]} onOpen={onOpen} />);
        expect(screen.queryByTestId("root-blockers")).toBeNull();
    });
});
