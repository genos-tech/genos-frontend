/**
 * Every new word, estimated number and estimated date in the schedule views says what it is
 * (MIP-3132): Runway, the headline and the view row. Also how the tooltip behaves: tap,
 * keyboard, Escape, and a mouse click still reaching the row. Where it is drawn is checked in a
 * browser: jsdom has no layout.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InfoTip } from "../components/ui/InfoTip";
import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { ScheduleHeadlineLine } from "../features/tasks/diagram/views/ScheduleHeadlineLine";
import { TaskGraphViewFrame } from "../features/tasks/diagram/views/TaskGraphViewFrame";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("react-virtuoso", () => ({
    Virtuoso: ({
        data,
        itemContent,
    }: {
        data: unknown[];
        itemContent: (i: number, d: unknown) => React.ReactNode;
    }) => (
        <div role="list">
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

const tips = en.tasks.diagram.tips;
const TODAY = "2026-12-07";

type T = Omit<Partial<TaskTableProps>, "id"> & { id: number };
const task = (t: T): TaskTableProps =>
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
/** T-2 dated, T-3 estimated, T-4 done, T-5 waits on T-3 and on a task outside, T-6 late. */
const graphOf = (rootDue: string | null): TaskGraph => ({
    rootTaskId: 1,
    tasks: [
        task({ id: 1, isMilestone: true, dueDate: rootDue, effortLevel: null as never }),
        task({ id: 2, parentTaskId: under, dueDate: "2026-12-10" }),
        task({ id: 3, parentTaskId: under, effortLevel: "High" }),
        task({ id: 4, parentTaskId: under, status: "Closed", dueDate: "2026-12-03" }),
        task({ id: 5, parentTaskId: under }),
        task({ id: 6, parentTaskId: under, dueDate: "2026-12-02" }),
    ],
    externalTasks: [],
    dependencyEdges: [
        { dependencyId: 1, blockerTaskId: 3, blockedTaskId: 5 },
        { dependencyId: 2, blockerTaskId: 99, blockedTaskId: 5 },
    ].map((e) => ({ ...e, otherStatus: { status: "Open" } as never })),
});

const theme = buildJoyTheme("purple");
const inTheme = (node: React.ReactElement) =>
    render(<CssVarsProvider theme={theme}>{node}</CssVarsProvider>);

const view = (rootDue: string | null = "2026-12-18") => {
    const graph = graphOf(rootDue);
    const data = {
        graph,
        loading: false,
        error: null,
        setError: vi.fn(),
        overview: null,
        refresh: vi.fn(),
        changeTask: vi.fn(async () => true),
        openPreview: vi.fn(),
    } as unknown as TaskGraphData;
    const schedule = computeSchedule(graph, TODAY);
    inTheme(<RunwayView data={data} hideClosed={false} schedule={schedule} />);
    return data;
};

const rowOf = (id: number) => document.querySelector<HTMLElement>(`[data-runway-row="${id}"]`)!;

/** A keyboard or touch press, then what the tooltip says; it is closed again afterwards. */
const tipOn = async (trigger: HTMLElement): Promise<string> => {
    fireEvent.click(trigger);
    const said = (await screen.findByRole("tooltip")).textContent ?? "";
    fireEvent.keyDown(trigger, { key: "Escape" });
    await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    return said;
};
const term = (scope: HTMLElement, name: string | RegExp) =>
    within(scope).getByRole("button", { name });

/** jsdom never matches `:focus-visible`: say this focus came from the keyboard. */
const tabTo = (el: HTMLElement) => {
    const matches = Element.prototype.matches;
    vi.spyOn(el, "matches").mockImplementation((s) =>
        s === ":focus-visible" ? true : matches.call(el, s)
    );
    act(() => el.focus());
};

afterEach(() => vi.restoreAllMocks());

