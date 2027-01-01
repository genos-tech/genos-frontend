/**
 * The buttons of the weekly tidy report (MIP-4100): one press, one fix, with Undo; a task of
 * another person names them first; "Review" shows what "Mark as the same" would do before it does
 * it; a task that changed since the report is left alone. Layout is checked by eye in the app.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GenosReportBody } from "../features/inbox/components/GenosReportBody";
import { resetNotSame } from "../features/inbox/tidy/notSame";
import { resetTidyFix } from "../features/inbox/tidy/tidyFix";

const api = vi.hoisted(() => ({ request: vi.fn(), post: vi.fn(), get: vi.fn() }));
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

const row = (n: number, over: Record<string, unknown> = {}) => ({
    text: `DEMO-${n} · Task ${n}`,
    link: `/workspace/tasks/project/3/task/${n}`,
    kind: "task",
    project: { id: 3, name: "Website relaunch", code: "DEMO" },
    display_id: `DEMO-${n}`,
    title: `Task ${n}`,
    status: "Blocked",
    task_id: n,
    detail: "Blocked, but nothing it waits for is still open",
    tidy: "status",
    fix: { code: "nothing_blocks", seen: SEEN, to: "Open" },
    ...over,
});

const PAIR = row(61, {
    tidy: "same",
    status: "Open",
    detail: "Looks like the same work as DEMO-12 Task 12",
    fix: { code: "same", seen: SEEN, other_seen: OTHER_SEEN },
    other: {
        task_id: 12,
        display_id: "DEMO-12",
        title: "Task 12",
        status: "WIP",
        link: "/workspace/tasks/project/3/task/12",
    },
});

const body = (items: unknown[]) => ({
    version: 2,
    title: "Tidy check: Website relaunch",
    text: "Things to tidy.",
    stats: [{ key: "tidy_status", count: items.length }],
    sections: [{ heading: "Fix these first", key: "tidy_first", items }],
    tidy: { total: items.length, project: { id: 3, name: "Website relaunch", code: "DEMO" } },
});

const show = (...items: unknown[]) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <GenosReportBody itemBody={body(items)} teamId="t1" userId="u1" />
            </MemoryRouter>
        </CssVarsProvider>
    );

const press = async (name: RegExp | string) => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });
};

const refusal = (status: number, code: string) => ({ response: { status, data: { code } } });

beforeEach(() => {
    config.on = true;
    resetNotSame();
    resetTidyFix();
    api.post.mockReset();
    api.get.mockReset();
    announced.mockReset();
    api.post.mockResolvedValue({ data: { status: "Open", undo: "token-1" } });
});

describe("one press on a line", () => {
    const SET_OPEN = "Set Open: DEMO-7 Task 7";

    it("fixes, says so, tells the task to be read again, and undoes", async () => {
        show(row(7));
        await press(SET_OPEN);
        expect(api.post).toHaveBeenCalledWith("/task/7/tidy-fix/", {
            code: "nothing_blocks",
            seen: SEEN,
            to: "Open",
        });
        expect(screen.getByRole("status").textContent).toBe("Set to Open.");
        expect(announced).toHaveBeenCalledWith(7, 3);
        expect(screen.queryByRole("button", { name: SET_OPEN })).toBeNull();

        api.post.mockResolvedValue({ data: { seen: { "7": OTHER_SEEN } } });
        await press("Undo for DEMO-7 Task 7");
        expect(api.post).toHaveBeenLastCalledWith("/task/tidy-undo/", { undo: "token-1" });
        expect(screen.getByRole("status").textContent).toBe("Undone.");

        // The next press goes with what the task looks like after the Undo.
        api.post.mockResolvedValue({ data: { status: "Open", undo: "token-2" } });
        await press(SET_OPEN);
        expect(api.post.mock.calls.at(-1)?.[1]).toMatchObject({ seen: OTHER_SEEN });
    });

    it("keeps the result and its Undo after a reload", async () => {
        const first = show(row(7));
        await press(SET_OPEN);
        first.unmount();
        resetTidyFix(false);
        show(row(7));
        expect(screen.getByRole("status").textContent).toBe("Set to Open.");
        expect(screen.getByRole("button", { name: "Undo for DEMO-7 Task 7" })).toBeTruthy();
    });

    it("names the other person before it changes their task", async () => {
        show(row(7, { fix: { code: "nothing_blocks", seen: SEEN, to: "Open", owner: "Mika" } }));
        await press(SET_OPEN);
        expect(api.post).not.toHaveBeenCalled();
        expect(screen.getByText("This is Mika's task. Set it to Open?")).toBeTruthy();
        await press("Cancel");
        expect(screen.queryByText(/Mika's task/)).toBeNull();
        await press(SET_OPEN);
        await press(SET_OPEN);
        expect(api.post).toHaveBeenCalledTimes(1);
    });

    it("leaves a task that changed since the report, and says so", async () => {
        api.post.mockRejectedValue(refusal(409, "changed"));
        show(row(7));
        await press(SET_OPEN);
        expect(screen.getByRole("alert").textContent).toBe(
            "Changed since this report. Nothing was done."
        );
        expect(screen.queryByRole("button", { name: SET_OPEN })).toBeNull();
        expect(announced).not.toHaveBeenCalled();
    });

    it("puts a task that has no place under one", async () => {
        const parent = { task_id: 90, display_id: "DEMO-90", title: "Billing" };
        show(row(8, { tidy: "no_place", fix: { code: "no_place", seen: SEEN, parent } }));
        await press("Put under DEMO-90 Billing: DEMO-8 Task 8");
        expect(api.post).toHaveBeenCalledWith("/task/8/tidy-fix/", {
            code: "no_place",
            seen: SEEN,
            parent_id: 90,
        });
        expect(screen.getByRole("status").textContent).toBe("Put under DEMO-90 Billing.");
    });

    it("draws no button while the switch is off, or for a fix that is not whole", () => {
        config.on = false;
        const off = show(row(7));
        expect(screen.queryByRole("button", { name: SET_OPEN })).toBeNull();
        off.unmount();
        config.on = true;
        show(row(7, { fix: { code: "nothing_blocks", seen: "not-a-stamp", to: "Open" } }));
        expect(screen.queryByRole("button", { name: SET_OPEN })).toBeNull();
    });
});

describe("two tasks that are the same work", () => {
    const REVIEW = "Review: DEMO-61 Task 61 and DEMO-12 Task 12";
    const about = (n: number, over: Record<string, unknown> = {}) => ({
        task_id: n,
        display_id: `DEMO-${n}`,
        title: `Task ${n}`,
        status: "Open",
        owner: "",
        comments: 2,
        sub_tasks: 0,
        ...over,
    });
    const preview = (over: Record<string, unknown> = {}) => ({
        data: {
            mode: "mark",
            why: "",
            keep: about(12, { comments: 6 }),
            drop: about(61, { owner: "Ravi", sub_tasks: 1 }),
            sub_tasks: 1,
            waiting: 1,
            blockers: 0,
            pull_requests: 0,
            freed: 0,
            ...over,
        },
    });

    it("shows what would happen, marks on the second press, and undoes", async () => {
        api.get.mockResolvedValue(preview());
        api.post.mockResolvedValue({ data: { mode: "mark", undo: "token-3" } });
        show(PAIR);
        await press(REVIEW);
        expect(api.get).toHaveBeenCalledWith("/task/61/same-as/12/", {
            params: { seen: SEEN, other_seen: OTHER_SEEN },
        });
        expect(screen.getByText("Sub-tasks that move to DEMO-12: 1")).toBeTruthy();
        expect(screen.getByText("DEMO-61 is Ravi's task.")).toBeTruthy();
        expect(api.post).not.toHaveBeenCalled();

        await press("Mark as the same");
        expect(api.post).toHaveBeenCalledWith("/task/61/same-as/12/", {
            seen: SEEN,
            other_seen: OTHER_SEEN,
        });
        expect(screen.getByRole("status").textContent).toBe(
            "Marked as the same. DEMO-61 is rejected."
        );
        expect(announced).toHaveBeenCalledWith(61, 3);
        expect(announced).toHaveBeenCalledWith(12, 3);

        api.post.mockResolvedValue({ data: { seen: { "61": OTHER_SEEN, "12": SEEN } } });
        await press("Undo for DEMO-61 Task 61");
        expect(screen.getByRole("status").textContent).toBe("Undone.");
        expect(screen.getByRole("button", { name: REVIEW })).toBeTruthy();
    });

    it("swaps which one is kept", async () => {
        api.get.mockResolvedValue(preview());
        show(PAIR);
        await press(REVIEW);
        await press("Swap");
        expect(api.get).toHaveBeenLastCalledWith("/task/12/same-as/61/", {
            params: { seen: OTHER_SEEN, other_seen: SEEN },
        });
    });

    it("says why two tasks are only linked", async () => {
        api.get.mockResolvedValue(preview({ mode: "link_only", why: "other_project" }));
        api.post.mockResolvedValue({ data: { mode: "link_only", undo: "token-4" } });
        show(PAIR);
        await press(REVIEW);
        expect(screen.getByText(/so they are only linked/)).toBeTruthy();
        await press("Link the two");
        expect(screen.getByRole("status").textContent).toBe("Linked. Neither task changed.");
    });

    it("says what stops waiting across two projects", async () => {
        api.get.mockResolvedValue(preview({ sub_tasks: 0, waiting: 0, freed: 2 }));
        show(PAIR);
        await press(REVIEW);
        expect(screen.getByText("Tasks that will no longer wait for DEMO-61: 2")).toBeTruthy();
    });

    it("does nothing with a pair that changed since the report", async () => {
        api.get.mockRejectedValue(refusal(409, "changed"));
        show(PAIR);
        await press(REVIEW);
        expect(screen.getByRole("alert").textContent).toBe(
            "Changed since this report. Nothing was done."
        );
        expect(screen.queryByRole("button", { name: "Mark as the same" })).toBeNull();
    });
});
