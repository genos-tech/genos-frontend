/**
 * The Line map view (MIP-3116): label placement on the 12, 40 and 120 task sets, the axis, and
 * the view's keyboard, names and "show the rest". Layout in a real browser (1440 and 390 px,
 * light and dark, `ja` and `ar`) is checked by screenshot, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, type Schedule } from "../features/tasks/diagram/utils/computeSchedule";
import { layoutLineMap } from "../features/tasks/diagram/utils/layoutLineMap";
import { tasksInLoops } from "../features/tasks/diagram/utils/lineMapFacts";
import {
    buildAxis,
    fitLabel,
    LABEL_GROWN_MAX_PX,
    labelWidth,
    mondayOf,
    placeLabels,
    placeMarks,
    workStartDay,
    xOfDay,
} from "../features/tasks/diagram/utils/lineMapGeometry";
import { isWorkingDay } from "../features/tasks/diagram/utils/workingDays";
import { useLineMapModel } from "../features/tasks/diagram/views/lineMap/lineMapModel";
import { LineMapRows } from "../features/tasks/diagram/views/lineMap/LineMapRows";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import { emitUrlLinkModalClosed } from "../hooks/common/urlLinkModalEvents";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));

// The card itself is the `#` mention's and needs the app's providers.
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: (p: {
        projectId: string;
        taskId: string;
        displayId: string;
        footer?: React.ReactNode;
    }) => (
        <div data-testid="task-card">
            {p.projectId}/{p.taskId}/{p.displayId}
            <div>{p.footer}</div>
        </div>
    ),
}));

/** jsdom keeps no `pointerType` on its pointer events. */
const pointer = (el: Element, type: "down" | "up" | "over" | "out", pointerType: string) => {
    const event = new MouseEvent(`pointer${type}`, { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    fireEvent(el, event);
};

const TODAY = "2026-12-07";

/** `n` tasks in chains of `chainLen`, a link between neighbours; every 5th task has a due date. */
const makeGraph = (n: number, chainLen: number, due = "2027-02-26"): TaskGraph => {
    const tasks: TaskTableProps[] = [
        {
            id: "1",
            displayId: "M-1",
            title: "Milestone",
            status: "Open",
            effortLevel: null,
            dueDate: due,
            isMilestone: true,
            parentTaskId: null,
        } as unknown as TaskTableProps,
    ];
    const deps: TaskGraph["dependencyEdges"] = [];
    for (let i = 0; i < n; i++) {
        const id = 10 + i;
        tasks.push({
            id: String(id),
            displayId: `T-${id}`,
            title: `Task number ${id}`,
            status: "Open",
            effortLevel: ["Low", "Moderate", "High"][i % 3],
            dueDate: i % 5 === 0 ? due : null,
            assigneeId: "u1",
            assigneeName: "Aiko",
            parentTaskId: null,
            isMilestone: false,
        } as unknown as TaskTableProps);
        if (i % chainLen !== 0)
            deps.push({
                dependencyId: i,
                blockerTaskId: id - 1,
                blockedTaskId: id,
                otherStatus: { status: "Open" } as never,
            });
    }
    return { rootTaskId: 1, tasks, externalTasks: [], dependencyEdges: deps };
};

const dataOf = (graph: TaskGraph): TaskGraphData =>
    ({
        graph,
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
    }) as unknown as TaskGraphData;

describe("label placement", () => {
    it.each([12, 40, 120])("labels every stop, none over another, with %i tasks", (n) => {
        const schedule = computeSchedule(makeGraph(n, 6), TODAY);
        const map = layoutLineMap(schedule);
        const axis = buildAxis(map, map.lines.length, null, 1200, false);
        const inputs = map.stops.map((s) => ({
            taskId: s.taskId,
            row: map.lines[s.line].row,
            x: xOfDay(axis, s.day),
            text: `T-${s.taskId}`,
            prefer: s.labelSide,
        }));
        const placed = placeLabels(inputs);
        const rects = inputs
            .filter((i) => placed.get(i.taskId))
            .map((i) => ({ ...i, ...placed.get(i.taskId)! }));
        for (const a of rects)
            for (const b of rects) {
                if (a.taskId >= b.taskId || a.row !== b.row) continue;
                if (a.side !== b.side || a.level !== b.level) continue;
                const w = labelWidth(a.text) / 2 + labelWidth(b.text) / 2;
                expect(Math.abs(a.x - b.x), `${a.taskId} and ${b.taskId}`).toBeGreaterThanOrEqual(
                    w
                );
            }
        expect(rects.length).toBe(inputs.length);
    });

    it("puts a stop's label on the preferred side when it is free", () => {
        const placed = placeLabels([
            { taskId: 1, row: 0, x: 100, text: "T-1", prefer: "below" },
            { taskId: 2, row: 0, x: 104, text: "T-2", prefer: "below" },
        ]);
        expect(placed.get(1)).toEqual({ side: "below", level: 0, x: 100 });
        expect(placed.get(2)).toEqual({ side: "above", level: 0, x: 104 });
    });
});

describe("days of work", () => {
    it("draws the working days before the finish, not the whole wait", () => {
        // Epoch day 4 is a Monday: a 3-day task ending Wednesday (6) starts Monday (4).
        expect(workStartDay(6, 3, 0)).toBe(4);
        // Over a weekend: ending Monday (11), 2 days of work start the Friday before (8).
        expect(workStartDay(11, 2, 0)).toBe(8);
        // Never before the earliest start.
        expect(workStartDay(11, 5, 10)).toBe(10);
        expect(workStartDay(11, 1, 0)).toBe(11);
    });
});

describe("the axis", () => {
    it("fits a short milestone and scrolls a long one by weeks", () => {
        const short = layoutLineMap(computeSchedule(makeGraph(6, 3, "2026-12-11"), TODAY));
        const long = layoutLineMap(computeSchedule(makeGraph(60, 20), TODAY));
        expect(buildAxis(short, short.lines.length, null, 900, false).weekly).toBe(false);
        const a = buildAxis(long, long.lines.length, null, 900, false);
        expect(a.weekly).toBe(true);
        expect(a.width).toBeGreaterThan(900);
    });

    it("mirrors time for a right-to-left language", () => {
        const map = layoutLineMap(computeSchedule(makeGraph(6, 3, "2026-12-11"), TODAY));
        const ltr = buildAxis(map, map.lines.length, null, 900, false);
        const rtl = buildAxis(map, map.lines.length, null, 900, true);
        // A due date after every task is inside the axis too.
        const later = buildAxis(map, map.lines.length, null, 900, false, ltr.lastDay + 5);
        expect(later.lastDay).toBe(ltr.lastDay + 6);
        const d = ltr.firstDay + 5;
        expect(xOfDay(ltr, d) + xOfDay(rtl, d)).toBeCloseTo(ltr.width);
        expect(xOfDay(rtl, d + 1)).toBeLessThan(xOfDay(rtl, d));
    });

    it("keeps the Today and due words apart", () => {
        const at = (x: number) => ({ x, width: 60 });
        expect(placeMarks(at(100), at(300), 900, false)).toEqual({ today: 100, due: 300 });
        for (const rtl of [false, true]) {
            const same = placeMarks(at(100), at(100), 900, rtl);
            expect(Math.abs(same.today - same.due)).toBeGreaterThanOrEqual(66);
            expect(same.today < same.due).toBe(!rtl);
        }
        // A word on a line near the edge is moved inside.
        expect(placeMarks(at(100), at(895), 900, false)).toEqual({ today: 100, due: 870 });
        expect(placeMarks(at(400), at(5), 900, true)).toEqual({ today: 400, due: 30 });
        const edge = placeMarks(at(890), at(880), 900, false);
        expect(edge.today + 30).toBeLessThanOrEqual(900);
        expect(edge.due).toBeLessThan(edge.today);
    });

    it("knows Mondays and weekends (epoch day 4 is a Monday)", () => {
        expect(mondayOf(4)).toBe(4);
        expect(mondayOf(10)).toBe(4);
        expect(isWorkingDay(9)).toBe(false);
        expect(isWorkingDay(8)).toBe(true);
    });
});

const renderView = (schedule: Schedule, graph: TaskGraph, data = dataOf(graph)) =>
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView data={data} hideClosed={false} schedule={schedule} />
            </I18nProvider>
        </CssVarsProvider>
    );

describe("LineMapView", () => {
    it("names each stop with title, date and spare days, and a click opens the task", () => {
        const graph = makeGraph(12, 4);
        const data = dataOf(graph);
        renderView(computeSchedule(graph, TODAY), graph, data);
        const stops = screen.getAllByRole("button", { name: /Task number/ });
        expect(stops.length).toBeGreaterThan(0);
        expect(stops[0].getAttribute("aria-label")).toMatch(/T-\d+, Task number \d+, .+/);
        expect(stops[0].getAttribute("aria-haspopup")).toBe("dialog");
        fireEvent.click(stops[0]);
        expect(data.openPreview).toHaveBeenCalledWith(Number(stops[0].getAttribute("data-stop")));
        // No side panel (MIP-3180).
        expect(screen.queryByTestId("line-map-panel")).toBeNull();
    });

    it("gives the focus back to a stop the reread graph drew anew", () => {
        const graph = makeGraph(8, 4);
        const data = dataOf(graph);
        const map = (of: TaskGraph) => (
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <I18nProvider>
                    <LineMapView
                        data={{ ...data, graph: of }}
                        hideClosed={false}
                        schedule={computeSchedule(of, TODAY)}
                    />
                </I18nProvider>
            </CssVarsProvider>
        );
        const view = render(map(graph));
        fireEvent.click(view.container.querySelector('[data-stop="12"]')!);
        act(() => emitUrlLinkModalClosed());
        // What was cut in the modal: the task is on another line now, a new element.
        const next = { ...graph, dependencyEdges: graph.dependencyEdges.slice(2) };
        view.rerender(map(next));
        expect(document.activeElement?.getAttribute("data-stop")).toBe("12");
    });

    it("opens the task on Enter, and the card's link picker on +", () => {
        const graph = makeGraph(4, 4);
        const data = dataOf(graph);
        renderView(computeSchedule(graph, TODAY), graph, data);
        const stop = screen.getAllByRole("button", { name: /Task number/ })[0];
        fireEvent.keyDown(stop, { key: "Enter" });
        expect(data.openPreview).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(stop, { key: "+" });
        expect(screen.getByRole("textbox", { name: "Search tasks" })).toBeTruthy();
    });

    it("cuts at 12 lines and shows the rest in place", () => {
        const graph = makeGraph(40, 2); // 20 chains of 2
        renderView(computeSchedule(graph, TODAY), graph);
        const before = screen.getAllByRole("button", { name: /Task number/ }).length;
        fireEvent.click(screen.getByRole("button", { name: /Show \d+ more lines/ }));
        const after = screen.getAllByRole("button", { name: /Task number/ }).length;
        expect(after).toBeGreaterThan(before);
        expect(screen.getByRole("button", { name: "Show fewer lines" })).toBeTruthy();
    });

    it("keeps one stop in the Tab order: the one last focused", () => {
        const graph = makeGraph(40, 2);
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        const tabStops = () => container.querySelectorAll('[data-stop][tabindex="0"]');
        fireEvent.click(screen.getByRole("button", { name: /Show \d+ more lines/ }));
        const all = screen.getAllByRole("button", { name: /Task number/ });
        const last = all[all.length - 1];
        fireEvent.focus(last);
        expect([...tabStops()]).toEqual([last]);
        fireEvent.click(screen.getByRole("button", { name: "Show fewer lines" }));
        expect(tabStops()).toHaveLength(1);
    });

    it("says so when there is nothing to draw", () => {
        const graph = makeGraph(0, 1);
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByText("No open tasks to draw")).toBeTruthy();
    });

    it("explains the legend words in a tooltip", async () => {
        const graph = makeGraph(12, 4);
        renderView(computeSchedule(graph, TODAY), graph);
        fireEvent.click(screen.getByText("Sets the end date"));
        expect((await screen.findByRole("tooltip")).textContent).toContain(
            "The thick line ends last"
        );
    });

    const firstStop = () => screen.getAllByRole("button", { name: /Task number/ })[0];
    const setUp = () => {
        const graph = makeGraph(12, 4);
        for (const task of graph.tasks ?? []) Object.assign(task, { projectId: "3" });
        renderView(computeSchedule(graph, TODAY), graph);
    };

    /** As a keyboard arrives: the browser then rings what it focuses. */
    const keyboardFocus = (el: Element) => {
        // jsdom's own guess at `:focus-visible` is not a browser's.
        const matches = el.matches.bind(el);
        el.matches = ((s: string) => s === ":focus-visible" || matches(s)) as Element["matches"];
        act(() => (el as SVGGElement).focus());
    };

    it("shows the # mention's task card for the focused stop, and Escape closes it", () => {
        setUp();
        const stop = firstStop();
        keyboardFocus(stop);
        expect(screen.getByTestId("task-card").textContent).toMatch(/^3\/\d+\/T-\d+/);
        fireEvent.keyDown(stop, { key: "Escape" });
        expect(screen.queryByTestId("task-card")).toBeNull();
    });

    it("says on the card when the task finishes and how far it can slip", () => {
        setUp();
        keyboardFocus(firstStop());
        expect(screen.getByTestId("stop-facts").textContent).toMatch(/day/);
    });

    it("lights the chain of the stop whose card shows", () => {
        const graph = makeGraph(8, 4);
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        const faded = () => container.querySelectorAll('[data-stop][opacity="0.2"]').length;
        expect(faded()).toBe(0);
        keyboardFocus(firstStop());
        expect(faded()).toBe(4);
    });

    it("opens the card under a resting mouse, not under one that only passes", () => {
        vi.useFakeTimers();
        try {
            setUp();
            const stop = firstStop();
            pointer(stop, "over", "mouse");
            pointer(stop, "out", "mouse");
            act(() => void vi.advanceTimersByTime(1000));
            expect(screen.queryByTestId("task-card")).toBeNull();
            pointer(stop, "over", "mouse");
            act(() => void vi.advanceTimersByTime(300));
            expect(screen.getByTestId("task-card")).toBeTruthy();
            // The mouse can cross to the card and stay on it; off both, it closes.
            pointer(stop, "out", "mouse");
            pointer(screen.getByTestId("task-card"), "over", "mouse");
            act(() => void vi.advanceTimersByTime(1000));
            expect(screen.getByTestId("task-card")).toBeTruthy();
            // A press on the card does not take the focus from the stop.
            expect(fireEvent.mouseDown(screen.getByTestId("task-card"))).toBe(false);
            pointer(screen.getByTestId("task-card"), "out", "mouse");
            act(() => void vi.advanceTimersByTime(300));
            expect(screen.queryByTestId("task-card")).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it("keeps the card a held finger opened when the focus leaves another stop", () => {
        vi.useFakeTimers();
        try {
            setUp();
            const [first, second] = screen.getAllByRole("button", { name: /Task number/ });
            act(() => (first as unknown as SVGGElement).focus());
            const dot = second.querySelector("[data-dot]")!;
            pointer(dot, "down", "touch");
            act(() => void vi.advanceTimersByTime(500));
            pointer(dot, "up", "touch");
            act(() => (second as unknown as SVGGElement).focus());
            expect(screen.getByTestId("task-card").textContent).toContain(
                `/${second.getAttribute("data-stop")}/`
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it("opens the task on a tap, and shows no card over its modal", () => {
        setUp();
        const stop = firstStop();
        pointer(stop, "down", "touch");
        pointer(stop, "out", "touch");
        fireEvent.click(stop);
        expect(screen.queryByTestId("task-card")).toBeNull();
    });

    it("draws the milestone's due date like Today, and none without one", () => {
        const graph = makeGraph(6, 3, "2026-12-23");
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByTestId("due-mark-label").textContent).toBe("Due Dec 23");
        expect(screen.getByTestId("due-mark")).toBeTruthy();
    });

    it("names a sprint end as one, and draws no line without any target date", () => {
        const graph = makeGraph(6, 3, "");
        renderView(computeSchedule(graph, TODAY, { sprintEnd: "2026-12-18" }), graph);
        expect(screen.getByTestId("due-mark-label").textContent).toBe("Sprint ends Dec 18");
    });

    it("has no due line without a due date or a sprint", () => {
        const graph = makeGraph(6, 3, "");
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.queryByTestId("due-mark")).toBeNull();
    });

    it("puts the key under the map", () => {
        setUp();
        const key = screen.getByTestId("line-map-key");
        const stop = firstStop();
        expect(stop.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
});

type Spec = { id: number; due?: string | null; effort?: string | null; title?: string };

/** A milestone graph from a list of tasks and [blocker, blocked] pairs; ids of 900 up are tasks
 *  outside the milestone. */
const shape = (
    specs: Spec[],
    links: Array<[number, number]>,
    due: string | null = "2026-12-23"
): TaskGraph => {
    const row = (p: Spec) =>
        ({
            id: String(p.id),
            displayId: `T-${p.id}`,
            title: p.title ?? `Task number ${p.id}`,
            status: "Open",
            effortLevel: p.effort === undefined ? "Low" : p.effort,
            dueDate: p.due ?? null,
            parentTaskId: null,
            isMilestone: false,
        }) as unknown as TaskTableProps;
    const outside = [...new Set(links.flat().filter((id) => id >= 900))];
    return {
        rootTaskId: 1,
        tasks: [
            { ...row({ id: 1, due }), isMilestone: true } as TaskTableProps,
            ...specs.map(row),
        ],
        externalTasks: outside.map((id) => row({ id, title: `Outside ${id}` })),
        dependencyEdges: links.map(([blockerTaskId, blockedTaskId], i) => ({
            dependencyId: i,
            blockerTaskId,
            blockedTaskId,
            otherStatus: { status: "Open" } as never,
        })),
    };
};

const ids = (...list: number[]) => list.map((id) => ({ id }));

describe("complex dependencies", () => {
    /** One task holds up three, which merge again, and one of them also splits to a fourth. */
    const diamond = shape(ids(10, 11, 12, 13, 14, 15), [
        [10, 11],
        [10, 12],
        [10, 13],
        [11, 14],
        [12, 14],
        [13, 14],
        [12, 15],
    ]);

    it("draws every link of fan-out, fan-in and chains that split and merge", () => {
        const schedule = computeSchedule(diamond, TODAY);
        const map = layoutLineMap(schedule);
        const drawn = new Set(map.links.map((l) => `${l.fromTaskId}-${l.toTaskId}`));
        for (const line of map.lines)
            line.taskIds.slice(1).forEach((id, i) => drawn.add(`${line.taskIds[i]}-${id}`));
        expect([...drawn].sort()).toEqual(
            ["10-11", "10-12", "10-13", "11-14", "12-14", "13-14", "12-15"].sort()
        );
        const { container } = renderView(schedule, diamond);
        expect(container.querySelectorAll("path[data-link]")).toHaveLength(map.links.length);
    });

    it("marks a task that waits outside the milestone", () => {
        const graph = shape(ids(10, 11), [
            [900, 10],
            [10, 11],
            [11, 901],
        ]);
        const schedule = computeSchedule(graph, TODAY);
        expect(schedule.byId.get(10)?.outsideBlockerIds).toEqual([900]);
        expect(schedule.byId.get(11)?.outsideHeldUpIds).toEqual([901]);
        const { container } = renderView(schedule, graph);
        expect(container.querySelector('[data-outside="10"]')).toBeTruthy();
        const sure = within(screen.getByTestId("line-map-sure")).getByText(
            "1 blocked from outside"
        );
        expect(sure.getAttribute("data-infotip")).toContain("outside this milestone");
    });

    it("names the tasks of a loop instead of pretending there is an order", () => {
        const graph = shape(ids(10, 11, 12, 13), [
            [10, 11],
            [11, 12],
            [12, 10],
            [12, 13],
        ]);
        const schedule = computeSchedule(graph, TODAY);
        expect(tasksInLoops(schedule).map((t) => t.taskId)).toEqual([10, 11, 12]);
        renderView(schedule, graph);
        expect(screen.getByTestId("line-map-sure").textContent).toContain(
            "T-10, T-11, T-12 block each other in a loop"
        );
        expect(screen.getAllByRole("button", { name: /Task number/ })).toHaveLength(4);
    });

    it("says when the milestone ends, and which line decides it in the tooltip", () => {
        const graph = shape(
            [
                { id: 10, effort: "Extensive" },
                { id: 11, effort: "Extensive", title: "Launch review" },
            ],
            [[10, 11]],
            "2026-12-15"
        );
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByTestId("line-map-summary").textContent).toBe(
            "Finishes Dec 18, 3 working days after the due date"
        );
        expect(
            screen
                .getByText(/^Finishes Dec 18/)
                .closest("[data-infotip]")
                ?.getAttribute("data-infotip")
        ).toContain("The thick line ending with “Launch review” sets this date.");
    });

    it("says how sure the dates are", () => {
        const graph = shape(
            [{ id: 10, effort: null }, { id: 11, due: "2026-12-10" }, { id: 12 }],
            [[10, 11]]
        );
        renderView(computeSchedule(graph, TODAY), graph);
        const sure = within(screen.getByTestId("line-map-sure"));
        // A count each; the sentence behind it is in its tooltip.
        expect(sure.getByText("2 of 3 estimated").getAttribute("data-infotip")).toContain(
            "because no due date is set: 2 of 3."
        );
        expect(sure.getByText("1 without effort").getAttribute("data-infotip")).toContain(
            "1 of 3"
        );
        expect(sure.getByText("1 without links")).toBeTruthy();
    });

    it("shows titles at the stops, cut to fit", () => {
        const long = "Write the long migration guide for every customer on the old plan";
        const graph = shape([{ id: 10, title: long }], []);
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        const label = container.querySelector('[data-stop="10"] text:last-of-type')?.textContent;
        // A lone title has the room beside it, up to the widest a title gets (MIP-3155).
        expect(label).toBe(fitLabel(long, LABEL_GROWN_MAX_PX));
        // The mark after it keeps the "…" at the end of a name read in the other direction.
        expect(label?.endsWith("…\u200e")).toBe(true);
        expect(fitLabel("مراجعة شاشات تسجيل الدخول في التطبيق الجديد قبل الإصدار")).toMatch(
            /…\u200f$/
        );
        expect(fitLabel("Short")).toBe("Short");
        expect(labelWidth("日本語")).toBeGreaterThan(labelWidth("abc"));
    });

    it("draws the links on the phone list too, and says what each row waits on", () => {
        const Phone = () => {
            const model = useLineMapModel(computeSchedule(diamond, TODAY), diamond, true);
            return (
                <LineMapRows
                    canLink={() => false}
                    canMove={() => false}
                    hintId="hint"
                    model={model}
                    mover={{ move: null } as never}
                    moveText=""
                    rtl={false}
                    onAddWait={() => {}}
                    onOpen={() => {}}
                />
            );
        };
        const { container } = render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <I18nProvider>
                    <Phone />
                </I18nProvider>
            </CssVarsProvider>
        );
        expect(container.querySelectorAll("path[data-link]").length).toBeGreaterThan(0);
        expect(container.textContent).toContain("Blocked by T-11, T-12, T-13");
    });
});

describe("what the words may claim", () => {
    it("marks the line that ends last, also while it can still slip (MIP-3145)", () => {
        const graph = shape(
            [
                { id: 10, due: "2026-12-04" },
                { id: 11, due: "2026-12-11" },
            ],
            [[10, 11]],
            "2026-12-18"
        );
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getAllByTestId("finish-flag").length).toBeGreaterThan(0);
        expect(screen.getByText("Sets the end date")).toBeTruthy();
    });

    it("draws the chain it names, also past the first twelve lines", () => {
        // Twelve late tasks are the tightest lines; the one that ends last is a thirteenth.
        const specs: Spec[] = Array.from({ length: 12 }, (_, i) => ({
            id: 10 + i,
            due: "2026-12-04",
        }));
        specs.push({ id: 40, due: "2026-12-16", title: "Ends last" });
        const graph = shape(specs, [], "2026-12-30");
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByRole("button", { name: /T-40,/ })).toBeTruthy();
        expect(screen.queryByRole("button", { name: /more line/ })).toBeNull();
    });

    it("counts an outside link as a link, and lists an outside blocker once", () => {
        const graph = shape(ids(10, 11), [
            [10, 901],
            [900, 11],
        ]);
        graph.tasks.push({ ...graph.tasks[1], id: "12", parentTaskId: null });
        graph.tasks[2] = { ...graph.tasks[2], parentTaskId: "12" } as TaskTableProps;
        graph.dependencyEdges.push({ ...graph.dependencyEdges[1], blockedTaskId: 12 });
        const schedule = computeSchedule(graph, TODAY);
        expect(schedule.byId.get(11)?.outsideBlockerIds).toEqual([900]);
        renderView(schedule, graph);
        expect(screen.getByTestId("line-map-sure").textContent).not.toContain("without links");
        expect(screen.getByRole("button", { name: /T-11,.*Blocked by T-900/ })).toBeTruthy();
    });

    it("says so when some links could not be loaded", () => {
        const graph = { ...shape(ids(10), []), dependenciesIncomplete: true };
        renderView(computeSchedule(graph, TODAY), graph);
        expect(screen.getByTestId("line-map-sure").textContent).toContain(
            "Some dependency lines could not be loaded"
        );
    });
});

describe("the dense map (MIP-3145)", () => {
    const strokes = (container: HTMLElement) =>
        [...container.querySelectorAll("path[data-link]")].map((el) => ({
            key: el.getAttribute("data-link"),
            stroke: el.getAttribute("stroke"),
            opacity: Number(el.getAttribute("opacity")),
        }));

    it("fades the arrows off the thick line when there are many", () => {
        // Ten tasks all wait on task 10: nine arrows between lines, at most one on the chain.
        const graph = shape(
            Array.from({ length: 11 }, (_, i) => ({ id: 10 + i })),
            Array.from({ length: 10 }, (_, i): [number, number] => [10, 11 + i]),
            "2026-12-31"
        );
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        const links = strokes(container);
        expect(links.length).toBe(9);
        expect(links.every((l) => l.opacity === 0.25)).toBe(true);
    });

    it("writes where an outside blocker sits", () => {
        const graph = shape([{ id: 10 }, { id: 11 }], [[10, 11]], "2026-12-18");
        graph.externalTasks = [
            { id: "90", displayId: "X-90", title: "Elsewhere", milestoneName: "Billing" },
        ] as unknown as TaskGraph["externalTasks"];
        graph.dependencyEdges.push({
            dependencyId: 9,
            blockerTaskId: 90,
            blockedTaskId: 11,
            otherStatus: { status: "Open" } as never,
            blockerStatus: "Open",
        });
        const { container } = renderView(computeSchedule(graph, TODAY), graph);
        expect(container.querySelector('[data-from="11"]')?.textContent).toContain("Billing");
    });
});