describe("Runway tooltips", () => {
    it("a late row shows days over, never spare days beside Late", () => {
        view();
        // T-6 was due Dec 2 and the milestone is not due until Dec 18.
        expect(rowOf(6).textContent).toContain(en.tasks.diagram.runway.late);
        expect(rowOf(6).textContent).toMatch(/\d days? over/);
        expect(rowOf(6).textContent).not.toMatch(/spare/);
    });

    it("says what each group name is", async () => {
        view();
        const all = document.body;
        expect(await tipOn(term(all, "Start now"))).toBe(tips.groupNow);
        expect(await tipOn(term(all, "Waiting"))).toBe(tips.groupWaiting);
        expect(await tipOn(term(all, "Done"))).toBe(tips.groupDone);
    });

    it("says where each kind of date comes from", async () => {
        view();
        expect(await tipOn(term(rowOf(2), "Dec 10"))).toBe(tips.dueDate);
        expect(await tipOn(term(rowOf(6), /Late/))).toBe(tips.lateDate.replace("{due}", "Dec 2"));
        expect(await tipOn(term(rowOf(4), "Dec 3"))).toBe(tips.doneDate);
    });

    it("explains an estimated date on focus and again in the date picker it opens", async () => {
        view();
        const date = term(rowOf(3), /Estimated date/);
        tabTo(date);
        expect((await screen.findByRole("tooltip")).textContent).toBe(tips.estimatedDate);
        // The tap itself still opens the picker, which carries the same explanation.
        fireEvent.click(date);
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText(tips.estimatedDate)).toBeTruthy();
    });

    it("says what spare days, days over and the bar mean", async () => {
        view();
        const spare = await tipOn(term(rowOf(3), /days? spare/));
        expect(spare).toContain(tips.spareDue);
        expect(spare).toContain(tips.bar);
        expect(spare).toContain(tips.barDashed);
        const dated = await tipOn(term(rowOf(2), /days? spare/));
        expect(dated).not.toContain(tips.barDashed);
    });

    it("says what Holds up and Waits on mean, outside blockers too", async () => {
        view();
        expect(await tipOn(term(rowOf(3), "Blocking T-5"))).toBe(tips.unlocks);
        expect(await tipOn(term(rowOf(5), "Blocked by T-3"))).toBe(tips.waitsOn);
        expect(await tipOn(term(rowOf(5), /outside this graph/))).toBe(tips.waitsOutside);
    });

    it("says what Start does, on focus", async () => {
        view();
        tabTo(term(rowOf(3), "Start T-3"));
        expect((await screen.findByRole("tooltip")).textContent).toBe(tips.start);
    });

    it("explains the side panel's Finish, Can slip, Waits on and Holds up", async () => {
        view();
        fireEvent.click(rowOf(3));
        const side = screen.getByTestId("runway-side");
        expect(await tipOn(term(side, "Finish"))).toBe(tips.finish);
        expect(await tipOn(term(side, "Can slip"))).toBe(tips.spareDue);
        expect(await tipOn(term(side, "Blocked by"))).toBe(tips.waitsOn);
        expect(await tipOn(term(side, "Blocking"))).toBe(tips.unlocks);
        expect(await tipOn(term(side, /^~Dec/))).toBe(tips.estimatedDate);
        expect(await tipOn(term(side, /working days? spare/))).toBe(tips.spareDue);
        // The picked task's neighbour is marked, and the mark is explained.
        expect(await tipOn(term(rowOf(5), "Blocked by the picked task"))).toBe(tips.markHeldUp);
    });

    it("explains the line shown when the graph has no due date", async () => {
        view(null);
        const line = en.tasks.diagram.runway.noDueLatest;
        expect(await tipOn(term(document.body, line))).toBe(tips.noDueLatest);
        expect(await tipOn(term(rowOf(3), /days? spare|Sets the end date/))).toContain(
            tips.spareLatest
        );
    });

    it("puts only the focused row's explanations in the Tab order", () => {
        view();
        const stops = (id: number) =>
            Array.from(rowOf(id).querySelectorAll('span[role="button"]')).map((el) =>
                el.getAttribute("tabindex")
            );
        const first = document.querySelector('[data-runway-row][tabindex="0"]')!;
        const focused = Number(first.getAttribute("data-runway-row"));
        expect(stops(focused).every((v) => v === "0")).toBe(true);
        expect(stops(focused === 3 ? 2 : 3).every((v) => v === "-1")).toBe(true);
    });

    it("picks the row on a tap or a mouse click, and not on Enter", async () => {
        view();
        const press = (pointerType: string, id: number) => {
            const spare = term(rowOf(id), /days? (spare|over)/);
            const down = new MouseEvent("pointerdown", { bubbles: true });
            Object.defineProperty(down, "pointerType", { value: pointerType });
            fireEvent(spare, down);
            fireEvent.click(spare, { detail: 1 });
        };
        fireEvent.keyDown(term(rowOf(3), /days? spare/), { key: "Enter" });
        expect(rowOf(3).getAttribute("aria-current")).toBeNull();
        fireEvent.keyDown(term(rowOf(3), /days? spare/), { key: "Escape" });
        press("touch", 3);
        expect(rowOf(3).getAttribute("aria-current")).toBe("true");
        const popup = await screen.findByRole("tooltip");
        expect(popup.textContent).toContain(tips.spareDue);
        press("mouse", 2);
        expect(rowOf(2).getAttribute("aria-current")).toBe("true");
    });

    it("leaves the row alone on a click inside a tooltip", async () => {
        view();
        fireEvent.click(term(rowOf(3), /days? spare/));
        fireEvent.click(await screen.findByRole("tooltip"));
        expect(rowOf(3).getAttribute("aria-current")).toBeNull();
    });

    it("moves between rows with the arrows from an explained word", () => {
        view();
        const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-runway-row]"));
        fireEvent.keyDown(term(rows[0], /days? (spare|over)/), { key: "ArrowDown" });
        expect(document.activeElement).toBe(rows[1]);
    });
});

