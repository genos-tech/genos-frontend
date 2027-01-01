/**
 * The grouped tidy report (MIP-4100): every line asks one question and has two answers of one
 * look, the first group is open, a group shows a few lines and says how many more, and what was
 * pressed is said on the line with Undo. Layout is checked by eye in the app.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GenosReportBody } from "../features/inbox/components/GenosReportBody";
import { resetNotSame } from "../features/inbox/tidy/notSame";
import { resetTidyFix } from "../features/inbox/tidy/tidyFix";

const api = vi.hoisted(() => ({
    request: vi.fn(),
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
}));
const config = vi.hoisted(() => ({ on: true }));
const announced = vi.hoisted(() => vi.fn());

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/api", () => ({ authApi: () => api }));
vi.mock("../services/runtimeConfig/runtimeConfigService", () => ({
    runtimeConfigService: {
        getSnapshot: () => ({ config: config.on ? { tidy_report: true } : {} }),
        subscribe: () => () => {},
    },
}));
vi.mock("../features/tasks/quickStatus/useQuickStatusChange", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    announceTaskChange: announced,
}));

const SEEN = "0123456789abcdef";
const OTHER_SEEN = "fedcba9876543210";
const FUTURE = "2999-01-10";
const LATER = "2999-01-18";

type Fix = Record<string, unknown>;

const row = (n: number, fix: Fix, over: Record<string, unknown> = {}) => ({
    text: `DEMO-${n} · Task ${n}: why`,
    link: `/workspace/tasks/project/3/task/${n}`,
    kind: "task",
    project: { id: 3, name: "Website relaunch", code: "DEMO" },
    display_id: `DEMO-${n}`,
    title: `Task ${n}`,
    status: "Open",
    task_id: n,
    detail: `Reason ${n}`,
    tidy: "status",
    fix: { seen: SEEN, ...fix },
    ...over,
});

const group = (key: string, items: unknown[], total = items.length) => ({
    heading: `Question ${key}?`,
    key: `tidy_q_${key}`,
    total,
    items,
});

const show = (...sections: unknown[]) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <GenosReportBody
                    itemBody={{
                        version: 2,
                        title: "Tidy check: Website relaunch",
                        text: "9 things to decide. Start anywhere; the rest waits.",
                        sections,
                        tidy: { total: 9 },
                    }}
                    teamId="t1"
                    userId="u1"
                />
            </MemoryRouter>
        </CssVarsProvider>
    );

const press = async (name: RegExp | string) => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });
};

/** The names of the buttons on one line, in order. */
const buttonsOf = (n: number) =>
    screen
        .getAllByRole("button", { name: new RegExp(`: DEMO-${n} Task ${n}$`) })
        .map((b) => b.getAttribute("aria-label")!.replace(/: DEMO-\d+ Task \d+$/, ""));

beforeEach(() => {
    config.on = true;
    resetNotSame();
    resetTidyFix();
    for (const call of Object.values(api)) call.mockReset();
    announced.mockReset();
    api.post.mockResolvedValue({ data: { status: "Closed", undo: "token-1" } });
    api.put.mockResolvedValue({ data: { previous: null } });
    api.delete.mockResolvedValue({ data: {} });
});

const move = (who: string, taskId: number, field: string, to: string, owner?: string) => ({
    who,
    task_id: taskId,
    display_id: `DEMO-${taskId}`,
    field,
    to,
    ...(owner ? { owner } : {}),
});

