/**
 * MIP-4201: the Inbox's "Agent work" tab.
 *
 * Pins where the bare Inbox address opens, that only one tab number counts the agent questions,
 * what each section says (never more than Genos knows), that a task with an open question is under
 * "Needs you" only, the new person's view, and a server without the endpoint (no tab).
 */
import type { ComponentProps } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { VirtuosoMockContext } from "react-virtuoso";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InboxHome } from "../features/inbox/inboxHome";
import type { InboxHomeProps } from "../features/inbox/types/inboxTypes";
import { ar } from "../i18n/locales/ar";
import { inbox as en } from "../i18n/locales/en/inbox";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const server = vi.hoisted(() => ({ get: vi.fn(), navigate: vi.fn() }));

vi.mock("../services/api", () => ({ authApi: () => ({ get: server.get }) }));
vi.mock("../db/workers/channels", () => ({ inboxChannel: { request: vi.fn() } }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));
vi.mock("../services/appNavigate", async (original) => ({
    ...(await original<object>()),
    requestAppNavigate: server.navigate,
}));

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const row = (taskId: number, title: string, extra: object = {}) => ({
    task_id: taskId,
    display_id: `AG-${taskId}`,
    title,
    project_id: 7,
    project_name: "Agents",
    app: "claude",
    at: minutesAgo(2),
    due_date: null,
    updates: [
        { kind: "comment", text: `newest on ${title}`, at: minutesAgo(2), app: "claude" },
        { kind: "status", status: "WIP", at: minutesAgo(40), app: null, name: "Aiko" },
    ],
    ...extra,
});

const list = (items: object[] = [], total = items.length) => ({ items, total });

const board = (extra: object = {}) => ({
    connected: true,
    trial_ends_at: null,
    today: new Date().toLocaleDateString("en-CA"),
    active: list(),
    finished: list(),
    planned: list(),
    unconfirmed: list(),
    ...extra,
});

let answer: object = board();

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    answer = board();
    server.navigate.mockReset();
    server.get.mockReset();
    server.get.mockImplementation((url: string) =>
        url === "/agent/board/" ? Promise.resolve({ data: answer }) : Promise.resolve({ data: {} })
    );
});

const notFound = () =>
    server.get.mockImplementation(() =>
        Promise.reject({ isAxiosError: true, response: { status: 404 } })
    );

const question = (taskId: number) => ({
    question: {
        taskId,
        displayId: `AG-${taskId}`,
        taskTitle: "Pick a name",
        projectId: 7,
        commentId: 1,
        question: "Which name?",
        options: ["Ada", "Bo"],
        recommendation: "Ada",
        dueDate: null,
        askedBy: null,
        askedAt: "",
        path: "",
    },
});

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

let team = 0;

const open = (
    path: string,
    useIM: Partial<InboxHomeProps["useIM"]> = {},
    teamId = `team-${++team}`
) => {
    const props = {
        myself: { userId: "me", teamId },
        useIM: {
            inboxItems: [],
            unReadActivityCount: 0,
            unReadRequestCount: 0,
            funcSetInboxItems: vi.fn(),
            ...useIM,
        },
    } as unknown as ComponentProps<typeof InboxHome>;
    return render(
        <CssVarsProvider>
            <VirtuosoMockContext.Provider value={{ viewportHeight: 800, itemHeight: 80 }}>
                <MemoryRouter initialEntries={[path]}>
                    <Routes>
                        <Route element={<InboxHome {...props} />} path="/workspace/inbox/*" />
                    </Routes>
                    <Where />
                </MemoryRouter>
            </VirtuosoMockContext.Provider>
        </CssVarsProvider>
    );
};

const where = () => screen.getByTestId("where").textContent;
const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

describe("where the Inbox opens", () => {
    it("on Agent work, first in the row, for a person who has connected an AI app", async () => {
        open("/workspace/inbox");
        await waitFor(() => expect(where()).toBe("/workspace/inbox/agents"));
        expect(tabs()).toEqual(["Agent work", "Activities", "Requests"]);
        expect(screen.getAllByRole("tab")[0]).toHaveAttribute("aria-selected", "true");
    });

    it("on Activities for everybody else, who can still open the tab", async () => {
        answer = { connected: false, trial_ends_at: null };
        open("/workspace/inbox");
        await waitFor(() => expect(where()).toBe("/workspace/inbox/activities"));
        expect(tabs()).toEqual(["Agent work", "Activities", "Requests"]);
    });

    it("keeps a link to another tab", async () => {
        open("/workspace/inbox/requests");
        await waitFor(() => expect(tabs()).toHaveLength(3));
        expect(where()).toBe("/workspace/inbox/requests");
    });

    it("has no tab on a server without the endpoint", async () => {
        notFound();
        open("/workspace/inbox/agents");
        await waitFor(() => expect(where()).toBe("/workspace/inbox/activities"));
        expect(tabs()).toEqual(["Activities", "Requests"]);
    });
});

