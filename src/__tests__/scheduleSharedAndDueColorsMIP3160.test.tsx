/**
 * MIP-3160: "How sure is this?" says when one person's tasks share their days, and the Workload
 * view keeps red for overdue and greys for the other due windows.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule, workSpan } from "../features/tasks/diagram/utils/computeSchedule";
import { sharedPersonCount } from "../features/tasks/diagram/utils/lineMapFacts";
import { DUE_COLOR, dueFill, dueStripe } from "../features/tasks/diagram/views/dueColors";
import LineMapView from "../features/tasks/diagram/views/lineMap/LineMapView";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { I18nProvider } from "../i18n";
import { buildJoyTheme } from "../theme/purplePalette";
import { g } from "../theme/tokens";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => null,
}));
vi.mock("react-virtuoso", () => ({
    Virtuoso: () => <div />,
}));

// A Monday.
const TODAY = "2026-12-07";
type Spec = { id: number; who?: string | null; due?: string; effort?: string; status?: string };

const graphOf = (specs: Spec[], links: Array<[number, number]> = []): TaskGraph => {
    const row = (p: Spec) =>
        ({
            id: String(p.id),
            displayId: `T-${p.id}`,
            title: `Task number ${p.id}`,
            status: p.status ?? "Open",
            effortLevel: p.effort ?? "Moderate",
            dueDate: p.due ?? null,
            assigneeId: p.who === undefined ? "amy" : p.who,
            parentTaskId: null,
            isMilestone: false,
        }) as unknown as TaskTableProps;
    return {
        rootTaskId: 1,
        tasks: [
            { ...row({ id: 1, due: "2026-12-31" }), isMilestone: true } as TaskTableProps,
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

const count = (specs: Spec[], links?: Array<[number, number]>) =>
    sharedPersonCount(computeSchedule(graphOf(specs, links), TODAY));

describe("how many tasks share a person", () => {
    it("counts each task planned on the same days as another of the same person", () => {
        expect(count([{ id: 2 }, { id: 3 }])).toBe(2);
        expect(count([{ id: 2 }, { id: 3 }, { id: 4 }])).toBe(3);
    });

    it("leaves out other people and tasks nobody has", () => {
        expect(count([{ id: 2 }, { id: 3, who: "bo" }])).toBe(0);
        expect(
            count([
                { id: 2, who: null },
                { id: 3, who: null },
            ])
        ).toBe(0);
    });

    it("leaves out tasks that queue on a link, or are days apart", () => {
        expect(count([{ id: 2 }, { id: 3 }], [[2, 3]])).toBe(0);
        expect(
            count([
                { id: 2, due: "2026-12-09" },
                { id: 3, due: "2026-12-24" },
            ])
        ).toBe(0);
    });

    it("finds a long task that covers two short ones", () => {
        expect(
            count([
                { id: 2, effort: "Extensive", due: "2026-12-18" },
                { id: 3, effort: "Minimal", due: "2026-12-15" },
                { id: 4, effort: "Minimal", due: "2026-12-17" },
            ])
        ).toBe(3);
    });

    it("spans a task's days of work up to its finish, and not before it can start", () => {
        const s = computeSchedule(graphOf([{ id: 2, effort: "High", due: "2026-12-16" }]), TODAY);
        const span = workSpan(s.byId.get(2)!)!;
        expect(span[1] - span[0]).toBe(2);
        const soon = computeSchedule(graphOf([{ id: 2, effort: "High", due: TODAY }]), TODAY);
        const today = workSpan(soon.byId.get(2)!)!;
        expect(today[0]).toBe(today[1]);
    });

    it("counts only working days back from a due date on a weekend", () => {
        // Due Saturday the 19th with two days of work: Thursday and Friday.
        const s = computeSchedule(graphOf([{ id: 2, due: "2026-12-19" }]), TODAY);
        const span = workSpan(s.byId.get(2)!)!;
        expect(span[1] - span[0]).toBe(2);
    });
});

describe("the line under the Line map and Runway", () => {
    const show = (View: typeof LineMapView | typeof RunwayView, graph: TaskGraph) =>
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <I18nProvider>
                    <View
                        data={{ graph } as unknown as TaskGraphData}
                        schedule={computeSchedule(graph, TODAY)}
                        hideClosed
                    />
                </I18nProvider>
            </CssVarsProvider>
        );
    const shared = graphOf([{ id: 2 }, { id: 3 }]);
    const apart = graphOf([{ id: 2 }, { id: 3, who: "bo" }]);

    it.each([
        ["Line map", LineMapView],
        ["Runway", RunwayView],
    ] as const)("%s says it only when tasks share a person", (_name, View) => {
        const first = show(View, shared);
        expect(screen.getByTestId("shared-person")).toHaveTextContent(
            "2 tasks share a person; dates may be early"
        );
        first.unmount();
        show(View, apart);
        expect(screen.queryByTestId("shared-person")).toBeNull();
    });
});

describe("Workload's due colours", () => {
    it("keeps red for overdue, and no blue or amber", () => {
        expect(DUE_COLOR.overdue).toBe(g.danger.solid);
        for (const bucket of ["today", "week", "later", "none"] as const) {
            expect(DUE_COLOR[bucket]).toContain(g.text.primary);
        }
        const all = Object.values(DUE_COLOR).join(" ");
        expect(all).not.toContain(g.info.solid);
        expect(all).not.toContain(g.warning.solid);
    });

    it("draws No date hollow", () => {
        expect(dueFill("none")).toHaveProperty("border");
        expect(dueFill("none")).not.toHaveProperty("background");
        expect(dueStripe("none")).toContain("dotted");
        expect(dueStripe("week")).toContain("solid");
    });
});
