/**
 * The project's Line map (MIP-3138). Layout at 1440 / 390 px, light and dark, `en` and `ja` is
 * checked in a browser, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { projectStandings } from "../features/tasks/diagram/utils/milestoneVerdict";
import { projectLineMap } from "../features/tasks/diagram/utils/projectLineMap";
import { ProjectLineMapRows } from "../features/tasks/diagram/views/projectLineMap/ProjectLineMapRows";
import ProjectLineMapView from "../features/tasks/diagram/views/ProjectLineMapView";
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
    todayCalendarIso: () => "2026-12-12",
}));
// The card itself is the `#` mention's and needs the app's providers.
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: (p: { displayId: string }) => (
        <div data-testid="task-card">{p.displayId}</div>
    ),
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

/** Milestones `[id, due]`, each with one open task `id + 1`; `links` are `[blocker, blocked]`
 *  milestones, joined by their tasks. */
const makeGraph = (
    milestones: Array<[number, string | null]>,
    links: Array<[number, number]>
): TaskGraph => ({
    kind: "milestones",
    rootTaskId: -1,
    tasks: milestones.map(([id, dueDate]) =>
        row({ id, isMilestone: true, milestoneId: id, dueDate, effortLevel: null })
    ),
    externalTasks: [],
    dependencyEdges: [],
    milestoneProgress: new Map(),
    milestoneWork: {
        tasksByMilestone: new Map(
            milestones.map(([id]) => [id, [row({ id: id + 1, parentTaskId: id })]])
        ),
        dependencyEdges: links.map(([a, b], i) => ({
            dependencyId: i,
            blockerTaskId: a + 1,
            blockedTaskId: b + 1,
            otherStatus: { status: "Open" } as never,
        })),
    },
});

/** 10 (Dec 13) → 20 (Dec 27); 30 (Jan 10) → 40 (Dec 27), a date the wrong way; 50 and 60 alone. */
const graph = makeGraph(
    [
        [10, "2026-12-13"],
        [20, "2026-12-27"],
        [30, "2027-01-10"],
        [40, "2026-12-27"],
        [50, "2026-12-30"],
        [60, null],
    ],
    [
        [10, 20],
        [30, 40],
    ]
);

const model = (g: TaskGraph) => projectLineMap(projectStandings(g, "2026-12-12", new Map()).rows);

const wrap = (ui: React.ReactElement) =>
    render(<CssVarsProvider theme={buildJoyTheme("purple")}>{ui}</CssVarsProvider>);
const view = (g: TaskGraph = graph, onOpenMilestone = vi.fn()) =>
    wrap(
        <ProjectLineMapView
            data={{ graph: g, error: null, setError: vi.fn() } as unknown as TaskGraphData}
            schedule={{} as never}
            hideClosed
            onOpenMilestone={onOpenMilestone}
        />
    );

describe("what goes on the project's Line map", () => {
    it("puts linked milestones on it and lists the rest, by date", () => {
        const m = model(graph);
        expect(m.linked).toBe(4);
        expect(m.onMap.map((r) => r.taskId)).toEqual([10, 20, 40, 30]);
        expect(m.unlinked.map((r) => r.taskId)).toEqual([50, 60]);
        expect(m.noDate).toEqual([]);
    });

    it("draws a line forward in time only, and marks a link whose dates are the wrong way", () => {
        const m = model(graph);
        expect(m.early).toEqual([{ from: 30, to: 40, early: true }]);
        expect(m.map.lines.map((l) => l.taskIds)).toContainEqual([10, 20]);
        expect(m.map.lines.every((l) => !(l.taskIds.includes(30) && l.taskIds.includes(40)))).toBe(
            true
        );
        expect(m.links).toHaveLength(2);
    });

    it("lays out two milestones that wait on each other", () => {
        const m = model(
            makeGraph(
                [
                    [10, "2026-12-13"],
                    [20, "2026-12-27"],
                ],
                [
                    [10, 20],
                    [20, 10],
                ]
            )
        );
        expect(m.links.map((l) => [l.from, l.to, l.early])).toEqual(
            expect.arrayContaining([
                [10, 20, false],
                [20, 10, true],
            ])
        );
        expect(m.map.stops).toHaveLength(2);
    });

    it("lists a linked milestone with no date instead of placing it", () => {
        const m = model(
            makeGraph(
                [
                    [10, null],
                    [20, "2026-12-27"],
                ],
                [[10, 20]]
            )
        );
        expect(m.noDate.map((r) => r.taskId)).toEqual([10]);
        expect(m.onMap.map((r) => r.taskId)).toEqual([20]);
        expect(m.links).toEqual([]);
    });
});