/** One line of each kind, with the two answers it must have. */
const KINDS: [string, Fix, string[]][] = [
    ["under_finished", { code: "under_finished", to: "Closed" }, ["Close it", "Move it…"]],
    [
        "under_finished",
        { code: "under_finished", to: "Closed", milestone: true },
        ["Close it", "Keep"],
    ],
    ["in_progress", { code: "quiet", to: "Open" }, ["Back to Open", "Keep"]],
    ["still_needed", { code: "still_needed", to: "Rejected" }, ["Keep", "Won't do"]],
    ["nothing_blocks", { code: "nothing_blocks", to: "Open" }, ["Set Open", "Keep Blocked"]],
    ["still_waits", { code: "still_waits", to: "Blocked" }, ["Set Blocked", "Keep Open"]],
    ["all_done", { code: "all_done", to: "Closed" }, ["Close it", "Keep open"]],
    [
        "due_after_milestone",
        {
            code: "due_after_milestone",
            moves: [move("task", 7, "due_date", FUTURE), move("milestone", 2, "due_date", LATER)],
        },
        ["Task → Jan 10, 2999", "Milestone → Jan 18, 2999"],
    ],
    [
        "dates",
        {
            code: "due_before_start",
            moves: [move("start", 7, "start_date", "2001-01-10"), move("due", 7, "due_date", "")],
        },
        ["Start → Jan 10, 2001", "Change due date…"],
    ],
    [
        "dates",
        {
            // A due day named a week ago that has passed since.
            code: "due_before_blocker",
            moves: [
                move("task", 7, "due_date", "2001-01-10"),
                move("other", 5, "due_date", FUTURE),
            ],
        },
        ["Change DEMO-7's date…", "DEMO-5 → Jan 10, 2999"],
    ],
    [
        "no_place",
        { code: "no_place", parent: { task_id: 4, display_id: "DEMO-4", title: "Billing" } },
        ["Put under DEMO-4 Billing", "Keep"],
    ],
    ["no_place", { code: "no_place" }, ["Choose a place…", "Keep"]],
];

describe("every line has two answers", () => {
    it.each(KINDS)("%s", (key, fix, answers) => {
        show(group(key, [row(7, fix)]));
        expect(buttonsOf(7)).toEqual(answers);
        // No status dropdown, and none of the other reports' "On it" / "Not important".
        expect(screen.queryByRole("button", { name: /On it|Not important|Change status/ })).toBe(
            null
        );
    });

    it("draws no buttons with the switch off", () => {
        config.on = false;
        show(group("all_done", [row(7, { code: "all_done", to: "Closed" })]));
        expect(screen.queryByRole("button", { name: /: DEMO-7/ })).toBeNull();
        expect(screen.getByText("Reason 7")).toBeTruthy();
    });
});

describe("the groups", () => {
    const lines = [1, 2, 3, 4, 5].map((n) => row(n, { code: "all_done", to: "Closed" }));
    const more = { text: "and 12 more tasks", kind: "more" };

    it("opens the first, says how many, and shows a few lines", async () => {
        show(
            group("all_done", [...lines, more], 17),
            group("still_waits", [row(9, { code: "still_waits", to: "Blocked" })])
        );
        const first = screen.getByRole("button", { name: /Question all_done\?/ });
        const second = screen.getByRole("button", { name: /Question still_waits\?/ });
        expect(first.getAttribute("aria-expanded")).toBe("true");
        expect(second.getAttribute("aria-expanded")).toBe("false");
        expect(within(first).getByText("17")).toBeTruthy();
        expect(screen.queryByText("Task 4")).toBeNull();
        expect(screen.queryByText("and 12 more tasks")).toBeNull();

        await press("Show 2 more");
        expect(screen.getByText("Task 5")).toBeTruthy();
        expect(screen.getByText("and 12 more tasks")).toBeTruthy();
        // No chips that only repeat the groups.
        expect(document.querySelector("[data-report-stat]")).toBeNull();
    });
});

