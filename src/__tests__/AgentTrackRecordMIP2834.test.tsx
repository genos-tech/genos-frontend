/**
 * MIP-2834: the "Changed by a person soon after" block of the Agent Activity tab.
 *
 * Covers the typed client, the block's three states (too little data, nothing changed back, the
 * counts), the list fold, the links, the tab's requests (one per filter change, nothing for the
 * kind filter) and that a failure hides only the block. Layout at 390 and 1440 px is not testable
 * in jsdom; it is checked in a real browser (see the PR).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { createTheme, THEME_ID, ThemeProvider } from "@mui/material/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AgentActivityTab } from "../features/tasks/components/dashboard/agentActivity/AgentActivityTab";
import { AgentTrackRecord } from "../features/tasks/components/dashboard/agentActivity/AgentTrackRecord";
import {
    loadAgentTrackRecord,
    trackRecordParams,
    type TrackRecord,
    type TrackRecordAgent,
    type TrackRecordItem,
} from "../features/tasks/services/loadAgentTrackRecord";
import { parseActivityRows } from "../features/tasks/utils/activityDeepLink";
import { authApi } from "../services/api";

vi.mock("../components/ui/avatars/UserAvatar", () => ({
    UserAvatar: ({ userId }: { userId: string }) => <span data-testid={`user-avatar-${userId}`} />,
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../services/api", () => ({ authApi: vi.fn() }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../features/tasks/services/loadTeamTasks", () => ({
    loadTeamTasks: vi.fn().mockResolvedValue([]),
}));

const get = vi.fn();
const TEAM = "team-1";

const pair = (count: number, of: number) => ({ count, of });

const claude = (over: Partial<TrackRecordAgent> = {}): TrackRecordAgent => ({
    agent: "claude",
    closes_reopened: pair(1, 265),
    status_changed_back: pair(13, 2644),
    due_date_changed_back: pair(0, 151),
    bodies_restored: pair(0, 129),
    bodies_edited: pair(18, 129),
    calls_refused: pair(0, 10203),
    sessions_without_completion_comment: pair(12, 55),
    changes: 3189,
    changed: 32,
    ...over,
});

const apiKey = (over: Partial<TrackRecordAgent> = {}): TrackRecordAgent =>
    claude({
        agent: "api_key",
        closes_reopened: pair(2, 118),
        status_changed_back: pair(8, 779),
        due_date_changed_back: pair(0, 33),
        bodies_restored: pair(0, 141),
        bodies_edited: pair(15, 141),
        calls_refused: pair(5, 1182),
        sessions_without_completion_comment: pair(14, 63),
        changes: 1071,
        changed: 25,
        ...over,
    });

const item = (n: number, over: Partial<TrackRecordItem> = {}): TrackRecordItem => ({
    measure: "closes_reopened",
    agent: "claude",
    task_id: 200 + n,
    display_id: `APP-${200 + n}`,
    project_id: 1,
    title: `Task ${n}`,
    person: "Aiko",
    agent_activity_id: 1000 + n,
    person_activity_id: 2000 + n,
    agent_changed_at: "2026-12-03T10:00:00Z",
    changed_by_person_at: "2026-12-04T10:00:00Z",
    hours_between: 24,
    agent_value: null,
    person_value: "Open",
    ...over,
});

const record = (over: Partial<TrackRecord> = {}): TrackRecord => ({
    agents: [claude(), apiKey()],
    items: [
        item(1),
        item(2, {
            measure: "status_changed_back",
            person: "Ken",
            hours_between: 5,
            agent_value: "WIP",
        }),
        item(3, { measure: "bodies_edited", hours_between: 3 }),
        item(4, { measure: "bodies_edited" }),
        item(5, { measure: "bodies_edited" }),
        item(6, { agent: "api_key" }),
    ],
    ...over,
});

const wrap = (ui: React.ReactElement, url = "/workspace/tasks?view=agent") =>
    render(
        <CssVarsProvider>
            <ThemeProvider theme={{ [THEME_ID]: createTheme({ cssVariables: true }) }}>
                <MemoryRouter initialEntries={[url]}>
                    <Routes>
                        <Route element={ui} path="/workspace/tasks" />
                        <Route element={<Where />} path="*" />
                    </Routes>
                </MemoryRouter>
            </ThemeProvider>
        </CssVarsProvider>
    );

const Where = () => {
    const l = useLocation();
    return <div data-testid="where">{`${l.pathname}${l.search}`}</div>;
};

beforeEach(() => {
    get.mockReset();
    vi.mocked(authApi).mockReset();
    vi.mocked(authApi).mockReturnValue({ get } as unknown as ReturnType<typeof authApi>);
});

describe("the block", () => {
    it("shows the counts as in the mock, per app, with the first app's list open", () => {
        wrap(<AgentTrackRecord days={31} view={{ status: "ready", record: record() }} />);
        expect(
            screen.getByRole("heading", { name: "Changed by a person soon after" })
        ).toBeTruthy();
        const [first, second] = screen.getAllByTestId("track-record-app");
        expect(within(first).getByTestId("track-record-summary").textContent).toBe(
            "32 of 3,189 changes were changed by a person soon after"
        );
        expect(within(first).getByTestId("track-record-closes_reopened").textContent).toContain(
            "1 of 265"
        );
        expect(
            within(first).getByTestId("track-record-status_changed_back").textContent
        ).toContain("13 of 2,644");
        expect(within(first).getByTestId("track-record-bodies_edited").textContent).toContain(
            "18 of 129"
        );
        expect(within(first).getByText(/Refused calls/).textContent).toContain("0 of 10,203");
        expect(
            within(first).getByText(/Sessions with no completion comment/).textContent
        ).toContain("12 of 55");
        // Counts only: no percentage anywhere.
        expect(document.body.textContent).not.toMatch(/\d%/);
        const open = within(first).getByTestId("track-record-toggle");
        expect(open.getAttribute("aria-expanded")).toBe("true");
        expect(open.textContent).toBe("Hide the 32 changes");
        expect(
            within(second).getByTestId("track-record-toggle").getAttribute("aria-expanded")
        ).toBe("false");
    });

    it("the fold is a real button that shows and hides the list", () => {
        wrap(<AgentTrackRecord days={31} view={{ status: "ready", record: record() }} />);
        const [, second] = screen.getAllByTestId("track-record-app");
        const toggle = within(second).getByTestId("track-record-toggle");
        expect(toggle.tagName).toBe("BUTTON");
        expect(within(second).queryAllByTestId("track-record-item")).toHaveLength(0);
        fireEvent.click(toggle);
        expect(toggle.getAttribute("aria-expanded")).toBe("true");
        expect(within(second).getAllByTestId("track-record-item")).toHaveLength(1);
        fireEvent.click(toggle);
        expect(within(second).queryAllByTestId("track-record-item")).toHaveLength(0);
    });

    it("words each item neutrally and offers 'Show N more' past four", () => {
        wrap(<AgentTrackRecord days={31} view={{ status: "ready", record: record() }} />);
        const [first] = screen.getAllByTestId("track-record-app");
        const rows = within(first).getAllByTestId("track-record-item");
        expect(rows).toHaveLength(4);
        expect(rows[0].textContent).toContain("Reopened by Aiko 1 day after Claude closed it");
        expect(rows[1].textContent).toContain(
            "Status set back to Open by Ken 5 hours after Claude set WIP"
        );
        expect(rows[2].textContent).toContain(
            "Body edited by Aiko 3 hours after Claude rewrote it"
        );
        expect(document.body.textContent).not.toMatch(/wrong|mistake|fixed/i);
        fireEvent.click(within(first).getByRole("button", { name: "Show 1 more" }));
        expect(within(first).getAllByTestId("track-record-item")).toHaveLength(5);
        // 32 counted, 5 listed: the list says it holds the newest only.
        expect(within(first).getByText("The newest 5 are listed.")).toBeTruthy();
    });

    it("each item opens its task, and 'See both changes' opens the history at the two rows", async () => {
        wrap(<AgentTrackRecord days={31} view={{ status: "ready", record: record() }} />);
        const [first] = screen.getAllByTestId("track-record-app");
        const rows = within(first).getAllByTestId("track-record-item");
        fireEvent.click(within(rows[0]).getByRole("button", { name: "#APP-201 Task 1" }));
        await waitFor(() =>
            expect(screen.getByTestId("where").textContent).toBe(
                "/workspace/tasks/project/1/task/201"
            )
        );
    });

    it("'See both changes' carries the two history rows", async () => {
        wrap(<AgentTrackRecord days={31} view={{ status: "ready", record: record() }} />);
        const [first] = screen.getAllByTestId("track-record-app");
        fireEvent.click(within(first).getAllByTestId("track-record-see-both")[0]);
        await waitFor(() =>
            expect(screen.getByTestId("where").textContent).toBe(
                "/workspace/tasks/project/1/task/201?activity=1001%2C2001"
            )
        );
        expect(parseActivityRows("?activity=1001%2C2001")).toEqual([1001, 2001]);
        expect(parseActivityRows("?activity=1,x,3")).toEqual([1]);
        expect(parseActivityRows("?activity=1,2,3")).toEqual([1, 2]);
        expect(parseActivityRows("")).toEqual([]);
    });

    it("says 'too little data' under 10 changes, without counts or a list", () => {
        wrap(
            <AgentTrackRecord
                days={31}
                view={{
                    status: "ready",
                    record: record({
                        agents: [claude({ agent: "other_app", changes: 6, changed: 1 })],
                        items: [],
                    }),
                }}
            />
        );
        expect(screen.getByTestId("track-record-too-few").textContent).toBe(
            "Only 6 changes in 31 days. Too few to say anything yet: this shows once an app has 10 changes."
        );
        expect(screen.queryByTestId("track-record-summary")).toBeNull();
        expect(screen.queryByTestId("track-record-toggle")).toBeNull();
    });

    it("says nothing changed back, and keeps the refused calls and sessions lines", () => {
        wrap(
            <AgentTrackRecord
                days={31}
                view={{
                    status: "ready",
                    record: record({
                        agents: [
                            claude({
                                agent: "other_app",
                                changes: 110,
                                changed: 0,
                                calls_refused: pair(1, 830),
                                sessions_without_completion_comment: pair(1, 6),
                            }),
                        ],
                        items: [],
                    }),
                }}
            />
        );
        expect(screen.getByTestId("track-record-summary").textContent).toBe(
            "None of its 110 changes was changed by a person within 2 days, and no task it closed was reopened."
        );
        expect(screen.getByText(/Refused calls/).textContent).toContain("1 of 830");
        expect(screen.queryByTestId("track-record-toggle")).toBeNull();
    });

    it("shows nothing at all when hidden, and a skeleton while loading", () => {
        const { container, rerender } = wrap(
            <AgentTrackRecord days={7} view={{ status: "hidden" }} />
        );
        expect(container.querySelector("[data-testid=track-record]")).toBeNull();
        expect(screen.queryByTestId("track-record-loading")).toBeNull();
        rerender(
            <CssVarsProvider>
                <MemoryRouter>
                    <AgentTrackRecord days={7} view={{ status: "loading" }} />
                </MemoryRouter>
            </CssVarsProvider>
        );
        expect(screen.getByTestId("track-record-loading")).toBeTruthy();
    });
});

describe("the client", () => {
    const query = {
        teamId: TEAM,
        days: 14 as const,
        projectId: 2,
        agent: "claude" as const,
        userId: null,
        kind: "task_status" as const,
    };

    it("sends the tab's filters, but not the kind of work", () => {
        const params = Object.fromEntries(trackRecordParams(query));
        expect(params).toEqual({ team_id: TEAM, days: "14", project_id: "2", agent: "claude" });
    });

    it("keeps only the viewer's apps: a person, or an app it does not know, is dropped", async () => {
        get.mockResolvedValueOnce({
            data: {
                agents: [claude(), { ...claude(), agent: "person" }],
                items: [item(1), { ...item(2), agent: "person" }],
            },
        });
        const result = await loadAgentTrackRecord("t", query);
        expect(result.status).toBe("ok");
        if (result.status === "ok") {
            expect(result.record.agents.map((a) => a.agent)).toEqual(["claude"]);
            expect(result.record.items.map((i) => i.task_id)).toEqual([201]);
        }
    });

    it("is hidden when no app changed anything, when switched off, and on any failure", async () => {
        get.mockResolvedValueOnce({ data: { enabled: false, agents: [], items: [] } });
        expect((await loadAgentTrackRecord("t", query)).status).toBe("hidden");
        get.mockRejectedValueOnce(
            Object.assign(new Error("x"), { isAxiosError: true, response: { status: 500 } })
        );
        expect((await loadAgentTrackRecord("t", query)).status).toBe("hidden");
        get.mockRejectedValueOnce(
            Object.assign(new Error("x"), { isAxiosError: true, response: { status: 404 } })
        );
        expect((await loadAgentTrackRecord("t", query)).status).toBe("hidden");
    });
});

describe("in the tab", () => {
    const workPage = {
        window: { days: 7, since: "2026-11-14T00:00:00Z", until: "2026-11-21T00:00:00Z" },
        totals: { by_agent: { claude: 31 }, decisions: 0, changes: 31 },
        by_user_agent: [],
        groups: [],
        decisions: [],
        connections: [],
        sessions: { items: [], total: 0 },
        next_cursor: null,
    };
    const routes = (track: () => unknown) =>
        get.mockImplementation(async (url: string) => {
            if (url === "/agent/work/") return { data: workPage };
            return track();
        });
    const trackCalls = () =>
        get.mock.calls
            .filter((c) => c[0] === "/agent/track-record/")
            .map((c) => Object.fromEntries(c[1].params as URLSearchParams));

    it("sits under the summary tiles and follows the period and project filters", async () => {
        routes(() => ({ data: record() }));
        wrap(
            <AgentActivityTab projects={[{ id: 1, name: "Launch" }]} teamId={TEAM} />,
            "/workspace/tasks?view=agent&period=14&project=1&kind=note"
        );
        await screen.findByTestId("track-record");
        expect(trackCalls()).toEqual([{ team_id: TEAM, days: "14", project_id: "1" }]);
        const tiles = screen.getByTestId("agent-total-claude");
        const block = screen.getByTestId("track-record");
        expect(
            tiles.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it("asks again when a filter changes", async () => {
        routes(() => ({ data: record() }));
        wrap(
            <AgentActivityTab projects={[{ id: 1, name: "Launch" }]} teamId={TEAM} />,
            "/workspace/tasks?view=agent"
        );
        await screen.findByTestId("track-record");
        expect(trackCalls()).toHaveLength(1);
        fireEvent.click(screen.getByRole("combobox", { name: "Period" }));
        fireEvent.click(await screen.findByRole("option", { name: "Last 31 days" }));
        await waitFor(() => expect(trackCalls()).toHaveLength(2));
        expect(trackCalls()[1].days).toBe("31");
    });

    it("hides only the block when its request fails; the rest of the tab stays", async () => {
        routes(() => {
            throw Object.assign(new Error("boom"), {
                isAxiosError: true,
                response: { status: 500 },
            });
        });
        wrap(
            <AgentActivityTab projects={[{ id: 1, name: "Launch" }]} teamId={TEAM} />,
            "/workspace/tasks?view=agent"
        );
        await screen.findByTestId("agent-total-claude");
        await waitFor(() => expect(trackCalls()).toHaveLength(1));
        await waitFor(() => expect(screen.queryByTestId("track-record-loading")).toBeNull());
        expect(screen.queryByTestId("track-record")).toBeNull();
        expect(screen.getByTestId("agent-total-claude").textContent).toBe("31");
    });

    it("draws no block when the API answers with no apps (a teammate's filter, or the switch off)", async () => {
        routes(() => ({ data: { enabled: true, agents: [], items: [] } }));
        wrap(
            <AgentActivityTab projects={[{ id: 1, name: "Launch" }]} teamId={TEAM} />,
            "/workspace/tasks?view=agent&person=3f2c9a1e-5b7d-4c8e-9f10-112233445566"
        );
        await screen.findByTestId("agent-total-claude");
        await waitFor(() => expect(screen.queryByTestId("track-record-loading")).toBeNull());
        expect(screen.queryByTestId("track-record")).toBeNull();
        expect(trackCalls()[0].user_id).toBe("3f2c9a1e-5b7d-4c8e-9f10-112233445566");
    });
});

describe("the deep link", () => {
    it("opens a task on its Activity tab when the address names history rows", async () => {
        const { renderHook, act } = await import("@testing-library/react");
        const { useInitialTabIndex } = await import(
            "../features/tasks/components/contents/utils/useInitialTabIndex"
        );
        window.history.pushState({}, "", "/workspace/tasks/project/1/task/5?activity=1%2C2");
        const link = renderHook(() => useInitialTabIndex(5));
        act(() => {
            link.result.current.markCommentsLoaded(3);
            link.result.current.markNotesLoaded(0);
        });
        expect(link.result.current.tabIndex).toBe(3);
        window.history.pushState({}, "", "/workspace/tasks/project/1/task/6");
        const plain = renderHook(() => useInitialTabIndex(6));
        act(() => {
            plain.result.current.markCommentsLoaded(3);
            plain.result.current.markNotesLoaded(0);
        });
        expect(plain.result.current.tabIndex).toBe(0);
    });
});