describe("the numbers on the tabs", () => {
    const useIM = { openQuestionCount: 2, unReadRequestCount: 3 };

    it("counts the questions on Agent work only", async () => {
        open("/workspace/inbox/activities", useIM);
        await waitFor(() => expect(tabs()).toEqual(["Agent work2", "Activities", "Requests3"]));
    });

    it("leaves them on Requests when there is no such tab", async () => {
        notFound();
        open("/workspace/inbox/activities", useIM);
        await waitFor(() => expect(tabs()).toEqual(["Activities", "Requests5"]));
    });
});

describe("the sections", () => {
    const busy = () =>
        board({
            active: list([row(1, "Moving")]),
            finished: list([row(2, "Shipped", { at: new Date().toISOString() })]),
            planned: list(
                [3, 4, 5, 6, 7].map((id) => row(id, `Plan ${id}`, { at: null, updates: [] })),
                9
            ),
            unconfirmed: list([row(8, "Quiet one", { at: "2026-11-02T09:00:00+00:00" })]),
        });

    it("say what Genos knows, three planned rows first", async () => {
        answer = busy();
        open("/workspace/inbox/agents");
        const planned = await screen.findByRole("region", { name: "Planned · 9" });
        expect(screen.getByRole("region", { name: "Active now · 1" })).toHaveTextContent(
            "2 min ago·Agents·Claude"
        );
        expect(screen.getByRole("region", { name: "Finished today · 1" })).toHaveTextContent(
            /Reported done \d/
        );
        expect(screen.getByRole("region", { name: "Not confirmed · 1" })).toHaveTextContent(
            "Last sign Nov 2"
        );
        expect(within(planned).getAllByText("Not started", { exact: false })).not.toHaveLength(0);
        expect(within(planned).queryByText("Plan 6")).toBeNull();
        await userEvent.click(within(planned).getByRole("button", { name: "Show 2 more" }));
        expect(within(planned).getByText("Plan 7")).toBeInTheDocument();
        expect(within(planned).getByRole("button", { name: /Plan 6/ })).toHaveFocus();
        expect(planned).toHaveTextContent("4 more are not listed here.");
    });

    it("open a row in place: the last updates and Open task", async () => {
        answer = busy();
        open("/workspace/inbox/agents");
        const button = await screen.findByRole("button", { name: /Moving/ });
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(button).toHaveTextContent("newest on Moving");
        await userEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");
        const section = screen.getByRole("region", { name: "Active now · 1" });
        expect(section).toHaveTextContent("Status: In Progress");
        expect(section).toHaveTextContent("Aiko");
        await userEvent.click(within(section).getByRole("button", { name: "Open task" }));
        expect(where()).toBe("/workspace/tasks/project/7/task/1");
    });

    it("are reached from the numbers, and marked", async () => {
        answer = busy();
        open("/workspace/inbox/agents");
        const numbers = await screen.findByRole("group", { name: "Agent work at a glance" });
        expect(within(numbers).getByRole("button", { name: /Needs you/ })).toBeDisabled();
        const section = await screen.findByRole("region", { name: "Finished today · 1" });
        await userEvent.click(within(numbers).getByRole("button", { name: /Finished/ }));
        expect(section).toHaveAttribute("data-marked", "true");
        expect(within(section).getByRole("heading")).toHaveFocus();
    });

    it("keep a task with an open question under Needs you only", async () => {
        answer = board({ active: list([row(1, "Moving"), row(9, "Pick a name")]) });
        open("/workspace/inbox/agents", {
            openQuestionCount: 1,
            questions: { cards: [question(9)], history: [], answer: vi.fn() },
        } as never);
        expect(await screen.findByRole("region", { name: "Active now · 1" })).toHaveTextContent(
            "Moving"
        );
        expect(screen.getByRole("region", { name: "Needs you · 1" })).toHaveTextContent(
            "Which name?"
        );
        expect(screen.queryByRole("button", { name: /Pick a name/ })).toBeNull();
    });

    it("say a saved answer is read later, never that it was received", async () => {
        open("/workspace/inbox/agents", {
            questions: {
                cards: [{ ...question(9), outcome: { kind: "saved", answer: "Ada" } }],
                history: [],
                answer: vi.fn(),
            },
        } as never);
        expect(await screen.findByTestId("agent-question-answer")).toHaveTextContent(
            "Saved: Ada. Your AI app finds it the next time it opens the task."
        );
    });

    it("show an answered task again once its app has done something newer", async () => {
        answer = board({
            active: list([row(9, "Pick a name", { at: minutesAgo(1) })]),
            unconfirmed: list([row(8, "Quiet one", { at: minutesAgo(90) })]),
        });
        const saved = (taskId: number) => ({
            ...question(taskId),
            outcome: { kind: "saved", answer: "Ada" },
            answeredAt: Date.now() - 5 * 60_000,
        });
        open("/workspace/inbox/agents", {
            questions: { cards: [saved(9), saved(8)], history: [], answer: vi.fn() },
        } as never);
        expect(await screen.findByRole("region", { name: "Active now · 1" })).toHaveTextContent(
            "Pick a name"
        );
        expect(screen.queryByRole("region", { name: /Not confirmed/ })).toBeNull();
    });

    it("say when a read failed, and call nothing old active", async () => {
        answer = board({ active: list([row(1, "Moving", { at: minutesAgo(45) })]) });
        open("/workspace/inbox/agents");
        await screen.findByText("No agent work to show right now.");
        expect(screen.queryByText("Moving")).toBeNull();
        server.get.mockImplementation(() => Promise.reject(new Error("offline")));
        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load agent work.");
        expect(screen.queryByText("No agent work to show right now.")).toBeNull();
    });

    // MIP-4264: in the flow, a long list made the whole page scroll, sidebar and all.
    it("scroll inside the tab, and stop there at the end", async () => {
        open("/workspace/inbox/agents");
        const box = await screen.findByTestId("agent-work");
        const style = getComputedStyle(box);
        expect(style.position).toBe("absolute");
        expect(style.overflowY).toBe("auto");
        expect(style.overscrollBehavior).toBe("contain");
    });

    it("say one calm line when there is nothing", async () => {
        open("/workspace/inbox/agents");
        expect(await screen.findByText("No agent work to show right now.")).toBeInTheDocument();
    });

    it("has no Unread filter, which the other tabs keep", async () => {
        open("/workspace/inbox/agents");
        await screen.findByTestId("agent-work");
        expect(screen.queryByTestId("inbox-unread-filter")).toBeNull();
    });
});

