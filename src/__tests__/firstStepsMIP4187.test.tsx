/**
 * The first steps of a new person (MIP-4187): which page opens, what each one shows, and that
 * nothing is said which the server did not say.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FirstRecord, FirstStepsState } from "../features/firstSteps/firstStepsApi";
import FirstStepsPage from "../features/firstSteps/FirstStepsPage";
import { recordHref } from "../features/firstSteps/recordHref";
import {
    DONE_POLLS_MS,
    HELP_AFTER_MS,
    POLL_MS,
    SLOW_AFTER_MS,
    SLOW_POLL_MS,
} from "../features/firstSteps/useFirstStepsState";
import { enFull as en } from "../i18n/locales/en/full";
import { firstStepsPath, readFirstStepsPlace } from "../utils/firstSteps";
import { CLAUDE_CODE_ABOUT_URL, CLAUDE_DIRECTORY_URL, PLUGIN_COMMANDS } from "../utils/mcpConnect";

vi.mock("../context/authState", async (original) => ({
    ...(await original<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "tok" }),
}));

const fetchFirstSteps = vi.fn();
vi.mock("../features/firstSteps/firstStepsApi", () => ({
    fetchFirstSteps: (...a: unknown[]) => fetchFirstSteps(...a),
}));

const ensureFirstProject = vi.fn();
vi.mock("../features/firstSteps/firstProjectApi", () => ({
    ensureFirstProject: (...a: unknown[]) => ensureFirstProject(...a),
}));

const fetchAgentFeatures = vi.fn();
vi.mock("../services/agentApi", () => ({
    fetchAgentFeatures: (...a: unknown[]) => fetchAgentFeatures(...a),
}));

const s = en.firstSteps;

const NOTHING: FirstStepsState = { connected: false, app: null, record: null };
const CONNECTED: FirstStepsState = { connected: true, app: "claude", record: null };

const RECORD: FirstRecord = {
    kind: "task",
    app: "claude",
    at: new Date().toISOString(),
    title: "Plan the trip",
    display_id: "WRD-1",
    task: { task_id: 7, project_id: 3 },
    steps: [
        { title: "Pick dates", done: true },
        { title: "Book rooms", done: false },
    ],
    counts: { tasks: 1, steps: 2, notes: 0, decisions: 1 },
};

const Where = () => {
    const { pathname, search } = useLocation();
    return <div data-testid="address">{pathname + search}</div>;
};

const address = () => screen.getByTestId("address").textContent;

const open = (path = "/first-steps") =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route element={<FirstStepsPage />} path="/first-steps" />
                <Route element={null} path="*" />
            </Routes>
            <Where />
        </MemoryRouter>
    );

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });

const setVisibility = (value: "visible" | "hidden") => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
    localStorage.setItem("teamId", "team-1");
    fetchFirstSteps.mockReset();
    fetchFirstSteps.mockResolvedValue(NOTHING);
    fetchAgentFeatures.mockReset();
    fetchAgentFeatures.mockResolvedValue({ tier: "core", trial_ends_at: null });
    ensureFirstProject.mockReset();
    ensureFirstProject.mockResolvedValue(9);
});

afterEach(() => {
    vi.useRealTimers();
    setVisibility("visible");
    localStorage.clear();
    sessionStorage.clear();
});

describe("the address", () => {
    it("holds the step, how Claude is used and the kind of work", () => {
        const path = firstStepsPath({ step: "job", use: "code", work: "research" });
        expect(path).toBe("/first-steps?step=job&with=code&work=research");
        expect(readFirstStepsPlace("?step=job&with=code&work=research")).toEqual({
            step: "job",
            use: "code",
            work: "research",
        });
    });

    it("names no step when bare or wrong", () => {
        expect(readFirstStepsPlace("").step).toBeNull();
        expect(readFirstStepsPlace("?step=nope").step).toBeNull();
    });
});

describe("which page the bare address opens", () => {
    it("someone new is asked where they use Claude, and the title takes the focus", async () => {
        open();
        const title = await heading(s.whereTitle);
        expect(document.activeElement).toBe(title);
        expect(address()).toBe("/first-steps?step=where");
        expect(fetchFirstSteps).toHaveBeenCalledWith("tok", "team-1");
    });

    it("someone with a connected app starts at the job", async () => {
        fetchFirstSteps.mockResolvedValue(CONNECTED);
        open();
        await heading(s.jobTitle);
        expect(address()).toBe("/first-steps?step=job");
    });

    it("someone with a record never sees it", async () => {
        fetchFirstSteps.mockResolvedValue({ ...CONNECTED, record: RECORD });
        open();
        await waitFor(() => expect(address()).toBe("/workspace"));
    });

    it("someone with no workspace yet goes to the team page", async () => {
        localStorage.removeItem("teamId");
        open();
        await waitFor(() => expect(address()).toBe("/jointeam"));
        expect(fetchFirstSteps).not.toHaveBeenCalled();
    });
});

describe("the steps", () => {
    it("the app way shows the directory link, and Back returns", async () => {
        const user = userEvent.setup();
        open("/first-steps?step=where");
        await user.click(await screen.findByRole("button", { name: new RegExp(s.whereApp) }));
        await heading(s.connectTitle);
        expect(address()).toBe("/first-steps?step=connect");
        const link = screen.getByRole("link", { name: s.appOpenButton });
        expect(link.getAttribute("href")).toBe(CLAUDE_DIRECTORY_URL);
        expect(link.getAttribute("rel")).toContain("noopener");
        await user.click(screen.getByRole("button", { name: s.back }));
        await heading(s.whereTitle);
    });

    it("the question has a way out for someone who does not know the names", async () => {
        open("/first-steps?step=where");
        await heading(s.whereTitle);
        expect(screen.getByText(s.whereUnsure, { exact: false })).toBeTruthy();
        const link = screen.getByRole("link", { name: s.whereCodeAbout });
        expect(link.getAttribute("href")).toBe(CLAUDE_CODE_ABOUT_URL);
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toContain("noopener");
    });

    it("the app way adds the line to paste, the one Settings shows (MIP-4200)", async () => {
        open("/first-steps?step=connect");
        await heading(s.connectTitle);
        const ai = en.settings.connectedApps.connectAi;
        expect([...document.querySelectorAll("pre")].map((c) => c.textContent)).toEqual([
            ai.prefText,
        ]);
        expect(screen.getByText(ai.prefWhereClaudeDesktop)).toBeTruthy();
        expect(screen.getByRole("button", { name: ai.prefCopyAria })).toBeTruthy();
    });

    it.each([
        ["", false],
        ["&with=code", true],
    ])("only Claude Code is told it need not mention Genos (%s)", async (query, said) => {
        open(`/first-steps?step=job${query}`);
        await heading(s.jobTitle);
        expect(screen.queryByText(s.jobLeadAlone, { exact: false }) !== null).toBe(said);
    });

    it("the Claude Code way shows the commands, left to right", async () => {
        open("/first-steps?step=connect&with=code");
        await heading(s.connectTitle);
        const commands = [...document.querySelectorAll("pre")];
        expect(commands.map((c) => c.textContent)).toEqual([
            ...PLUGIN_COMMANDS,
            // For VS Code, which has no `/plugin` (MIP-4297): the name to add in its window.
            "genos-tech/genos-claude-plugin",
            "/mcp",
            "/genos:setup",
        ]);
        expect(commands.every((c) => c.getAttribute("dir") === "ltr")).toBe(true);
        expect(screen.queryByRole("link", { name: s.appOpenButton })).toBeNull();
    });

    it("promises a free month only when the server gives its end", async () => {
        open("/first-steps?step=connect");
        await heading(s.connectTitle);
        await waitFor(() => expect(fetchAgentFeatures).toHaveBeenCalled());
        expect(screen.queryByText(/Free for 30 days/)).toBeNull();
    });

    it("names the end of the free month", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2027-01-01T12:00:00Z") });
        fetchAgentFeatures.mockResolvedValue({
            tier: "core",
            trial_ends_at: "2027-01-31T12:00:00Z",
        });
        open("/first-steps?step=connect");
        expect(
            await screen.findByText(/Free for 30 days, no card \(until January 31\)/)
        ).toBeTruthy();
    });

    it("does not promise 30 days to someone near the end of the free month", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2027-01-27T12:00:00Z") });
        fetchAgentFeatures.mockResolvedValue({
            tier: "core",
            trial_ends_at: "2027-01-31T12:00:00Z",
        });
        open("/first-steps?step=connect");
        await heading(s.connectTitle);
        await act(() => vi.advanceTimersByTimeAsync(50));
        expect(screen.queryByText(/Free for 30 days/)).toBeNull();
    });

    it("says so on the Free plan, with the way to the plan page", async () => {
        fetchAgentFeatures.mockResolvedValue({ tier: "free", trial_ends_at: null });
        open("/first-steps?step=connect");
        const link = await screen.findByRole("link", { name: en.settings.tabs.planUsage });
        expect(link.getAttribute("href")).toBe("/workspace?settings=planUsage");
    });

    it("notices the connection and waits for Next", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        open("/first-steps?step=connect");
        await heading(s.connectTitle);
        expect(screen.getAllByText(s.waitingConnect).length).toBeGreaterThan(0);
        fetchFirstSteps.mockResolvedValue(CONNECTED);
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
        expect(screen.getAllByText("Claude is connected.").length).toBeGreaterThan(0);
        expect(address()).toBe("/first-steps?step=connect");
        await userEvent
            .setup({ advanceTimers: vi.advanceTimersByTime })
            .click(screen.getByRole("button", { name: s.next }));
        await heading(s.jobTitle);
    });

    it("the kind of work changes the two jobs, each with its own Copy", async () => {
        const user = userEvent.setup();
        open("/first-steps?step=job");
        await heading(s.jobTitle);
        expect(screen.getByText(s.jobs.code[0])).toBeTruthy();
        await user.click(screen.getByRole("button", { name: s.work.research }));
        expect(screen.getByText(s.jobs.research[0])).toBeTruthy();
        expect(screen.queryByText(s.jobs.code[0])).toBeNull();
        expect(
            screen.getByRole("button", { name: s.work.research }).getAttribute("aria-pressed")
        ).toBe("true");
        expect(screen.getByRole("button", { name: `Copy: ${s.jobs.research[1]}` })).toBeTruthy();
        expect(address()).toBe("/first-steps?step=job&work=research");
    });

    it("opens what Claude wrote when it arrives, with its real steps and counts", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        fetchFirstSteps.mockResolvedValue(CONNECTED);
        open("/first-steps?step=job");
        await heading(s.jobTitle);
        fetchFirstSteps.mockResolvedValue({ ...CONNECTED, record: RECORD });
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
        await heading("Claude wrote this down for you");
        expect(address()).toBe("/first-steps?step=done");
        expect(screen.getByText("Plan the trip")).toBeTruthy();
        expect(screen.getByText("Pick dates")).toBeTruthy();
        expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
            `Pick dates${s.stepDone}`,
            `Book rooms${s.stepOpen}`,
        ]);
        expect(
            screen.getByText(/^1 task, 2 steps, 1 decision\. Written by Claude, /)
        ).toBeTruthy();
        expect(screen.queryByRole("button", { name: s.skip })).toBeNull();
        await userEvent
            .setup({ advanceTimers: vi.advanceTimersByTime })
            .click(screen.getByRole("link", { name: s.open }));
        expect(address()).toBe("/workspace/tasks/project/3/task/7");
    });

    it("shows a note when the first record is a note", async () => {
        fetchFirstSteps.mockResolvedValue({
            connected: true,
            app: null,
            record: {
                ...RECORD,
                kind: "note",
                app: null,
                task: undefined,
                display_id: undefined,
                note: { note_type: 1, note_id: 9 },
                title: "Interview plan",
                preview: "Talk to five people",
                steps: [],
                counts: { tasks: 0, steps: 0, notes: 1, decisions: 0 },
            },
        });
        open("/first-steps?step=done");
        await heading(s.doneTitleAny);
        expect(screen.getByText("Talk to five people")).toBeTruthy();
        expect(screen.getByText(s.doneLeadNote)).toBeTruthy();
    });

    it("never shows a made-up record: done with nothing written goes back to the job", async () => {
        open("/first-steps?step=done");
        await heading(s.jobTitle);
    });

    it.each(["where", "connect", "job"])("Skip on %s ends it", async (step) => {
        const user = userEvent.setup();
        open(`/first-steps?step=${step}`);
        await user.click(await screen.findByRole("button", { name: s.skip }));
        expect(address()).toBe("/workspace");
    });

    it("back after Skip does not reopen the pages; the link does", async () => {
        const user = userEvent.setup();
        let go!: ReturnType<typeof useNavigate>;
        const Nav = () => {
            go = useNavigate();
            return null;
        };
        render(
            <MemoryRouter initialEntries={["/first-steps?step=where"]}>
                <Routes>
                    <Route element={<FirstStepsPage />} path="/first-steps" />
                    <Route element={null} path="*" />
                </Routes>
                <Where />
                <Nav />
            </MemoryRouter>
        );
        await user.click(await screen.findByRole("button", { name: new RegExp(s.whereApp) }));
        await user.click(await screen.findByRole("button", { name: s.skip }));
        expect(address()).toBe("/workspace");
        await act(async () => void go(-1));
        await waitFor(() => expect(address()).toBe("/workspace"));
        await act(async () => void go("/first-steps"));
        await heading(s.whereTitle);
    });

    it("keeps asking on the last step while there is no answer at all", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: false });
        fetchFirstSteps.mockResolvedValue(null);
        open("/first-steps?step=done");
        await act(() => vi.advanceTimersByTimeAsync(DONE_POLLS_MS * 2));
        fetchFirstSteps.mockResolvedValue({ ...CONNECTED, record: RECORD });
        await act(() => vi.advanceTimersByTimeAsync(SLOW_POLL_MS));
        expect(screen.getByText("Plan the trip")).toBeTruthy();
    });

    it("without Claude: the demo asks first, or write the first task", async () => {
        const user = userEvent.setup();
        open("/first-steps?step=where");
        await user.click(await screen.findByRole("button", { name: new RegExp(s.whereNone) }));
        await heading(s.lookTitle);
        await user.click(screen.getByRole("button", { name: new RegExp(s.demo) }));
        expect(screen.getByRole("alert").textContent).toBe(s.demoConfirm);
        expect(document.activeElement?.textContent).toBe(s.cancel);
        await user.click(screen.getByRole("button", { name: s.cancel }));
        expect(screen.queryByRole("alert")).toBeNull();
        await user.click(screen.getByRole("button", { name: new RegExp(s.write) }));
        await waitFor(() => expect(address()).toBe("/workspace/tasks/project/9?new=task"));
        expect(ensureFirstProject).toHaveBeenCalledTimes(1);
        expect(ensureFirstProject).toHaveBeenCalledWith("tok", "team-1", s.firstProjectName);
        expect(localStorage.getItem("lastProjectId")).toBe("9");
    });

    it("opens the Tasks page when no project can be had", async () => {
        ensureFirstProject.mockResolvedValue(null);
        const user = userEvent.setup();
        open("/first-steps?step=look");
        await heading(s.lookTitle);
        await user.click(screen.getByRole("button", { name: new RegExp(s.write) }));
        await waitFor(() => expect(address()).toBe("/workspace/tasks"));
    });
});

describe("waiting", () => {
    it("shows calm help after three minutes, not an error", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        open("/first-steps?step=connect");
        await heading(s.connectTitle);
        expect(screen.queryByRole("link", { name: s.guideLink })).toBeNull();
        await act(() => vi.advanceTimersByTimeAsync(HELP_AFTER_MS));
        const link = screen.getByRole("link", { name: s.guideLink });
        expect(link.getAttribute("href")).toBe("/docs/quick-start");
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("asks every 5 seconds, slower after two minutes, and not while hidden", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: false });
        open("/first-steps?step=job");
        await act(() => vi.advanceTimersByTimeAsync(0));
        fetchFirstSteps.mockClear();
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 4));
        expect(fetchFirstSteps).toHaveBeenCalledTimes(4);

        await act(() => vi.advanceTimersByTimeAsync(SLOW_AFTER_MS));
        fetchFirstSteps.mockClear();
        await act(() => vi.advanceTimersByTimeAsync(SLOW_POLL_MS * 4));
        expect(fetchFirstSteps).toHaveBeenCalledTimes(4);

        act(() => setVisibility("hidden"));
        // The one already timed may go; nothing after it.
        await act(() => vi.advanceTimersByTimeAsync(SLOW_POLL_MS));
        fetchFirstSteps.mockClear();
        await act(() => vi.advanceTimersByTimeAsync(SLOW_POLL_MS * 10));
        expect(fetchFirstSteps).not.toHaveBeenCalled();

        await act(async () => setVisibility("visible"));
        expect(fetchFirstSteps).toHaveBeenCalledTimes(1);
    });
});

describe("Open it", () => {
    const note = (n: NonNullable<FirstRecord["note"]>): FirstRecord => ({
        ...RECORD,
        task: undefined,
        note: n,
    });

    it("goes to the record itself", () => {
        expect(recordHref(RECORD)).toBe("/workspace/tasks/project/3/task/7");
        expect(recordHref(note({ note_type: 1, note_id: 9 }))).toBe("/workspace/notes/my/9");
        expect(recordHref(note({ note_type: 1, note_id: 9, team_folder: true }))).toBe(
            "/workspace/notes/team/9"
        );
        expect(
            recordHref(note({ note_type: 2, note_id: 9, project_id: 3, task_id: 7 }))
        ).toContain("/9");
        expect(
            recordHref(
                note({ note_type: 3, note_id: 9, chat_type: 1, chat_id: "c1", thread_id: null })
            )
        ).toMatch(/^\/workspace\/notes\/chat\/[a-z]+\/c1\/thread\/0\/note\/9$/);
    });
});
