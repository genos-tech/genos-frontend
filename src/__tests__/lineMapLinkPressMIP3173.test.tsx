/**
 * Hover a dot, press its handle, drag, drop (MIP-3173). The handle has to outlive its own press.
 *
 * A browser runs microtasks between two listeners of one real event, so React has already drawn
 * what the first listener set when the next one runs. An event sent by a test does not: there a
 * handle removed on the way down still hears the press, and the bug does not show. `press` below
 * draws at that point, as the browser does.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { flushSync } from "react-dom";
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

type Point = { x: number; y: number };

const row = (id: number, due: string) =>
    ({
        id: String(id),
        displayId: `T-${id}`,
        title: `Task ${id}`,
        status: "Open",
        effortLevel: "Low",
        dueDate: due,
        parentTaskId: null,
        isMilestone: false,
        projectId: 3,
    }) as unknown as TaskTableProps;

/** 10 and 11 stand alone. */
const graph: TaskGraph = {
    rootTaskId: 1,
    tasks: [
        { ...row(1, "2026-12-30"), isMilestone: true } as TaskTableProps,
        row(10, "2026-12-09"),
        row(11, "2026-12-14"),
    ],
    externalTasks: [],
    dependencyEdges: [],
};

const renderInDialog = () => {
    const data = {
        graph,
        changeTask: vi.fn().mockResolvedValue(true),
        openPreview: vi.fn(),
        setError: vi.fn(),
        addLink: vi.fn().mockResolvedValue(77),
        removeLink: vi.fn().mockResolvedValue(true),
    } as unknown as TaskGraphData;
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <ModalFrame size="canvas" title="Task graph" open onClose={() => {}}>
                    <LineMapView
                        data={data}
                        hideClosed={false}
                        schedule={computeSchedule(graph, TODAY)}
                    />
                </ModalFrame>
                <ToastHost />
            </I18nProvider>
        </CssVarsProvider>
    );
    return data as unknown as Record<"addLink" | "changeTask" | "openPreview", Mock>;
};
type Mock = ReturnType<typeof vi.fn>;

const send = (el: EventTarget, type: string, at: Point, pointerType: string, to?: Element) => {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: at.x,
        clientY: at.y,
        relatedTarget: to,
    });
    // jsdom keeps no `pointerType` on its pointer events.
    Object.defineProperty(event, "pointerType", { value: pointerType });
    act(() => void el.dispatchEvent(event));
};

const draw = () => flushSync(() => {});
const press = (el: Element, at: Point, pointerType = "mouse") => {
    // Added last, so it runs after the app's own listeners on `document`, and before React's.
    document.addEventListener("pointerdown", draw, true);
    send(el, "pointerdown", at, pointerType);
    document.removeEventListener("pointerdown", draw, true);
};

const stop = (id: number) => document.querySelector(`g[data-stop="${id}"]`) as SVGGElement;
const dot = (id: number) => document.querySelector(`[data-dot="${id}"]`) as Element;
const handle = (id: number) => document.querySelector(`[data-link-handle="${id}"]`) as HTMLElement;
/** Where a task's dot is drawn (the SVG sits at 0,0 in jsdom). */
const at = (id: number): Point => {
    const circle = dot(id).querySelector("circle")!;
    return { x: Number(circle.getAttribute("cx")), y: Number(circle.getAttribute("cy")) };
};
/** Beside and above its dot. */
const handleAt = (id: number): Point => ({ x: at(id).x + 13, y: at(id).y - 12 });
const centreOf = (el: HTMLElement): Point => ({
    x: parseFloat(el.style.left) + 11,
    y: parseFloat(el.style.top) + 11,
});
const flush = () => act(async () => {});

/** The mouse comes onto the dot, then goes from the dot onto its handle. */
const hoverHandle = (id: number) => {
    send(dot(id), "pointerover", at(id), "mouse", document.body);
    const el = handle(id);
    send(dot(id), "pointerout", at(id), "mouse", el);
    send(el, "pointerover", at(id), "mouse", dot(id));
    return el;
};

