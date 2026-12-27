/**
 * Repeat next to a task's due date, and the marks in the lists (MIP-4106).
 *
 * The first block is the important one: while the server's runtime config does not name the
 * feature, nothing of it is drawn and nothing is asked of the server.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskCard } from "../features/tasks/components/card";
import { RepeatMark } from "../features/tasks/repeat/RepeatMark";
import { TaskRepeatControl } from "../features/tasks/repeat/TaskRepeatControl";
import { mergeProjectRows } from "../features/tasks/utils/mergeProjectRows";
import { runtimeConfigService } from "../services/runtimeConfig/runtimeConfigService";
import type { TaskProps, TaskRepeatProps, TaskTableProps } from "../types/tasks";

const request = vi.fn();
vi.mock("../services/api", () => ({
    authApi: () => ({ request, get: vi.fn() }),
    nonAuthApi: vi.fn(),
}));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn().mockResolvedValue(null),
    cacheFullTask: vi.fn().mockResolvedValue(undefined),
}));

const monthly: TaskRepeatProps = {
    id: 7,
    frequency: "monthly",
    weekdays: [],
    monthDay: 25,
    daysBefore: 0,
    state: "active",
    date: "2026-12-25",
    timeZone: "UTC",
    pausedReason: null,
    nextDate: "2027-01-25",
    earlierOpen: { count: 1, taskId: 40 },
};

const turn = (on: boolean) =>
    vi.spyOn(runtimeConfigService, "getSnapshot").mockReturnValue({
        ...runtimeConfigService.getSnapshot(),
        config: {
            version: 1,
            use_new_chat: {},
            panic_switch: false,
            ...(on ? { task_repeats: true } : {}),
        },
    } as ReturnType<typeof runtimeConfigService.getSnapshot>);

const openTask = vi.fn();
const Host = ({ repeat, readOnly }: { repeat?: TaskRepeatProps | null; readOnly?: boolean }) => {
    const [task, setTask] = useState({
        id: 41,
        dueDate: "2026-12-25",
        project: { projectId: 3 },
        repeat,
    } as unknown as TaskProps);
    return (
        <MemoryRouter>
            <CssVarsProvider>
                <TaskRepeatControl
                    getToken={() => "tok"}
                    openTask={openTask}
                    readOnly={readOnly ?? false}
                    setTaskContent={setTask}
                    taskContent={task}
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
};

const answers = (repeat: TaskRepeatProps | null, planAllows = true) =>
    request.mockResolvedValue({ data: { repeat, planAllows } });
const sent = (method: string) =>
    request.mock.calls.map(([call]) => call).filter((call) => call.method === method);
const openPanel = async (name: RegExp) => {
    fireEvent.click(screen.getByRole("button", { name }));
    return within(await screen.findByRole("dialog"));
};

beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-26T09:00:00Z"), toFake: ["Date"] });
    answers(null);
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    request.mockReset();
    openTask.mockReset();
});

describe("while the server does not name the feature", () => {
    it("draws no button, no chip and no mark, and asks nothing", () => {
        turn(false);
        const { container } = render(
            <>
                <Host />
                <Host repeat={monthly} />
                <RepeatMark repeat={monthly} />
            </>
        );
        expect(container.querySelector("button, [data-repeat-mark]")).toBeNull();
        expect(container.textContent).toBe("");
        expect(request).not.toHaveBeenCalled();
    });

    it("leaves a card without the mark even when its row carries a repeat", () => {
        turn(false);
        const task = { id: "41", title: "Invoices", status: "Open", repeat: monthly };
        const { container, unmount } = render(
            <CssVarsProvider>
                <TaskCard task={task as never} />
            </CssVarsProvider>
        );
        expect(container.querySelector("[data-repeat-mark]")).toBeNull();
        unmount();
        turn(true);
        const shown = render(
            <CssVarsProvider>
                <TaskCard task={task as never} />
            </CssVarsProvider>
        );
        expect(shown.container.querySelector("[data-repeat-mark]")).not.toBeNull();
        expect(shown.getByRole("img", { name: "Monthly on the 25th" })).toBeTruthy();
    });
});

describe("with the feature on", () => {
    beforeEach(() => void turn(true));

    it("sets a repeat from the due date, and the chip and its rule take the button's place", async () => {
        render(<Host />);
        const panel = await openPanel(/^Repeat$/);
        expect(panel.getByRole("radio", { name: "Monthly" }).getAttribute("aria-checked")).toBe(
            "true"
        );
        expect(panel.getByText("Next: Mon, Jan 25, 2027")).toBeTruthy();
        expect(panel.getByText("then Feb 25, Mar 25")).toBeTruthy();
        answers(monthly);
        fireEvent.click(panel.getByRole("button", { name: "Repeat" }));
        await screen.findByRole("button", { name: "Monthly on the 25th" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(sent("put")[0]).toMatchObject({
            url: "/task/41/repeat/",
            data: { frequency: "monthly", monthDay: 25, daysBefore: 0 },
            suppressErrorToast: true,
        });
        // The server refuses what the frequency does not use.
        expect(sent("put")[0].data).not.toHaveProperty("weekdays");
    });

    it("draws the button and the confirm button as the icon alone, each under its name", async () => {
        render(<Host />);
        expect(screen.getByRole("button", { name: "Repeat" }).textContent).toBe("");
        const panel = await openPanel(/^Repeat$/);
        const confirm = panel.getByRole("button", { name: "Repeat" });
        expect(confirm.textContent).toBe("");
        expect(confirm.className).toContain("MuiButton-variantSolid");
    });

    it("a finger held on the icon reads its name and does not press it", async () => {
        vi.useFakeTimers({ now: new Date("2026-12-26T09:00:00Z") });
        render(<Host />);
        const button = screen.getByRole("button", { name: "Repeat" });
        fireEvent.touchStart(button, { touches: [{ clientX: 1, clientY: 1 }] });
        await act(() => vi.advanceTimersByTimeAsync(900));
        fireEvent.touchEnd(button);
        fireEvent.click(button, { detail: 1 });
        expect(screen.getByRole("tooltip").textContent).toBe("Repeat");
        expect(screen.queryByRole("dialog")).toBeNull();
        // A plain tap presses it.
        fireEvent.touchStart(button, { touches: [{ clientX: 1, clientY: 1 }] });
        fireEvent.touchEnd(button);
        fireEvent.click(button);
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("weekly needs a day, and daily sends nothing but itself", async () => {
        render(<Host />);
        const panel = await openPanel(/^Repeat$/);
        fireEvent.click(panel.getByRole("radio", { name: "Weekly" }));
        fireEvent.click(panel.getByRole("button", { name: "Friday" }));
        expect(panel.getByText("Pick at least one day")).toBeTruthy();
        expect(panel.getByRole("button", { name: "Repeat" })).toHaveProperty("disabled", true);
        fireEvent.click(panel.getByRole("radio", { name: "Daily" }));
        expect(panel.queryByText("Create it")).toBeNull();
        fireEvent.click(panel.getByRole("button", { name: "Repeat" }));
        await waitFor(() => expect(sent("put")).toHaveLength(1));
        expect(sent("put")[0].data).toEqual({ frequency: "daily" });
    });

    it("pauses in place, and the paused panel resumes", async () => {
        answers(monthly);
        render(<Host repeat={monthly} />);
        const panel = await openPanel(/Monthly on the 25th/);
        const paused = { ...monthly, state: "paused", pausedReason: "manual", nextDate: null };
        answers(paused as TaskRepeatProps);
        fireEvent.click(panel.getByRole("button", { name: "Pause" }));
        await panel.findByText("No next task while paused");
        expect(sent("patch")[0].data).toEqual({ paused: true });
        answers(monthly);
        fireEvent.click(panel.getByRole("button", { name: "Resume" }));
        await panel.findByText("Next: Mon, Jan 25, 2027");
        expect(sent("patch")[1].data).toEqual({ paused: false });
    });

    it("asks before it stops, and the plain button comes back", async () => {
        answers(monthly);
        render(<Host repeat={monthly} />);
        const panel = await openPanel(/Monthly on the 25th/);
        fireEvent.click(panel.getByRole("button", { name: "Stop" }));
        expect(sent("delete")).toHaveLength(0);
        answers(null);
        fireEvent.click(panel.getByRole("button", { name: "Stop" }));
        await screen.findByRole("button", { name: /^Repeat$/ });
        expect(sent("delete")).toHaveLength(1);
    });

    it("a reader without the plan still sees when a teammate's repeat runs next", async () => {
        answers(monthly, false);
        render(<Host repeat={monthly} />);
        const panel = await openPanel(/Monthly on the 25th/);
        await panel.findByText("Your plan does not include repeating tasks.");
        expect(panel.getByText("Next: Mon, Jan 25, 2027")).toBeTruthy();
        expect(panel.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true);
    });

    it("without the plan, says why it is paused and that a held one is kept", async () => {
        const paused = { ...monthly, state: "paused", nextDate: null } as TaskRepeatProps;
        answers({ ...paused, pausedReason: "too_many_open" }, false);
        const first = render(<Host repeat={paused} />);
        const panel = await openPanel(/^Repeat this task \(paused\)$/);
        await panel.findByText(/10 of its tasks are open/);
        expect(panel.queryByRole("button", { name: "Resume" })).toBeNull();
        first.unmount();
        answers({ ...paused, pausedReason: "plan" }, false);
        render(<Host repeat={paused} />);
        const held = await openPanel(/^Repeat this task \(paused\)$/);
        await held.findByText(/This one is kept and goes on when it does/);
        expect(held.queryByText(/^Paused/)).toBeNull();
    });

    it("Escape closes the open list first, then the panel", async () => {
        render(<Host />);
        const panel = await openPanel(/^Repeat$/);
        const list = panel.getByRole("combobox");
        fireEvent.mouseDown(list);
        fireEvent.click(list);
        fireEvent.keyDown(await screen.findByRole("listbox"), { key: "Escape" });
        expect(screen.queryByRole("dialog")).not.toBeNull();
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Repeat$/ }));
    });

    it("says a refusal in words and keeps the panel open", async () => {
        render(<Host />);
        const panel = await openPanel(/^Repeat$/);
        await waitFor(() => expect(sent("get")).toHaveLength(1));
        request.mockRejectedValue({
            response: { status: 409, data: { code: "too_many_repeats" } },
        });
        fireEvent.click(panel.getByRole("button", { name: "Repeat" }));
        expect((await panel.findByRole("alert")).textContent).toContain("already has 20");
    });

    it("on a plan without it: the notice and the way to the plans, and stop still works", async () => {
        answers(monthly, false);
        render(<Host repeat={monthly} />);
        const panel = await openPanel(/Monthly on the 25th/);
        expect((await panel.findByRole("link", { name: "See plans" })).getAttribute("href")).toBe(
            "/workspace/plans"
        );
        expect(panel.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true);
        expect(panel.getByRole("button", { name: "Pause" })).toHaveProperty("disabled", false);
        expect(panel.getByRole("button", { name: "Stop" })).toHaveProperty("disabled", false);
    });

    it("opens the earlier task, and someone outside the project only reads the rule", () => {
        const { unmount } = render(<Host repeat={monthly} />);
        fireEvent.click(screen.getByRole("button", { name: "1 earlier still open" }));
        expect(openTask).toHaveBeenCalledWith(40);
        unmount();
        render(<Host repeat={monthly} readOnly />);
        expect(screen.getByText("Monthly on the 25th")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Monthly/ })).toBeNull();
    });
});

it("a changed repeat redraws its row, though the row's updated time did not move", () => {
    const row = { id: "41", updatedAt: "2026-12-25T00:00:00Z", repeat: null } as TaskTableProps;
    const [kept] = mergeProjectRows([row], [{ ...row }]);
    expect(kept).toBe(row);
    const [redrawn] = mergeProjectRows([row], [{ ...row, repeat: monthly }]);
    expect(redrawn.repeat).toEqual(monthly);
});
