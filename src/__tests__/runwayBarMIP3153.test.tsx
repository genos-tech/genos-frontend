/**
 * The Runway bar (MIP-3153): one "must finish by here" line in every row, red past it and grey
 * before it, the same colour for "No spare day" as the headline, and no dotted underlines on
 * rows. Where the line stands is checked in a browser: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import { spareDaysOf } from "../features/tasks/diagram/utils/milestoneSpare";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { spareColor } from "../features/tasks/diagram/views/spareStyle";
import { buildJoyTheme } from "../theme/purplePalette";
import { g } from "../theme/tokens";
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

const task = (t: Partial<Omit<TaskTableProps, "id">> & { id: number }): TaskTableProps =>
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

const under = "1" as never;
// Target Mon Dec 7 (today): T-2 fits exactly, T-3 is late, T-4 is due after.
const graph: TaskGraph = {
    rootTaskId: 1,
    tasks: [
        task({ id: 1, isMilestone: true, dueDate: "2026-12-07", effortLevel: null as never }),
        task({ id: 2, parentTaskId: under }),
        task({ id: 3, parentTaskId: under, dueDate: "2026-12-02" }),
        task({ id: 4, parentTaskId: under, status: "Closed", dueDate: "2026-12-03" }),
    ],
    externalTasks: [],
    dependencyEdges: [],
};

const view = () => {
    const data = {
        graph,
        error: null,
        setError: vi.fn(),
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
    } as unknown as TaskGraphData;
    return render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <RunwayView
                data={data}
                hideClosed={false}
                schedule={computeSchedule(graph, "2026-12-07")}
            />
        </CssVarsProvider>
    );
};
const row = (id: number) => document.querySelector<HTMLElement>(`[data-runway-row="${id}"]`)!;

describe("the Runway bar", () => {
    it("draws the line in every open row, with red past it or nothing when it just fits", () => {
        view();
        expect(row(2).querySelector("[data-finish-line]")).not.toBeNull();
        expect(row(2).querySelector("[data-spare-fill]")).toBeNull();
        expect(row(3).querySelector("[data-finish-line]")).not.toBeNull();
        expect(row(3).querySelector('[data-spare-fill="over"]')).not.toBeNull();
        expect(row(4).querySelector("[data-finish-line]")).toBeNull();
    });

    it("paints No spare day plainly but stronger than spare days", () => {
        // Amber is "waiting" only (MIP-3160): no spare day is plain, stronger text.
        expect(spareColor(0)).toBe(g.text.primary);
        expect(spareColor(-1)).toBe(g.danger.text);
        expect(spareColor(1)).toBe(g.text.secondary);
        expect(spareColor(9)).toBe(g.text.secondary);
    });

    it("draws no dotted underline on a row's words", () => {
        view();
        for (const tip of row(3).querySelectorAll("[data-infotip]")) {
            expect(getComputedStyle(tip).textDecorationStyle).not.toBe("dotted");
        }
        // The column name keeps it: that is where the line is explained.
        const head = screen.getByRole("button", { name: "Spare days" });
        expect(getComputedStyle(head).textDecorationStyle).toBe("dotted");
    });
});

describe("a milestone's spare days", () => {
    const of = spareDaysOf;
    it("counts working days from the earliest finish to the date", () => {
        expect(of({ verdict: "ok", due: "2026-12-23", finish: "2026-12-22" })).toBe(1);
        expect(of({ verdict: "miss", due: "2026-12-15", finish: "2026-12-23" })).toBe(-6);
        expect(of({ verdict: "late", due: "2026-12-11", finish: "2026-12-14" })).toBe(-1);
    });

    it("keeps a missed weekend date over, not at no spare day", () => {
        expect(of({ verdict: "late", due: "2026-12-13", finish: "2026-12-11" })).toBe(-1);
    });

    it("has no figure where the row gives no finish", () => {
        expect(of({ verdict: "wait", due: "2026-12-23", finish: "2026-12-22" })).toBeNull();
        expect(of({ verdict: "noDate", due: null, finish: null })).toBeNull();
        expect(of({ verdict: "miss", due: "2026-12-15", finish: null })).toBeNull();
    });
});