beforeEach(() => {
    vi.useFakeTimers();
    __resetToasts();
    resetArchiveStateForTests();
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("the link handle under a real press", () => {
    it("stays from the press to the drop, at the end of the line, and saves one link", async () => {
        const { addLink, changeTask } = renderInDialog();
        const held = hoverHandle(10);
        const from = handleAt(10);
        press(held, from);
        expect(held.isConnected).toBe(true);
        // Longer than a left dot keeps its handle.
        act(() => void vi.advanceTimersByTime(1000));
        expect(held.isConnected).toBe(true);

        const away = { x: from.x + 40, y: from.y + 20 };
        send(held, "pointermove", away, "mouse");
        expect(handle(10)).toBe(held);
        expect(centreOf(held)).toEqual(away);
        expect(screen.getByTestId("line-map-link-preview")).toBeTruthy();
        expect(addLink).not.toHaveBeenCalled();

        send(held, "pointermove", at(11), "mouse");
        expect(screen.getByTestId("line-map-link-label").textContent).toBe(
            "Task 11 will be blocked by Task 10"
        );
        send(held, "pointerup", at(11), "mouse");
        await flush();
        expect(addLink).toHaveBeenCalledTimes(1);
        expect(addLink).toHaveBeenCalledWith(10, 11);
        expect(changeTask).not.toHaveBeenCalled();
        expect(handle(10)).toBeNull();
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();

        expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    });

    it("works for a finger: hold the dot, then drag its handle", async () => {
        const { addLink, openPreview } = renderInDialog();
        // A tap opens the task (MIP-3180); a finger held still brings the handle out.
        const tap = () => {
            press(dot(10), at(10), "touch");
            act(() => void vi.advanceTimersByTime(500));
            send(dot(10), "pointerup", at(10), "touch");
            fireEvent.click(dot(10));
        };
        tap();
        expect(openPreview).not.toHaveBeenCalled();
        const held = handle(10);
        press(held, handleAt(10), "touch");
        expect(held.isConnected).toBe(true);
        send(handle(10), "pointermove", { x: 300, y: 60 }, "touch");
        // Dropped on nothing, the handle goes; the next tap brings it back.
        send(handle(10), "pointerup", { x: 5, y: 5 }, "touch");
        expect(handle(10)).toBeNull();
        tap();
        press(handle(10), handleAt(10), "touch");
        send(handle(10), "pointermove", at(11), "touch");
        send(handle(10), "pointerup", at(11), "touch");
        await flush();
        expect(addLink).toHaveBeenCalledTimes(1);
        expect(addLink).toHaveBeenCalledWith(10, 11);
    });

    it("is never carried past the edge of the map, which would make it scroll on", () => {
        renderInDialog();
        const held = hoverHandle(10);
        press(held, handleAt(10));
        expect(held.isConnected).toBe(true);
        send(held, "pointermove", { x: 99999, y: 99999 }, "mouse");
        const map = stop(10).ownerSVGElement!.style;
        expect(centreOf(held)).toEqual({
            x: parseFloat(map.width) - 11,
            y: parseFloat(map.height) - 11,
        });
    });

    it("follows the map when it scrolls under a still pointer", () => {
        renderInDialog();
        const held = hoverHandle(10);
        press(held, handleAt(10));
        send(held, "pointermove", { x: 300, y: 60 }, "mouse");
        const svg = stop(10).ownerSVGElement!;
        vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({ left: -50, top: 0 } as DOMRect);
        act(() => void fireEvent.scroll(svg.closest("[data-linemap-scroll]")!));
        expect(centreOf(held)).toEqual({ x: 350, y: 60 });
    });

    it("ends the drag, with no line left behind, when the handle is pressed again", async () => {
        const { addLink } = renderInDialog();
        const held = hoverHandle(10);
        press(held, handleAt(10));
        send(held, "pointermove", { x: 300, y: 60 }, "mouse");
        press(held, { x: 300, y: 60 });
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();
        send(window, "pointerup", at(11), "mouse");
        await flush();
        expect(addLink).not.toHaveBeenCalled();
    });

    it("is let go when a menu opens, which may keep the release", async () => {
        const { addLink } = renderInDialog();
        const held = hoverHandle(10);
        press(held, handleAt(10));
        fireEvent.contextMenu(held);
        send(window, "pointermove", at(11), "mouse");
        expect(screen.queryByTestId("line-map-link-preview")).toBeNull();
        send(window, "pointerup", at(11), "mouse");
        await flush();
        expect(addLink).not.toHaveBeenCalled();
    });

    it("leaves the dot's own drag alone: it still sets the date, and links nothing", async () => {
        const { addLink, changeTask } = renderInDialog();
        hoverHandle(10);
        press(dot(10), at(10));
        send(dot(10), "pointermove", { x: at(10).x + 70, y: at(10).y }, "mouse");
        expect(handle(10)).toBeNull();
        send(dot(10), "pointerup", { x: at(10).x + 70, y: at(10).y }, "mouse");
        await flush();
        expect(changeTask).toHaveBeenCalledTimes(1);
        expect(addLink).not.toHaveBeenCalled();
    });
});