describe("the project's Line map view", () => {
    it("comes before Runway among the project's views", () => {
        expect(PROJECT_SCHEDULE_VIEWS.map((v) => v.id)).toEqual(["lineMap", "workload", "runway"]);
    });

    it("says in one line how many are linked, and names the dates that cannot both hold", () => {
        view();
        expect(screen.getByTestId("project-line-map-headline").textContent).toBe(
            "4 of 6 open milestones are linked to another one"
        );
        expect(screen.getByTestId("project-line-map-early").textContent).toBe(
            "T-40 is due Dec 27, before T-30 that it waits on (due Jan 10)."
        );
    });

    it("opens a milestone's task graph from a stop and from a listed title", () => {
        const open = vi.fn();
        const { container } = view(graph, open);
        fireEvent.keyDown(container.querySelector('[data-stop="10"]')!, { key: "Enter" });
        const list = screen.getByTestId("project-line-map-unlinked");
        fireEvent.click(
            within(list).getByRole("button", { name: "Open the task graph of Item 50" })
        );
        expect(open.mock.calls).toEqual([[10], [50]]);
    });

    it("shows a tap's card first and opens on the second tap", () => {
        const open = vi.fn();
        const { container } = view(graph, open);
        const stop = container.querySelector('[data-stop="10"]')!;
        const down = new MouseEvent("pointerdown", { bubbles: true });
        Object.defineProperty(down, "pointerType", { value: "touch" });
        fireEvent(stop, down);
        fireEvent.click(stop);
        expect(screen.getByTestId("task-card").textContent).toBe("T-10");
        expect(open).not.toHaveBeenCalled();
    });

    it("keeps a title clear of a link that crosses over its row", () => {
        // 30 → 40 → 50 on one row, 10 → 20 above it, and 30 also blocks 20: that link passes
        // just over 40.
        const { container } = view(
            makeGraph(
                [
                    [10, "2026-12-13"],
                    [20, "2027-01-21"],
                    [30, "2026-12-22"],
                    [40, "2026-12-30"],
                    [50, "2027-02-10"],
                ],
                [
                    [10, 20],
                    [30, 40],
                    [40, 50],
                    [30, 20],
                ]
            )
        );
        const side = (id: number) => {
            const stop = container.querySelector(`[data-stop="${id}"]`)!;
            const dot = Number(stop.querySelector("circle")!.getAttribute("cy"));
            return Number(stop.querySelector("text")!.getAttribute("y")) > dot ? "below" : "above";
        };
        expect(side(40)).toBe("below");
        expect(side(50)).toBe("above");
    });

    it("draws no map when nothing is linked, and lists every milestone", () => {
        const { container } = view(makeGraph([[10, "2026-12-13"]], []));
        expect(screen.getByTestId("project-line-map-headline").textContent).toBe(
            "No open milestone is linked to another one"
        );
        expect(container.querySelector("[data-stop]")).toBeNull();
        expect(screen.queryByTestId("project-line-map-key")).toBeNull();
        expect(screen.getByTestId("project-line-map-unlinked")).toBeTruthy();
    });

    it("turns upright as one row per linked milestone", () => {
        const m = model(graph);
        const { container } = wrap(
            <ProjectLineMapRows
                model={{ ...m, rowById: new Map() }}
                rtl={false}
                shared={
                    {
                        card: { cardId: null },
                        words: {
                            text: { mapLabel: "map" },
                            title: () => "t",
                            dueText: () => "d",
                            linkText: () => "l",
                            runway: { openGraph: "{title}", verdicts: {} },
                        },
                        open: vi.fn(),
                        cardOf: vi.fn(),
                    } as never
                }
            />
        );
        expect(screen.getAllByRole("listitem")).toHaveLength(4);
        expect(container.querySelectorAll("path[data-link]")).toHaveLength(2);
    });
});

describe("the words", () => {
    const keysOf = (o: object, prefix = ""): string[] =>
        Object.entries(o).flatMap(([k, v]) =>
            typeof v === "object" ? keysOf(v as object, `${prefix}${k}.`) : [`${prefix}${k}`]
        );
    const english = en.tasks.diagram.projectLineMap;

    it.each([
        ["ja", ja],
        ["zh", zh],
        ["es", es],
        ["fr", fr],
        ["hi", hi],
        ["ar", ar],
    ])("are all translated in %s", (_name, locale) => {
        const other = (locale as unknown as typeof en).tasks.diagram.projectLineMap;
        expect(keysOf(other)).toEqual(keysOf(english));
    });
});
