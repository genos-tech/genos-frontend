/**
 * The project's Runway and the milestone cards' chip (MIP-3136). Layout at 1440 / 390 px, light
 * and dark, `ja` is checked in a browser, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MilestoneNodeView } from "../features/tasks/diagram/components/MilestoneNodeCard";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph, TaskNodeData } from "../features/tasks/diagram/types";
import ProjectRunwayView from "../features/tasks/diagram/views/ProjectRunwayView";
import { PROJECT_SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../utils/calendarDate", async (orig) => ({
    ...(await orig<object>()),
    todayCalendarIso: () => "2026-12-14",
}));
vi.mock("../hooks/tasks/useProjectStatuses", () => ({
    useProjectStatuses: () => ({ statuses: [], loaded: true, failed: false }),
}));

type T = Omit<Partial<TaskTableProps>, "id" | "parentTaskId"> & {
    id: number;
    parentTaskId?: number;
};
const row = (t: T): TaskTableProps =>
    ({
        displayId: `T-${t.id}`,
        title: `Item ${t.id}`,
        status: "Open",
        effortLevel: "Minimal",
        priority: null,
        dueDate: null,
        startDate: null,
        projectId: 1,
        tags: [],
        isMilestone: false,
        ...t,
        id: String(t.id),
        parentTaskId: t.parentTaskId == null ? null : String(t.parentTaskId),
    }) as unknown as TaskTableProps;

const ms = (id: number, dueDate: string | null) =>
    row({ id, isMilestone: true, milestoneId: id, dueDate, effortLevel: null });

const graph: TaskGraph = {
    kind: "milestones",
    rootTaskId: -1,
    tasks: [ms(10, "2026-12-30"), ms(20, "2026-12-11"), ms(30, null)],
    externalTasks: [],
    dependencyEdges: [],
    milestoneProgress: new Map([
        [10, { total: 4, closed: 3 }],
        [20, { total: 2, closed: 1 }],
    ]),
    milestoneWork: {
        tasksByMilestone: new Map([
            [10, [row({ id: 11, parentTaskId: 10 })]],
            [20, [row({ id: 21, parentTaskId: 20 })]],
            [30, []],
        ]),
        dependencyEdges: [],
    },
};

const data = { graph, error: null, setError: vi.fn() } as unknown as TaskGraphData;
const wrap = (ui: React.ReactElement) =>
    render(<CssVarsProvider theme={buildJoyTheme("purple")}>{ui}</CssVarsProvider>);
const view = (onOpenMilestone = vi.fn()) =>
    wrap(
        <ProjectRunwayView
            data={data}
            schedule={{} as never}
            hideClosed
            onOpenMilestone={onOpenMilestone}
        />
    );

describe("the project's Runway", () => {
    it("is a project graph's schedule view, with its own verdicts", () => {
        expect(PROJECT_SCHEDULE_VIEWS.find((v) => v.id === "runway")?.ownSummary).toBe(true);
    });

    it("says how the project stands in one line", () => {
        view();
        expect(screen.getByTestId("project-headline").textContent).toBe(
            "1 of 3 milestones on track, 1 late"
        );
        expect(screen.getByText("4 of 6 tasks closed")).toBeTruthy();
        expect(screen.getByText("Next due: Dec 30 (1 milestone)")).toBeTruthy();
    });

    it("draws each milestone with its progress, date and verdict", () => {
        const { container } = view();
        const late = container.querySelector<HTMLElement>('[data-milestone-row="20"]')!;
        expect(within(late).getByText("Late")).toBeTruthy();
        expect(within(late).getByText("1 of 2 closed")).toBeTruthy();
        expect(within(late).getByText("Due Dec 11")).toBeTruthy();
        expect(within(late).getByText("Earliest finish ~Dec 14")).toBeTruthy();
    });

    // MIP-3153: the same line as in a task graph's Runway, red past it.
    it("draws the milestone's line, with its spare days over it", () => {
        const { container } = view();
        const late = container.querySelector<HTMLElement>('[data-milestone-row="20"]')!;
        expect(late.querySelector("[data-finish-line]")).not.toBeNull();
        expect(late.querySelector('[data-spare-fill="over"]')).not.toBeNull();
        expect(within(late).getByText("1 day over")).toBeTruthy();
        expect(screen.getAllByTestId("project-spare-column").length).toBeGreaterThan(0);
    });

    it("draws an estimated finish dashed, as a milestone's own Runway does", () => {
        view();
        const fills = [...document.querySelectorAll("[data-spare-fill]")];
        expect(fills.length).toBeGreaterThan(0);
        for (const fill of fills) expect(getComputedStyle(fill).borderStyle).toContain("dashed");
    });

    it("says how many tasks wait where that is the verdict, not on every row", () => {
        view();
        for (const row of document.querySelectorAll<HTMLElement>("[data-milestone-row]"))
            expect(/tasks wait|task waits/.test(row.textContent ?? "")).toBe(
                /Only waiting/.test(row.textContent ?? "")
            );
    });

    // MIP-3151: a key the eye can use. "Late" and "Will miss" are not the same red block, and
    // the two greys are one "Can't judge yet".
    it("counts both kinds that cannot be judged as one in the key", () => {
        view();
        const key = screen.getByTestId("project-key");
        expect(within(key).getByText("Can’t judge yet")).toBeTruthy();
        expect(within(key).queryByText("No due date")).toBeNull();
        expect(within(key).queryByText("No open tasks")).toBeNull();
    });

    it("folds what cannot be judged until asked for", () => {
        const { container } = view();
        const group = screen.getByRole("button", { name: /Can’t judge yet/, expanded: false });
        expect(group.getAttribute("aria-expanded")).toBe("false");
        expect(container.querySelector('[data-milestone-row="30"]')).toBeNull();
        fireEvent.click(group);
        expect(container.querySelector('[data-milestone-row="30"]')).not.toBeNull();
    });

    it("goes down to a milestone's own task graph from its title", () => {
        const open = vi.fn();
        view(open);
        fireEvent.click(screen.getByRole("button", { name: "Open the task graph of Item 10" }));
        expect(open).toHaveBeenCalledWith(10);
    });
});

describe("a milestone card in the milestone graph", () => {
    const card = (dueDate: string, milestoneGraph = true) => {
        const node: TaskNodeData = {
            task: ms(10, dueDate),
            isRoot: false,
            isCurrentPreview: false,
            isMilestone: true,
            isExternal: false,
            milestoneGraph: milestoneGraph || undefined,
            milestoneWork: {
                tasks: [row({ id: 11, parentTaskId: 10 })],
                dependencyEdges: [],
            },
            // 9 of 10 closed with most of the time gone: the old rule's "On track".
            closedDescendantCount: 9,
            totalDescendantCount: 10,
            openBlockerCount: 0,
            onChange: vi.fn(),
            onAddSubtask: vi.fn(),
            onDelete: vi.fn(),
            onOpenPreview: vi.fn(),
        };
        return wrap(<MilestoneNodeView data={node} />);
    };

    it("gives Runway's verdict, and no expected-by-today marker", () => {
        card("2026-12-11");
        expect(screen.getByTestId("node-health").textContent).toBe("Late");
        expect(screen.queryByTestId("node-expected-marker")).toBeNull();
    });
});

describe("the words", () => {
    const keysOf = (o: object, prefix = ""): string[] =>
        Object.entries(o).flatMap(([k, v]) =>
            typeof v === "object" ? keysOf(v as object, `${prefix}${k}.`) : [`${prefix}${k}`]
        );
    const english = en.tasks.diagram.projectRunway;

    it.each([
        ["ja", ja],
        ["zh", zh],
        ["es", es],
        ["fr", fr],
        ["hi", hi],
        ["ar", ar],
    ])("are all translated in %s", (_name, locale) => {
        const other = (locale as unknown as typeof en).tasks.diagram.projectRunway;
        expect(keysOf(other)).toEqual(keysOf(english));
    });
});
