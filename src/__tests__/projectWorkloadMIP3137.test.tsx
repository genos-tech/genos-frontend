/**
 * The project's Workload (MIP-3137): who carries how much of a project, milestone by milestone.
 * Layout at 1440 / 390 px, light and dark, `ja` and the hover card are checked in a browser,
 * not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildCapacityMap } from "../features/tasks/components/dashboard/taskHomeHelpers";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { buildProjectWorkload } from "../features/tasks/diagram/views/projectWorkloadModel";
import { PROJECT_SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import WorkloadView from "../features/tasks/diagram/views/WorkloadView";
import { deriveEffectiveTasks } from "../features/tasks/utils/effectiveTasks";
import { WORKLOAD_GROUPING_KEY } from "../hooks/common/useWorkloadViewPreference";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("../features/tasks/components/card", () => ({ AssigneeAvatar: () => null }));

/** A Saturday. */
const TODAY = "2026-12-12";
const WORDS = { unassigned: "No one", noMilestone: "No milestone" };
const NAMES: Record<string, string> = { u1: "Aiko", u2: "Ben" };

type Row = {
    id: number;
    who?: string | null;
    effort?: string | null;
    parent?: number | null;
    status?: string;
    due?: string | null;
    milestoneId?: number;
};

const task = (r: Row) =>
    ({
        id: String(r.id),
        displayId: `APP-${r.id}`,
        title: `Task ${r.id}`,
        status: r.status ?? "Open",
        priority: "Normal",
        effortLevel: r.effort === undefined ? "Moderate" : r.effort,
        dueDate: r.due ?? null,
        assigneeId: r.who === undefined ? "u1" : r.who,
        assigneeName: r.who === null ? null : NAMES[r.who ?? "u1"],
        parentTaskId: r.parent == null ? null : String(r.parent),
        milestoneId: r.milestoneId ?? null,
        isMilestone: false,
        projectId: 1,
    }) as unknown as TaskTableProps;

const milestone = (id: number, due: string | null, status = "Open") =>
    ({
        ...task({ id, status, due, effort: null, milestoneId: id * 100 }),
        title: `Milestone ${id}`,
        isMilestone: true,
    }) as TaskTableProps;

const graphOf = (milestones: TaskTableProps[], tasks: TaskTableProps[]): TaskGraph => ({
    kind: "milestones",
    rootTaskId: -1,
    tasks: milestones,
    externalTasks: [],
    dependencyEdges: [],
    milestoneWork: {
        tasksByMilestone: new Map(),
        projectTasks: [...milestones, ...tasks],
        dependencyEdges: [],
    },
});

// Two dated milestones, one without a date, one closed, and two tasks in no milestone.
const TASKS = () => [
    task({ id: 11, parent: 10, effort: "Extensive" }),
    // Its own date is past; the colour follows the milestone's.
    task({ id: 12, parent: 10, who: "u2", effort: "Low", due: "2026-12-01" }),
    task({ id: 13, parent: 10, effort: "High", status: "Closed" }),
    task({ id: 14, parent: 10, effort: "High", status: "Rejected" }),
    task({ id: 21, parent: 20, effort: null }),
    task({ id: 31, parent: 30, effort: "High" }),
    task({ id: 41, parent: 40, effort: "Extensive" }),
    // Names its milestone without hanging under the row.
    task({ id: 51, effort: "Low", milestoneId: 3000 }),
    task({ id: 52, who: null, effort: "Low" }),
];
const MILESTONES = () => [
    milestone(10, "2026-12-15"),
    milestone(20, null),
    milestone(30, "2027-02-01"),
    milestone(40, "2026-12-01", "Closed"),
];
const graph = () => graphOf(MILESTONES(), TASKS());

describe("a project's workload numbers", () => {
    const now = new Date(`${TODAY}T12:00:00`);
    const build = () => buildProjectWorkload(graph(), WORDS, new Map([[20, "2026-12-13"]]), now);

    it("are the dashboard's effort points for the tasks of the open milestones and none", () => {
        const work = build();
        const rows = [...MILESTONES(), ...TASKS()];
        const dashboard = buildCapacityMap(
            deriveEffectiveTasks(new Map(rows.map((r) => [String(r.id), r]))),
            "No one",
            now
        );
        expect(work.people.map((p) => [p.id, p.points, p.count])).toEqual(
            [...dashboard.values()]
                .map((e) => [e.id, e.total, e.count])
                .sort((a, b) => (b[1] as number) - (a[1] as number))
        );
        // Aiko 5 + 1 + 4 + 2, Ben 2, nobody 2. The closed milestone's task is not open.
        expect(work.people.map((p) => p.points)).toEqual([12, 2, 2]);
        expect(work.allPoints).toBe(work.openPoints + 4);
        expect(work.milestones).toBe(3);
    });

    it("colour a row by the milestone's date, else its sprint's end", () => {
        const [aiko, ben] = build().people;
        // Weight first (none of the three starts yet), then points.
        expect(aiko.tasks.map((t) => [t.taskId, t.points, t.bucket, t.share?.dueFrom])).toEqual([
            [10, 5, "week", "due"],
            [30, 6, "later", "due"],
            [20, 1, "week", "sprint"],
        ]);
        // Ben's own task is overdue; the milestone is not.
        expect(ben.buckets).toEqual({ overdue: 0, today: 0, week: 2, later: 0, none: 0 });
    });

    it("keep the tasks in no milestone in a row of their own, last", () => {
        const nobody = build().people.at(-1)!;
        expect(nobody.tasks.map((t) => [t.taskId, t.row.title, t.bucket])).toEqual([
            [0, "No milestone", "none"],
        ]);
    });

    const points = (milestones: TaskTableProps[], tasks: TaskTableProps[]) =>
        buildProjectWorkload(graphOf(milestones, tasks), WORDS, new Map(), now).people.flatMap(
            (p) => p.tasks.map((t) => [t.taskId, t.points])
        );

    it("count nothing under a deleted or closed task, or of a deleted milestone", () => {
        expect(
            points(
                [milestone(10, null), milestone(60, null, "Deleted")],
                [
                    task({ id: 61, parent: 10, status: "Deleted" }),
                    task({ id: 62, parent: 61 }),
                    task({ id: 63, milestoneId: 1000, status: "Closed" }),
                    task({ id: 64, parent: 63 }),
                    task({ id: 65, parent: 60 }),
                    task({ id: 66, milestoneId: 6000 }),
                ]
            )
        ).toEqual([]);
    });

    it("count a task once: in the nearest milestone above it", () => {
        const inner = { ...milestone(20, null), parentTaskId: "10" };
        expect(
            points(
                [milestone(10, null), inner],
                // And one under a task that only names its milestone.
                [
                    task({ id: 21, parent: 20 }),
                    task({ id: 22, milestoneId: 1000 }),
                    task({ id: 23, parent: 22 }),
                ]
            )
        ).toEqual([
            [10, 6],
            [20, 3],
        ]);
    });
});

