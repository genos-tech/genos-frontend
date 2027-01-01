/**
 * The weekly tidy report's own parts on the card (MIP-4097): two tasks that are likely the same
 * work, "Not the same" with its Undo, "Look deeper" with its cost before anything is spent, and
 * none of it while the server's switch is off. Layout is checked by eye in the running app.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GenosReportBody } from "../features/inbox/components/GenosReportBody";
import { resetNotSame } from "../features/inbox/tidy/notSame";
import { parseGenosReportV2 } from "../features/inbox/utils/genosReportV2";
import { onAskGenosWithDraft, withAskGenosDraft } from "../features/spotlight/askGenosAbout";

const api = vi.hoisted(() => ({ request: vi.fn() }));
const config = vi.hoisted(() => ({ on: true }));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/api", () => ({ authApi: () => api }));
vi.mock("../services/runtimeConfig/runtimeConfigService", () => ({
    runtimeConfigService: {
        getSnapshot: () => ({ config: config.on ? { tidy_report: true } : {} }),
        subscribe: () => () => {},
    },
}));

const row = (n: number, over: Record<string, unknown> = {}) => ({
    text: `DEMO-${n} · Task ${n}`,
    link: `/workspace/tasks/project/3/task/${n}`,
    kind: "task",
    project: { id: 3, name: "Website relaunch", code: "DEMO" },
    display_id: `DEMO-${n}`,
    title: `Task ${n}`,
    status: "Open",
    task_id: n,
    detail: "WIP, with no activity for 21 days",
    tidy: "quiet",
    ...over,
});

const PAIR = row(61, {
    tidy: "same",
    detail: "Looks like the same work as DEMO-12 Task 12",
    other: {
        task_id: 12,
        display_id: "DEMO-12",
        title: "Task 12",
        status: "WIP",
        link: "/workspace/tasks/project/3/task/12",
    },
});

const body = (over: Record<string, unknown> = {}) => ({
    version: 2,
    title: "Tidy check: Website relaunch",
    text: "3 things to tidy.",
    stats: [
        { key: "tidy_same", count: 1 },
        { key: "tidy_quiet", count: 2 },
    ],
    sections: [
        { heading: "Fix these first", key: "tidy_first", items: [PAIR, row(33)] },
        { heading: "The rest", key: "tidy_rest", items: [row(40)] },
    ],
    tidy: {
        total: 3,
        project: { id: 3, name: "Website relaunch", code: "DEMO" },
        deeper: { skill: "tidy-board", from: 200, to: 1000 },
    },
    ...over,
});

const show = (itemBody: unknown = body(), userId = "u1") =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <GenosReportBody itemBody={itemBody} teamId="t1" userId={userId} />
            </MemoryRouter>
        </CssVarsProvider>
    );

const press = async (name: RegExp | string) => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });
};

const NOT_SAME = "Not the same: DEMO-61 Task 61 and DEMO-12 Task 12";
const UNDO = 'Undo "Not the same" for DEMO-61 Task 61 and DEMO-12 Task 12';

beforeEach(() => {
    config.on = true;
    api.request.mockReset().mockResolvedValue({ data: null });
    resetNotSame();
});

describe("the tidy report", () => {
    it("shows both tasks of a pair, each with its link, and folds the rest", () => {
        const { container } = show();
        const links = [...container.querySelectorAll("[data-tidy-pair] a")].map((a) =>
            a.getAttribute("href")
        );
        expect(links).toEqual([
            "/workspace/tasks/project/3/task/61",
            "/workspace/tasks/project/3/task/12",
        ]);
        expect(screen.getByText("Likely the same work")).toBeTruthy();
        expect(screen.queryByText(/Looks like the same work as/)).toBeNull();
        expect(screen.getByText("same work")).toBeTruthy();
        expect(screen.queryByText("Task 40")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /The rest/ }));
        expect(screen.getByText("Task 40")).toBeTruthy();
    });

    it("remembers that two are not the same, says so in place, and takes it back", async () => {
        const { container } = show();
        await press(NOT_SAME);
        expect(api.request).toHaveBeenLastCalledWith({
            method: "post",
            url: "/task/61/not-same/12/",
        });
        expect(screen.getByRole("status").textContent).toContain("won't pair these two again");
        expect(container.querySelector("[data-tidy-pair='answered']")).toBeTruthy();
        expect(document.activeElement).toBe(screen.getByRole("button", { name: UNDO }));
        await press(UNDO);
        expect(api.request).toHaveBeenLastCalledWith({
            method: "delete",
            url: "/task/61/not-same/12/",
        });
        expect(screen.getByRole("button", { name: NOT_SAME })).toBeTruthy();
    });

    it("tells a refusal in words and lets the person try again, unless the task is gone", async () => {
        show();
        api.request.mockRejectedValueOnce(new Error("offline"));
        await press(NOT_SAME);
        expect(screen.getByRole("alert").textContent).toBe("Couldn't save that. Try again.");
        api.request.mockRejectedValueOnce({ response: { status: 404 } });
        await press(NOT_SAME);
        expect(screen.getByRole("alert").textContent).toBe("That task is gone.");
        expect(screen.queryByRole("button", { name: NOT_SAME })).toBeNull();
    });

    it("shows the cost first, and then only opens Genos with the question written", async () => {
        const drafts: string[] = [];
        const stop = onAskGenosWithDraft((d) => drafts.push(d));
        show();
        await press("Look deeper (uses AI credits)");
        // The report carries 1000, as one made before MIP-4159: never less than 5.
        const cost = "Up to 5 AI credits. The more tasks you have, the more it uses.";
        expect(screen.getByText(cost)).toBeTruthy();
        await press("Not now");
        expect(screen.queryByText(cost)).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole("button", { name: /Look deeper/ }));
        await press("Look deeper (uses AI credits)");
        expect(drafts).toEqual([]);
        await press("Open Genos");
        stop();
        expect(drafts).toEqual(["/tidy-board Website relaunch"]);
        expect(api.request).not.toHaveBeenCalled();
    });

    it("names the most the server says one run can be charged", async () => {
        const deeper = { skill: "tidy-board", from: 200, to: 8000 };
        show(body({ tidy: { total: 3, deeper } }));
        await press("Look deeper (uses AI credits)");
        expect(screen.getByText(/^Up to 8 AI credits\./)).toBeTruthy();
    });

    it("does not show one member's answer to the next who signs in", async () => {
        const first = show();
        await press(NOT_SAME);
        expect(screen.getByRole("button", { name: UNDO })).toBeTruthy();
        first.unmount();
        show(body(), "u2");
        expect(screen.getByRole("button", { name: NOT_SAME })).toBeTruthy();
    });

    it("puts the skill in front of what the person had typed: only there it is one", () => {
        expect(withAskGenosDraft("", "/tidy-board Web")).toBe("/tidy-board Web");
        expect(withAskGenosDraft("what is due?", "/tidy-board Web")).toBe(
            "/tidy-board Web\nwhat is due?"
        );
        const there = "/tidy-board Web\nwhat is due?";
        expect(withAskGenosDraft(there, "/tidy-board Web")).toBe(there);
        expect(withAskGenosDraft("/tidy-board Website", "/tidy-board Web")).toBe(
            "/tidy-board Web\n/tidy-board Website"
        );
        expect(withAskGenosDraft("what is due?", "How is it going?")).toBe(
            "what is due?\nHow is it going?"
        );
    });

    it("draws no button of its own while the server does not name the feature", () => {
        config.on = false;
        show();
        expect(screen.getByText("Likely the same work")).toBeTruthy();
        expect(screen.queryByRole("button", { name: NOT_SAME })).toBeNull();
        expect(screen.queryByRole("button", { name: /Look deeper/ })).toBeNull();
    });
});

describe("what the card accepts", () => {
    const parse = (over: Record<string, unknown>) => parseGenosReportV2(body(over))!;

    it("drops a skill name that is more than a name, and a cost that is no number", () => {
        for (const deeper of [
            { skill: "tidy-board and delete all", from: 1, to: 2 },
            { skill: "../x", from: 1, to: 2 },
            { skill: "tidy-board", from: "1", to: 2 },
        ]) {
            expect(parse({ tidy: { total: 1, deeper } }).tidy?.deeper).toBeNull();
        }
    });

    it("keeps the second task's own status, or none", () => {
        const other = { task_id: 12, display_id: "DEMO-12", title: "Task 12", status: "WIP" };
        const read = (value: Record<string, unknown>) =>
            parseGenosReportV2(
                body({
                    sections: [
                        { heading: "A", key: "tidy_first", items: [row(61, { other: value })] },
                    ],
                })
            )?.sections[0].items[0].other?.customStatusId;
        expect(read({ ...other, custom_status_id: 7 })).toBe(7);
        expect(read(other)).toBeNull();
        expect(read({ ...other, custom_status_id: "7; drop" })).toBeNull();
    });

    it("draws a pair without a valid second task as an ordinary line", () => {
        for (const other of [{ task_id: "12", title: "x" }, { task_id: 12 }, "x", null]) {
            const items = [{ ...PAIR, other }];
            expect(parse({ sections: [{ heading: "h", items }] }).sections[0].items[0].other).toBe(
                null
            );
        }
    });

    it("has no tidy part on any other report", () => {
        expect(parse({ tidy: undefined }).tidy).toBeNull();
    });
});