describe("InfoTip", () => {
    const tip = () =>
        inTheme(
            <div onKeyDown={outer}>
                <InfoTip title="What it is">9d spare</InfoTip>
                <p>elsewhere</p>
            </div>
        );
    const outer = vi.fn();

    it("keeps the text as the trigger's name and describes it", async () => {
        tip();
        const trigger = screen.getByRole("button", { name: "9d spare" });
        fireEvent.click(trigger);
        const popup = await screen.findByRole("tooltip");
        expect(trigger.getAttribute("aria-describedby")).toBe(popup.id);
    });

    it("closes on Escape without the key reaching the dialog, and on a tap elsewhere", async () => {
        tip();
        const trigger = screen.getByRole("button", { name: "9d spare" });
        fireEvent.click(trigger);
        await screen.findByRole("tooltip");
        outer.mockClear();
        fireEvent.keyDown(trigger, { key: "Escape" });
        expect(outer).not.toHaveBeenCalled();
        await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
        fireEvent.click(trigger);
        await screen.findByRole("tooltip");
        fireEvent.pointerDown(screen.getByText("elsewhere"));
        await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    });
});

describe("InfoTip: the two cases the graph views share (MIP-3140)", () => {
    it("names a mark with no words by its label, as an image", async () => {
        inTheme(
            <InfoTip label="Ken: 5 points" title="5 points">
                <span />
            </InfoTip>
        );
        const bar = screen.getByRole("img", { name: "Ken: 5 points" });
        fireEvent.click(bar);
        expect((await screen.findByRole("tooltip")).textContent).toBe("5 points");
    });

    it("says the keyboard's words to the keyboard only", async () => {
        inTheme(
            <InfoTip focusTitle="Everything in the row" title="This mark">
                mark
            </InfoTip>
        );
        const mark = screen.getByRole("button", { name: "mark" });
        fireEvent.keyDown(mark, { key: "Enter" });
        expect((await screen.findByRole("tooltip")).textContent).toBe("Everything in the row");
        fireEvent.blur(mark);
        await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
        fireEvent.pointerDown(mark, { pointerType: "touch" });
        fireEvent.click(mark, { detail: 1 });
        expect((await screen.findByRole("tooltip")).textContent).toBe("This mark");
    });
});

describe("headline and view row tooltips", () => {
    it("explains the headline and its counts", async () => {
        const graph = graphOf("2026-12-18");
        inTheme(<ScheduleHeadlineLine schedule={computeSchedule(graph, TODAY)} />);
        const line = screen.getByTestId("schedule-headline");
        expect(await tipOn(term(line, /^Finishes/))).toBe(tips.landsDue);
        expect(await tipOn(term(line, "1 task past its due date"))).toBe(tips.late);
        expect(await tipOn(term(line, /tasks? over/))).toBe(tips.overCount);
        expect(await tipOn(term(line, /estimated/))).toBe(tips.estimated);
    });

    it("explains a headline without a due date, and warns of no task there", async () => {
        const graph = graphOf(null);
        inTheme(<ScheduleHeadlineLine schedule={computeSchedule(graph, TODAY)} />);
        const line = screen.getByTestId("schedule-headline");
        expect(await tipOn(term(line, /^Finishes/))).toBe(tips.lands);
        // Measured against each other, the last task always has no spare day.
        expect(line.textContent).not.toContain("no spare day");
    });

    it("explains Open this first and gives the view tabs no tooltip", async () => {
        const views = en.tasks.diagram.views;
        const onSetDefault = vi.fn();
        inTheme(
            <TaskGraphViewFrame
                active="runway"
                defaultView="graph"
                views={[
                    { id: "graph", label: views.graph },
                    { id: "runway", label: views.runway },
                ]}
                onSelect={vi.fn()}
                onSetDefault={onSetDefault}
            >
                body
            </TaskGraphViewFrame>
        );
        const pin = screen.getByRole("button", { name: views.openFirst });
        expect(await tipOn(pin)).toBe(views.openFirstHint.replace("{view}", views.runway));
        expect(onSetDefault).toHaveBeenCalledWith("runway");

        for (const tab of screen.getAllByRole("tab")) {
            fireEvent.mouseOver(tab);
            expect(tab.getAttribute("title")).toBeNull();
        }
        await act(async () => void (await new Promise((r) => setTimeout(r, 500))));
        expect(screen.queryByRole("tooltip")).toBeNull();
    });
});

describe("tooltip texts in every language", () => {
    const keys = Object.keys(tips).sort();
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

    it.each([
        ["ar", ar],
        ["es", es],
        ["fr", fr],
        ["hi", hi],
        ["ja", ja],
        ["zh", zh],
    ])("%s has each text, translated, with the same placeholders", (_name, locale) => {
        const own = locale.tasks?.diagram?.tips as Record<string, string>;
        expect(Object.keys(own).sort()).toEqual(keys);
        for (const key of keys) {
            const english = (tips as Record<string, string>)[key];
            expect(own[key]).not.toBe(english);
            expect(placeholders(own[key])).toEqual(placeholders(english));
        }
    });
});