describe("the project's Workload", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
        localStorage.removeItem(WORKLOAD_GROUPING_KEY);
    });
    afterEach(() => vi.useRealTimers());

    const mount = (g: TaskGraph = graph()) => {
        const open = vi.fn();
        const data = { graph: g, error: null, openPreview: vi.fn() } as unknown as TaskGraphData;
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <WorkloadView
                    data={data}
                    schedule={{ today: TODAY } as never}
                    hideClosed
                    onOpenMilestone={open}
                />
            </CssVarsProvider>
        );
        return open;
    };

    it("is a schedule view of the project graph, between Line map and Runway", () => {
        expect(PROJECT_SCHEDULE_VIEWS.map((v) => v.id)).toEqual(["lineMap", "workload", "runway"]);
    });

    it("says who carries too much, over how many milestones", () => {
        mount();
        expect(screen.getByText(/^Aiko carries too much: 12 of the 16/)).toBeTruthy();
        expect(screen.getByText("3 open milestones are counted.")).toBeTruthy();
    });

    it("lists a person's milestones and goes down to one from its title", () => {
        const open = mount();
        const aiko = screen.getByRole("region", { name: "Aiko" });
        expect(within(aiko).getAllByTestId("project-workload-row")).toHaveLength(3);
        fireEvent.click(
            within(aiko).getByRole("button", { name: "Open the Workload of Milestone 10" })
        );
        expect(open).toHaveBeenCalledWith(10);
    });

    it("draws a milestone's Weight as the chip, and stops once per row on the Tab key", () => {
        mount();
        const [first] = screen.getAllByTestId("project-workload-row");
        const chip = first.querySelector("[data-weight-chip]")!;
        expect(chip.getAttribute("aria-label")).toMatch(/^weight \d+$/);
        // The title, which is read with what the row's marks say.
        const stops = first.querySelectorAll('button, [tabindex="0"]');
        expect(stops).toHaveLength(1);
        const described = document.getElementById(stops[0].getAttribute("aria-describedby")!);
        expect(described?.textContent).toContain("Task Weight");
        expect(described?.textContent).toContain("Effort points of this person");
    });

    it("shows the first milestones of a long list until asked for the rest", () => {
        const ids = Array.from({ length: 9 }, (_, i) => i + 1);
        mount(
            graphOf(
                ids.map((id) => milestone(id, null)),
                ids.map((id) => task({ id: 100 + id, parent: id }))
            )
        );
        expect(screen.getAllByTestId("project-workload-row")).toHaveLength(6);
        fireEvent.click(screen.getByRole("button", { name: "Show 3 more (9 points)" }));
        expect(screen.getAllByTestId("project-workload-row")).toHaveLength(9);
        fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
        expect(screen.getAllByTestId("project-workload-row")).toHaveLength(6);
    });

    it("draws the same shares as blocks by due window", () => {
        mount();
        fireEvent.click(screen.getByRole("radio", { name: "By due window" }));
        // Aiko's three, Ben's one, nobody's one.
        expect(screen.getAllByTestId("board-block")).toHaveLength(5);
        expect(screen.getByTestId("workload-key").textContent).toContain(
            "Blocks stop growing at 32 points."
        );
    });
});

describe("the words", () => {
    const keysOf = (o: object, prefix = ""): string[] =>
        Object.entries(o).flatMap(([k, v]) =>
            typeof v === "object" ? keysOf(v as object, `${prefix}${k}.`) : [`${prefix}${k}`]
        );
    const english = en.tasks.diagram.workload.project;

    it.each([
        ["ja", ja],
        ["zh", zh],
        ["es", es],
        ["fr", fr],
        ["hi", hi],
        ["ar", ar],
    ])("are all translated in %s", (_name, locale) => {
        const other = (locale as unknown as typeof en).tasks.diagram.workload.project;
        expect(keysOf(other)).toEqual(keysOf(english));
    });
});
