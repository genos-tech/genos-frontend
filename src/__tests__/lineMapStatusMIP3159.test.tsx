/**
 * The Line map shows a task's status without words (MIP-3159): colour and pattern of its line,
 * shape of its dot. Red is for late only, the line that sets the end date is thicker.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import type { MilestoneVerdict } from "../features/tasks/diagram/utils/milestoneVerdict";
import type { TaskInfo } from "../features/tasks/diagram/views/lineMap/lineMapModel";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import {
    LATE_COLOR,
    LOOK_COLOR,
    lookOf,
} from "../features/tasks/diagram/views/lineMap/statusLook";
import { VerdictDot } from "../features/tasks/diagram/views/projectLineMap/VerdictDot";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => null,
}));

const TODAY = "2026-12-07";
type Spec = { id: number; status?: string; due?: string; effort?: string };

const graphOf = (specs: Spec[], links: Array<[number, number]>, due: string): TaskGraph => {
    const row = (p: Spec) =>
        ({
            id: String(p.id),
            displayId: `T-${p.id}`,
            title: `Task number ${p.id}`,
            status: p.status ?? "Open",
            effortLevel: p.effort ?? "Moderate",
            dueDate: p.due ?? null,
            parentTaskId: null,
            isMilestone: false,
        }) as unknown as TaskTableProps;
    return {
        rootTaskId: 1,
        tasks: [
            { ...row({ id: 1, due }), isMilestone: true } as TaskTableProps,
            ...specs.map(row),
        ],
        externalTasks: [],
        dependencyEdges: links.map(([blockerTaskId, blockedTaskId], i) => ({
            dependencyId: i,
            blockerTaskId,
            blockedTaskId,
            otherStatus: { status: "Open" } as never,
        })),
    };
};

const show = (graph: TaskGraph, hideClosed = true) =>
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <I18nProvider>
                <LineMapView
                    data={{ graph } as unknown as TaskGraphData}
                    hideClosed={hideClosed}
                    schedule={computeSchedule(graph, TODAY)}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

describe("the look of a status", () => {
    const task = (status: string, group: "now" | "waiting", done = false) =>
        ({ status, done, scheduled: { group } }) as unknown as TaskInfo;

    it("follows the status, and what still blocks an open task", () => {
        expect(lookOf(task("Open", "now"))).toBe("todo");
        expect(lookOf(task("WIP", "now"))).toBe("doing");
        expect(lookOf(task("Pending", "now"))).toBe("waiting");
        expect(lookOf(task("Blocked", "now"))).toBe("waiting");
        expect(lookOf(task("Open", "waiting"))).toBe("waiting");
        expect(lookOf(task("Closed", "now", true))).toBe("done");
    });

    it("stays in progress while a blocker is open: somebody is on it", () => {
        expect(lookOf(task("WIP", "waiting"))).toBe("doing");
    });

    it("uses red for late only", () => {
        expect(Object.values(LOOK_COLOR)).not.toContain(LATE_COLOR);
        expect(new Set(Object.values(LOOK_COLOR)).size).toBe(4);
    });
});

describe("the map", () => {
    const graph = graphOf(
        [
            { id: 10, status: "WIP", effort: "Extensive" },
            { id: 11, effort: "Extensive" },
            { id: 20, due: "2026-12-04" },
            { id: 30 },
            { id: 40, status: "Closed", due: "2026-12-04" },
        ],
        [[10, 11]],
        "2026-12-16"
    );
    const lookAt = (c: HTMLElement, id: number) =>
        c.querySelector(`[data-dot="${id}"] [data-look]`)?.getAttribute("data-look");
    const work = (c: HTMLElement, id: number) =>
        [...c.querySelectorAll(`line[data-work="${id}"]`)].map((el) => ({
            stroke: el.getAttribute("stroke"),
            width: Number(el.getAttribute("stroke-width")),
            dotted: el.hasAttribute("stroke-dasharray"),
        }));

    it("gives every status its own shape", () => {
        const { container } = show(graph, false);
        expect([10, 11, 20, 30, 40].map((id) => lookAt(container, id))).toEqual([
            "doing",
            "waiting",
            "late",
            "todo",
            "done",
        ]);
    });

    it("draws only the part past the due date red, and keeps the dots of a waiting line", () => {
        const { container } = show(graph);
        expect(work(container, 10).map((l) => l.stroke)).toEqual([LOOK_COLOR.doing]);
        // Ends Dec 18, the milestone is due on Dec 16.
        const waiting = work(container, 11);
        expect(waiting.map((l) => l.stroke)).toEqual([LOOK_COLOR.waiting, LATE_COLOR]);
        expect(waiting.every((l) => l.dotted)).toBe(true);
    });

    it("draws the line that sets the end date thicker, with one flag at its end", () => {
        const { container } = show(graph);
        expect(work(container, 10)[0].width).toBeGreaterThan(work(container, 30)[0].width);
        const flags = container.querySelectorAll('[data-stop] [data-testid="finish-flag"]');
        expect(flags).toHaveLength(1);
        expect(flags[0].closest("[data-stop]")?.getAttribute("data-stop")).toBe("11");
    });

    it("says the status in a stop's name, also when the dot only says late", () => {
        show(graph);
        expect(screen.getByRole("button", { name: /T-10,.*In progress/ })).toBeTruthy();
        expect(screen.getByRole("button", { name: /T-20,.*Late, Not started/ })).toBeTruthy();
    });

    it("has a key of one or two words, and Done only while closed tasks show", () => {
        const { unmount } = show(graph);
        const key = () => within(screen.getByTestId("line-map-key"));
        for (const word of ["Not started", "In progress", "Waiting", "Late", "Estimated"])
            expect(key().getByText(word)).toBeTruthy();
        expect(key().queryByText("Done")).toBeNull();
        unmount();
        show(graph, false);
        expect(key().getByText("Done")).toBeTruthy();
    });
});

describe("a milestone's dot on the project map", () => {
    const lookOfVerdict = (verdict: MilestoneVerdict) => {
        const { container } = render(
            <svg>
                <VerdictDot cx={8} cy={8} r={6} verdict={verdict} />
            </svg>
        );
        return container.querySelector("[data-look]")?.getAttribute("data-look") ?? "ring";
    };
    it("tells late from will miss its date by shape", () => {
        expect(lookOfVerdict("late")).toBe("late");
        expect(lookOfVerdict("miss")).toBe("ring");
        expect(lookOfVerdict("wait")).toBe("waiting");
    });
});
