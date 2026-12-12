/**
 * The dot stays under the pointer and a drop is heard, in the dialog the map really opens in
 * (MIP-3158). The dialog frame keeps pointer events to itself, so a map tested on its own page
 * misses a release that never arrives. Where things are on the screen is checked in a browser;
 * the maths of it is in `lineMapPointerMIP3158`.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { ModalFrame } from "../components/ui/modal/ModalFrame";
import { resetArchiveStateForTests } from "../features/archive/archiveState";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => <div data-testid="task-card" />,
}));

const TODAY = "2026-12-07"; // a Monday
const DAY = 34;

const row = (id: number, due: string | null) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task number ${id}`,
        status: "Open",
        effortLevel: "Low",
        dueDate: due,
        parentTaskId: null,
        isMilestone: false,
        projectId: 3,
    }) as unknown as TaskTableProps;

/** 10 (due Dec 9) blocks 11 (no due date). */
const graphOf = (): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        { ...row(1, "2026-12-30"), isMilestone: true } as TaskTableProps,
        row(10, "2026-12-09"),
        row(11, null),
    ],
    externalTasks: [],
    dependencyEdges: [
        {
            dependencyId: 1,
            blockerTaskId: 10,
            blockedTaskId: 11,
            otherStatus: { status: "Open" } as never,
        },
    ],
});

const dataOf = (graph: TaskGraph): TaskGraphData =>
    ({
        graph,
        changeTask: vi.fn().mockResolvedValue(true),
        openPreview: vi.fn(),
    }) as unknown as TaskGraphData;

const renderView = (data = dataOf(graphOf())) => {
    const schedule = computeSchedule(data.graph!, TODAY);
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <ModalFrame size="canvas" title="Task graph" open onClose={() => {}}>
                    <LineMapView data={data} hideClosed={false} schedule={schedule} />
                </ModalFrame>
                <ToastHost />
            </I18nProvider>
        </CssVarsProvider>
    );
    return { ...view, data, changeTask: data.changeTask as ReturnType<typeof vi.fn> };
};

/** jsdom keeps no `pointerType` on its pointer events. */
const pointer = (
    el: EventTarget,
    type: "down" | "move" | "up" | "cancel",
    x: number,
    pointerType = "mouse"
) => {
    const event = new MouseEvent(`pointer${type}`, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: x,
        clientY: 50,
    });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    act(() => void el.dispatchEvent(event));
};

const dot = (id: number) => document.querySelector(`[data-dot="${id}"]`) as Element;
const cx = (id: number) => Number(dot(id).querySelector("circle")!.getAttribute("cx"));
const flush = () => act(async () => {});

const landing = () => Number(screen.getByTestId("line-map-landing").getAttribute("cx"));

beforeEach(() => {
    __resetToasts();
    resetArchiveStateForTests();
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("the map in its dialog", () => {
    it("hears the drop inside the dialog: one save, and the dot lets go of the pointer", async () => {
        const { changeTask } = renderView();
        const start = cx(10);
        pointer(dot(10), "down", 200);
        pointer(dot(10), "move", 200 + 2 * DAY + 5);
        expect(changeTask).not.toHaveBeenCalled();
        pointer(dot(10), "up", 200 + 2 * DAY + 5);
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
        expect(screen.queryByTestId("line-map-move")).toBeNull();
        pointer(dot(10), "move", 600);
        expect(cx(10)).toBeCloseTo(start); // the graph of this test does not change
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await flush();
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-09" });
    });

    it("keeps the dot under the pointer at every pixel, while its ring steps by days", () => {
        renderView();
        const start = cx(10);
        pointer(dot(10), "down", 200);
        for (const dx of [6, 11, 16, 18, 30, 47, 52, 80, 21, -9]) {
            pointer(dot(10), "move", 200 + dx);
            expect(cx(10)).toBeCloseTo(start + dx);
            expect(landing()).toBeCloseTo(start + Math.round(dx / DAY) * DAY);
        }
    });

    it("does not pick the task after a drag that came back to its own day", async () => {
        const { changeTask } = renderView();
        pointer(dot(10), "down", 200);
        pointer(dot(10), "move", 200 + 2 * DAY);
        pointer(dot(10), "move", 203);
        pointer(dot(10), "up", 203);
        fireEvent.click(dot(10));
        await flush();
        expect(changeTask).not.toHaveBeenCalled();
        expect(screen.queryByTestId("line-map-panel")).toBeNull();
    });

    it("drags a row of the phone list on a ruler, the dot under the finger", async () => {
        vi.useFakeTimers();
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
        const { changeTask } = renderView();
        const rowEl = document.querySelector('[data-row="10"]') as Element;
        pointer(rowEl, "down", 100, "touch");
        expect(screen.queryByTestId("line-map-ruler")).toBeNull();
        act(() => void vi.advanceTimersByTime(500));
        const held = () => Number(screen.getByTestId("line-map-held").getAttribute("cx"));
        expect(held()).toBeCloseTo(100);
        for (const x of [109, 131, 155]) {
            pointer(rowEl, "move", x, "touch");
            expect(held()).toBeCloseTo(x);
        }
        pointer(rowEl, "up", 155, "touch");
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(changeTask).toHaveBeenLastCalledWith(10, { dueDate: "2026-12-11" });
        expect(screen.queryByTestId("line-map-ruler")).toBeNull();
    });
});
