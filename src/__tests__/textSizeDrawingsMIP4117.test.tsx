/**
 * The drawings (line map, velocity chart) grow as a whole with the browser's text size (MIP-4117):
 * laid out in the units of the default size, shown `textScale()` times as large. What lies over a
 * map (the link handle) and what comes from the pointer are converted. jsdom has no layout, so
 * the look is checked by pictures.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskVelocityChart } from "../features/tasks/components/dashboard/TaskVelocityChart";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { HANDLE_R } from "../features/tasks/diagram/views/lineMap/LineMapLinkUi";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import type { VelocityPoint } from "../features/tasks/services/loadTaskVelocity";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card/parts", () => ({
    AssigneeAvatar: ({ name }: { name?: string | null }) => <span>{name}</span>,
}));
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: ({ footer }: { footer?: React.ReactNode }) => (
        <div data-testid="task-card">{footer}</div>
    ),
}));

const TODAY = "2026-12-07"; // a Monday

const row = (id: number, due: string | null, extra: Partial<TaskTableProps> = {}) =>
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
        ...extra,
    }) as unknown as TaskTableProps;

const edge = (dependencyId: number, blockerTaskId: number, blockedTaskId: number) => ({
    dependencyId,
    blockerTaskId,
    blockedTaskId,
    otherStatus: { status: "Open" } as never,
});

/** 10 blocks 11; 12 stands alone. */
const graphOf = (): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        { ...row(1, "2026-12-30"), isMilestone: true } as TaskTableProps,
        row(10, "2026-12-09"),
        row(11, "2026-12-14"),
        row(12, "2026-12-11"),
    ],
    externalTasks: [],
    dependencyEdges: [edge(1, 10, 11)],
});

const dataOf = (graph: TaskGraph) =>
    ({
        graph,
        changeTask: vi.fn(),
        openPreview: vi.fn(),
        setError: vi.fn(),
        addLink: vi.fn().mockResolvedValue(77),
        removeLink: vi.fn().mockResolvedValue(true),
        refresh: vi.fn().mockResolvedValue(null),
    }) as unknown as TaskGraphData;

const renderView = (data = dataOf(graphOf())) => {
    const schedule = computeSchedule(data.graph!, TODAY);
    const view = render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView data={data} hideClosed={false} schedule={schedule} />
            </I18nProvider>
        </CssVarsProvider>
    );
    return {
        ...view,
        data,
        add: data.addLink as ReturnType<typeof vi.fn>,
        remove: data.removeLink as ReturnType<typeof vi.fn>,
    };
};

/** jsdom keeps no `pointerType` on its pointer events. */
const pointer = (
    el: EventTarget,
    type: "down" | "move" | "up" | "cancel" | "over" | "out",
    at: { x: number; y: number }
) => {
    const event = new MouseEvent(`pointer${type}`, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: at.x,
        clientY: at.y,
    });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    act(() => void el.dispatchEvent(event));
};

const stop = (c: HTMLElement, id: number) => c.querySelector(`g[data-stop="${id}"]`) as Element;
/** Where a task's dot is drawn (the SVG sits at 0,0 in jsdom). */
const at = (c: HTMLElement, id: number) => {
    const circle = c.querySelector(`[data-dot="${id}"] circle`)!;
    return { x: Number(circle.getAttribute("cx")), y: Number(circle.getAttribute("cy")) };
};
const handleOf = (c: HTMLElement, id: number) => {
    // Point at the stop again: a drop takes the handle away.
    pointer(stop(c, id), "out", { x: 0, y: 0 });
    pointer(stop(c, id), "over", { x: 0, y: 0 });
    return c.querySelector(`[data-link-handle="${id}"]`) as Element;
};
/** The browser's "Very large": a 24px root instead of 16. */
const LARGE = 1.5;
const textSize = (px: number) => (document.documentElement.style.fontSize = `${px}px`);

const flush = () => act(async () => {});
const map = (c: HTMLElement) => c.querySelector<SVGSVGElement>('svg[role="group"]')!;
const units = (svg: SVGSVGElement) => svg.getAttribute("viewBox")!.split(" ").map(Number);

beforeEach(() => textSize(16));
afterEach(() => textSize(16));

describe("the line map", () => {
    const sizeAt = (px: number) => {
        textSize(px);
        const { container, unmount } = renderView();
        const svg = map(container);
        const out = {
            units: units(svg),
            width: parseFloat(svg.style.width),
            height: parseFloat(svg.style.height),
            words: [...svg.querySelectorAll("text")].map((t) => t.getAttribute("font-size")),
        };
        unmount();
        return out;
    };

    it("is one drawing, shown larger", () => {
        const normal = sizeAt(16);
        const large = sizeAt(24);
        expect([normal.width, normal.height]).toEqual(normal.units.slice(2));
        expect(large.units[3]).toBe(normal.units[3]);
        expect(large.width).toBeCloseTo(large.units[2] * LARGE);
        expect(large.height).toBeCloseTo(normal.height * LARGE);
        expect(large.words).toEqual(normal.words);
    });

    it("keeps the link handle on its dot, and a drop lands where the pointer is", async () => {
        textSize(24);
        const { container, add } = renderView();
        const onScreen = (id: number) => {
            const p = at(container, id);
            return { x: p.x * LARGE, y: p.y * LARGE };
        };
        const handle = handleOf(container, 11) as HTMLElement;
        const dot = at(container, 11);
        expect(parseFloat(handle.style.left)).toBeCloseTo((dot.x + 13) * LARGE - HANDLE_R);
        expect(parseFloat(handle.style.top)).toBeCloseTo((dot.y - 12) * LARGE - HANDLE_R);

        pointer(handle, "down", onScreen(11));
        pointer(window, "move", { x: onScreen(12).x + 6, y: onScreen(12).y });
        pointer(window, "move", onScreen(12));
        pointer(window, "up", onScreen(12));
        await flush();
        expect(add).toHaveBeenCalledWith(11, 12);
    });
});

describe("the velocity chart", () => {
    const point = (date: string): VelocityPoint =>
        ({ date, created: 3, started: 2, closed: 1, updated: 4 }) as VelocityPoint;
    const sizeAt = (px: number) => {
        textSize(px);
        const { container, unmount } = render(
            <CssVarsProvider>
                <TaskVelocityChart
                    data={[point("2026-07-01"), point("2026-07-02")]}
                    granularity="day"
                    isDark={false}
                    textMuted="#888888"
                    textSecondary="#666666"
                />
            </CssVarsProvider>
        );
        const svg = container.querySelector('svg[role="img"]')!;
        const out = {
            units: units(svg as SVGSVGElement),
            width: Number(svg.getAttribute("width")),
            height: Number(svg.getAttribute("height")),
        };
        unmount();
        return out;
    };

    it("is one drawing, shown larger", () => {
        const normal = sizeAt(16);
        const large = sizeAt(24);
        expect([normal.width, normal.height]).toEqual(normal.units.slice(2));
        expect(large.height).toBe(normal.height * LARGE);
        expect(large.width).toBeCloseTo(large.units[2] * LARGE);
    });
});