describe("a person who has never connected an AI app", () => {
    it("sees what the tab is for, and one button to the connect steps", async () => {
        answer = board({ connected: false, trial_ends_at: "2027-01-20T00:00:00+00:00" });
        open("/workspace/inbox/agents");
        await userEvent.click(await screen.findByRole("button", { name: "Connect Claude" }));
        expect(server.navigate).toHaveBeenCalledWith("/first-steps");
        expect(
            screen.getByText(/^Free until January \d+\. No card needed\.$/)
        ).toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Agent work at a glance" })).toBeNull();
    });

    it("sees no free month when the server says none", async () => {
        answer = board({ connected: false });
        open("/workspace/inbox/agents");
        await screen.findByRole("button", { name: "Connect Claude" });
        expect(screen.queryByText(/Free until/)).toBeNull();
    });
});

describe("the words", () => {
    it.each(Object.entries({ ja, zh, es, fr, hi, ar }))("are all there in %s", (_, messages) => {
        const own = (messages as { inbox: typeof en }).inbox;
        expect(Object.keys(own.agentWork).sort()).toEqual(Object.keys(en.agentWork).sort());
        expect(own.tabs.agentWork).not.toBe(en.tabs.agentWork);
        for (const [key, value] of Object.entries(en.agentWork)) {
            const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
            expect(holes(own.agentWork[key as keyof typeof en.agentWork])).toEqual(holes(value));
        }
    });
});

describe("the open questions, on opening the Inbox (MIP-4279)", () => {
    it("are read on the way in, and again on opening Agent work", async () => {
        const refresh = vi.fn(async () => {});
        const questions = { cards: [], history: [], openCount: 0, answer: vi.fn(), refresh };
        open("/workspace/inbox/activities", { questions } as never);
        await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
        await userEvent.click(await screen.findByRole("tab", { name: /Agent work/ }));
        await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
    });
});
