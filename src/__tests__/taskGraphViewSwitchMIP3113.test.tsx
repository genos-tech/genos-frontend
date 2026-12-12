/**
 * The task graph's view switch, "Open this first" and the schedule headline (MIP-3113).
 * Layout (the row at 390 px, `ar` right to left, light and dark) is checked by screenshot on
 * the design page, not here: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TaskGraphViewSamples } from "../features/designSystem/TaskGraphViewSamples";
import { scheduleHeadline } from "../features/tasks/diagram/views/scheduleHeadline";
import { SCHEDULE_VIEWS } from "../features/tasks/diagram/views/scheduleViews";
import { TaskGraphViewFrame } from "../features/tasks/diagram/views/TaskGraphViewFrame";
import {
    initialTaskGraphView,
    parseTaskGraphView,
} from "../features/tasks/diagram/views/taskGraphViews";
import { SYNCED_PREFERENCES } from "../hooks/common/syncedPreferences";
import { fmt } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { buildJoyTheme } from "../theme/purplePalette";

const wrap = (ui: React.ReactElement) =>
    render(<CssVarsProvider theme={buildJoyTheme("purple")}>{ui}</CssVarsProvider>);

describe("views: which one opens", () => {
    it("opens Graph for an unknown or missing value", () => {
        expect(parseTaskGraphView("gantt")).toBe("graph");
        expect(parseTaskGraphView(null)).toBe("graph");
        expect(parseTaskGraphView(7)).toBe("graph");
        expect(parseTaskGraphView("runway")).toBe("runway");
    });

    it("opens the default only when that view exists", () => {
        expect(initialTaskGraphView("runway", ["graph"])).toBe("graph");
        expect(initialTaskGraphView("runway", ["graph", "runway"])).toBe("runway");
    });

    it("is synced with the account, and no schedule view is registered yet", () => {
        const entry = SYNCED_PREFERENCES.find((p) => p.localKey === "genos-task-diagram-view");
        expect(entry).toBeDefined();
        expect(SCHEDULE_VIEWS).toHaveLength(0);
    });
});

describe("TaskGraphViewFrame", () => {
    const views = [
        { id: "graph", label: "Graph" },
        { id: "runway", label: "Runway" },
    ] as const;

    it("draws no row with one view", () => {
        wrap(
            <TaskGraphViewFrame
                active="graph"
                defaultView="graph"
                views={[views[0]]}
                onSelect={vi.fn()}
                onSetDefault={vi.fn()}
            >
                <div>canvas</div>
            </TaskGraphViewFrame>
        );
        expect(screen.getByText("canvas")).toBeTruthy();
        expect(screen.queryByRole("tablist")).toBeNull();
        expect(screen.queryByRole("button", { name: "Open this first" })).toBeNull();
    });

    it("switches views and moves the pin at once", () => {
        const onSelect = vi.fn();
        const onSetDefault = vi.fn();
        wrap(
            <TaskGraphViewFrame
                active="runway"
                defaultView="graph"
                headline={<div>headline</div>}
                views={views}
                onSelect={onSelect}
                onSetDefault={onSetDefault}
            >
                <div>body</div>
            </TaskGraphViewFrame>
        );
        expect(screen.getAllByRole("tab")).toHaveLength(2);
        expect(screen.getByText("headline")).toBeTruthy();
        fireEvent.click(screen.getByRole("tab", { name: /Graph/ }));
        expect(onSelect).toHaveBeenCalledWith("graph");
        const pin = screen.getByRole("button", { name: "Open this first" });
        expect(pin.getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(pin);
        expect(onSetDefault).toHaveBeenCalledWith("runway");
    });

    it("shows the pin as set on the default view, and does not draw the headline in Graph", () => {
        const onSetDefault = vi.fn();
        wrap(
            <TaskGraphViewFrame
                active="graph"
                defaultView="graph"
                headline={<div>headline</div>}
                views={views}
                onSelect={vi.fn()}
                onSetDefault={onSetDefault}
            >
                <div>body</div>
            </TaskGraphViewFrame>
        );
        const pin = screen.getByRole("button", { name: "Opens first" });
        expect(pin.getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(pin);
        expect(onSetDefault).not.toHaveBeenCalled();
        expect(screen.queryByText("headline")).toBeNull();
    });

    it("says the sentence and the counts on the design page sample", () => {
        wrap(<TaskGraphViewSamples />);
        fireEvent.click(screen.getByRole("tab", { name: /Runway/ }));
        expect(screen.getByTestId("schedule-headline").textContent).toContain(
            "on the due date, no spare day"
        );
        expect(screen.getByTestId("schedule-headline").textContent).toContain("2 worked out");
    });
});

describe("scheduleHeadline", () => {
    const base = {
        tasks: [],
        byId: new Map(),
        load: new Map(),
    };
    it("says nothing is left when there is no open work", () => {
        expect(
            scheduleHeadline({
                ...base,
                target: null,
                targetSource: "none",
                expectedFinish: null,
            }).kind
        ).toBe("none");
    });

    it("counts working days before and after the due date", () => {
        const make = (finish: string) =>
            scheduleHeadline({
                ...base,
                target: "2026-12-18",
                targetSource: "rootDue",
                expectedFinish: finish,
            });
        expect(make("2026-12-18")).toMatchObject({ kind: "onTarget", days: 0 });
        // Wednesday to Friday: two working days of spare time.
        expect(make("2026-12-16")).toMatchObject({ kind: "before", days: 2 });
        // Friday to the next Tuesday: two working days over.
        expect(make("2026-12-22")).toMatchObject({ kind: "after", days: 2 });
    });

    it("compares nothing when the target is only the latest expected date", () => {
        expect(
            scheduleHeadline({
                ...base,
                target: "2026-12-18",
                targetSource: "latestDate",
                expectedFinish: "2026-12-18",
            }).kind
        ).toBe("lands");
    });
});

describe("copy in all seven languages", () => {
    const leaves = (catalog: unknown, key: "views" | "headline"): Record<string, unknown> =>
        ((catalog as { tasks: { diagram: Record<string, Record<string, unknown>> } }).tasks
            .diagram[key] ?? {}) as Record<string, unknown>;

    for (const [name, catalog] of Object.entries({ ja, zh, es, fr, hi, ar })) {
        for (const key of ["views", "headline"] as const) {
            it(`has every ${key} string in ${name}`, () => {
                const mine = leaves(catalog, key);
                for (const k of Object.keys(leaves(en, key))) {
                    expect(typeof mine[k], `${name} ${key}.${k}`).toBe("string");
                    expect((mine[k] as string).trim().length).toBeGreaterThan(0);
                }
            });
        }
    }

    it("writes the number of days in a language with one plural form", () => {
        const text = leaves(ja, "headline").beforeDue as string;
        expect(fmt(text, { date: "12月16日", count: 2 })).toContain("期限の2日前");
        const ar2 = leaves(ar, "headline").beforeDue as string;
        expect(fmt(ar2, { date: "x", count: 2 })).toContain("2 يوم");
    });
});