describe("a press", () => {
    it("closes, says so on the line, and undoes", async () => {
        show(group("all_done", [row(7, { code: "all_done", to: "Closed" })]));
        await press("Close it: DEMO-7 Task 7");
        expect(api.post).toHaveBeenCalledWith("/task/7/tidy-fix/", {
            code: "all_done",
            seen: SEEN,
            to: "Closed",
        });
        expect(screen.getByRole("status").textContent).toBe("Set to Closed.");
        expect(screen.queryByRole("button", { name: /^Keep open/ })).toBeNull();

        api.post.mockResolvedValue({ data: { seen: { "7": OTHER_SEEN } } });
        await press("Undo for DEMO-7 Task 7");
        expect(api.post).toHaveBeenLastCalledWith("/task/tidy-undo/", { undo: "token-1" });
        expect(screen.getByRole("button", { name: "Close it: DEMO-7 Task 7" })).toBeTruthy();
    });

    it("keeps with the reports' own answer, and Undo takes it back", async () => {
        show(group("still_needed", [row(7, { code: "still_needed", to: "Rejected" })]));
        await press("Keep: DEMO-7 Task 7");
        expect(api.post).not.toHaveBeenCalled();
        // "tidy", so the server keeps the task among the top items.
        expect(api.put.mock.calls[0].slice(0, 2)).toEqual([
            "/user/memory/marks/7/",
            { mark: "not_important", source: "tidy" },
        ]);
        expect(screen.getByRole("status").textContent).toBe(
            "Kept. Not asked again until it changes."
        );

        await press("Undo for DEMO-7 Task 7");
        expect(api.delete.mock.calls[0][0]).toBe("/user/memory/marks/7/");
        expect(screen.getByRole("button", { name: "Keep: DEMO-7 Task 7" })).toBeTruthy();
    });

    it("says when keeping cannot be remembered", async () => {
        api.put.mockRejectedValue({ response: { status: 409, data: { code: "recording_off" } } });
        show(group("still_needed", [row(7, { code: "still_needed", to: "Rejected" })]));
        await press("Keep: DEMO-7 Task 7");
        expect(screen.getByRole("status").textContent).toContain("remembering answers is off");
    });

    it("asks first about open sub-tasks and another person's task", async () => {
        show(
            group("still_needed", [
                row(7, { code: "still_needed", to: "Rejected", owner: "Mika", below: 3 }),
            ])
        );
        await press("Won't do: DEMO-7 Task 7");
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByRole("status").textContent).toBe(
            "Open sub-tasks under it: 3. They will count as Rejected too. This is Mika's task. Set it to Rejected?"
        );
        await press("Won't do: DEMO-7 Task 7");
        expect(api.post).toHaveBeenCalledWith("/task/7/tidy-fix/", {
            code: "still_needed",
            seen: SEEN,
            to: "Rejected",
        });
    });

    it("says on the line why it did not go through", async () => {
        api.post.mockRejectedValue({ response: { status: 409, data: { code: "changed" } } });
        show(group("all_done", [row(7, { code: "all_done", to: "Closed" })]));
        await press("Close it: DEMO-7 Task 7");
        expect(screen.getByRole("alert").textContent).toBe(
            "Changed since this report. Nothing was done."
        );
        expect(screen.queryByRole("button", { name: /: DEMO-7/ })).toBeNull();
    });

    it("moves the date the button named", async () => {
        api.post.mockResolvedValue({ data: { date: FUTURE, still: false, undo: "token-2" } });
        const moves = [
            move("task", 7, "due_date", FUTURE),
            move("milestone", 2, "due_date", LATER),
        ];
        show(group("due_after_milestone", [row(7, { code: "due_after_milestone", moves })]));
        await press("Task → Jan 10, 2999: DEMO-7 Task 7");
        expect(api.post).toHaveBeenCalledWith("/task/7/tidy-date/", {
            code: "due_after_milestone",
            seen: SEEN,
            task_id: 7,
            field: "due_date",
            date: FUTURE,
            picked: false,
        });
        expect(screen.getByRole("status").textContent).toBe("DEMO-7: date moved to Jan 10, 2999.");
    });

    it("lets the person pick a day for one that is past, and says if it still does not fit", async () => {
        api.post.mockResolvedValue({ data: { date: LATER, still: true, undo: "token-3" } });
        const moves = [
            move("start", 7, "start_date", "2001-01-10"),
            move("due", 7, "due_date", ""),
        ];
        show(group("dates", [row(7, { code: "due_before_start", moves })]));
        await press("Change due date…: DEMO-7 Task 7");
        const input = document.querySelector<HTMLInputElement>('input[type="date"]')!;
        fireEvent.change(input, { target: { value: LATER } });
        await press("Change date");
        expect(api.post.mock.calls[0][1]).toMatchObject({
            field: "due_date",
            date: LATER,
            picked: true,
            was: "2001-01-10",
        });
        expect(screen.getByRole("status").textContent).toBe(
            "DEMO-7: date moved to Jan 18, 2999. The dates still don't fit."
        );
    });

    it("keeps the other date when one is not the reader's to change", async () => {
        api.post.mockRejectedValue({ response: { status: 403, data: { code: "members_only" } } });
        const moves = [
            move("task", 7, "due_date", FUTURE),
            move("milestone", 2, "due_date", LATER),
        ];
        show(group("due_after_milestone", [row(7, { code: "due_after_milestone", moves })]));
        await press("Milestone → Jan 18, 2999: DEMO-7 Task 7");
        expect(screen.getByRole("alert")).toBeTruthy();
        expect(buttonsOf(7)).toEqual(["Task → Jan 10, 2999"]);
    });

    it("names both tasks by id on a blocker's line", () => {
        const moves = [move("task", 7, "due_date", LATER), move("other", 3, "due_date", FUTURE)];
        show(group("dates", [row(7, { code: "due_before_blocker", moves })]));
        expect(buttonsOf(7)).toEqual(["DEMO-7 → Jan 18, 2999", "DEMO-3 → Jan 10, 2999"]);
    });

    it("does not take a due date that is over", async () => {
        const moves = [
            move("start", 7, "start_date", "2001-01-10"),
            move("due", 7, "due_date", ""),
        ];
        show(group("dates", [row(7, { code: "due_before_start", moves })]));
        await press("Change due date…: DEMO-7 Task 7");
        const input = document.querySelector<HTMLInputElement>('input[type="date"]')!;
        fireEvent.change(input, { target: { value: "2001-02-01" } });
        expect(screen.getByRole("button", { name: "Change date" })).toHaveProperty(
            "disabled",
            true
        );
    });

    it("moves a task to a place picked from the server's list", async () => {
        api.get.mockResolvedValue({
            data: {
                places: [{ task_id: 4, display_id: "DEMO-4", title: "Billing", milestone: true }],
                more: false,
            },
        });
        show(group("under_finished", [row(7, { code: "under_finished", to: "Closed" })]));
        await press("Move it…: DEMO-7 Task 7");
        expect(api.get).toHaveBeenCalledWith("/task/7/tidy-places/", { params: { q: "" } });
        expect(screen.getByRole("button", { name: "No parent or milestone" })).toBeTruthy();
        await press(/DEMO-4/);
        expect(api.post).toHaveBeenCalledWith("/task/7/tidy-fix/", {
            code: "under_finished",
            seen: SEEN,
            parent_id: 4,
        });
        expect(screen.getByRole("status").textContent).toBe("Put under DEMO-4 Billing.");
    });

    it("tells two tasks apart, and undoes it", async () => {
        api.request.mockResolvedValue({ data: {} });
        show(
            group("same", [
                row(
                    61,
                    { code: "same", other_seen: OTHER_SEEN },
                    {
                        tidy: "same",
                        detail: "Reads like DEMO-12 Task 12",
                        other: {
                            task_id: 12,
                            display_id: "DEMO-12",
                            title: "Task 12",
                            status: "WIP",
                            link: "/workspace/tasks/project/3/task/12",
                        },
                    }
                ),
            ])
        );
        expect(buttonsOf(61)).toEqual(["Compare", "Different"]);
        expect(screen.getByRole("link", { name: "Reads like DEMO-12 Task 12" })).toBeTruthy();
        await press("Different: DEMO-61 Task 61");
        expect(api.request).toHaveBeenLastCalledWith({
            method: "post",
            url: "/task/61/not-same/12/",
        });
        await press("Undo for DEMO-61 Task 61");
        expect(api.request).toHaveBeenLastCalledWith({
            method: "delete",
            url: "/task/61/not-same/12/",
        });
        expect(buttonsOf(61)).toEqual(["Compare", "Different"]);
    });
});
