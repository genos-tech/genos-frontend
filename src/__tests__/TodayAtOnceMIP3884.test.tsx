/**
 * MIP-3884: coming back to the dashboard shows the last "Today" at once while the new one loads.
 * It is kept in memory only, for one person in one team, and forgotten at sign-out and team
 * change. Layout is not testable in jsdom; it is checked in a real browser (see the PR).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { switchTeam } from "../features/admin/services/switchTeam";
import { BriefingToday, normaliseBriefing } from "../features/today/briefingToday";
import { TodayBriefing } from "../features/today/TodayBriefing";
import { forgetToday } from "../features/today/todayMemory";
import { useAgentsToday } from "../features/today/useAgentsToday";
import { useBriefingToday } from "../features/today/useBriefingToday";
import { authApi } from "../services/api";
import { forgetPersonsRows } from "../utils/forgetPersonsRows";

vi.mock("../services/api", () => ({ authApi: vi.fn(), forgetApiWaiting: vi.fn() }));
vi.mock("../features/admin/services/joinTeam", () => ({
    joinTeam: vi.fn().mockResolvedValue({}),
}));

const answer = (title: string): BriefingToday =>
    normaliseBriefing({
        window: {
            since: "2026-11-22T00:00:00Z",
            until: "2026-11-22T09:00:00Z",
            timeZone: "UTC",
            localDate: "2026-11-22",
        },
        overdue: [{ taskId: 11, projectId: 3, displayId: "WEB-4", title, daysUntilDue: -2 }],
        overdueCount: 1,
    });

const never = () => new Promise<never>(() => {});
/** The next requests answer with these, in order; then they never answer. */
const server = (...answers: (() => Promise<unknown>)[]) => {
    const get = vi.fn(never);
    for (const a of answers) get.mockImplementationOnce(a as () => Promise<never>);
    vi.mocked(authApi).mockReturnValue({ get } as never);
    return get;
};
const gives = (title: string) => () => Promise.resolve({ data: answer(title) });
const fails = (status: number) => () =>
    Promise.reject(Object.assign(new Error("no"), { isAxiosError: true, response: { status } }));

const open = (user = "u", team = "t") => renderHook(() => useBriefingToday("tok", team, user));
const titleOf = (view: { data: BriefingToday | null }) => view.data?.overdue[0]?.title ?? null;

/** Load Today once and leave, as a visit to the dashboard does. */
const visit = async (title: string, user = "u", team = "t") => {
    server(gives(title));
    const view = open(user, team);
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    view.unmount();
};

beforeEach(() => {
    forgetToday();
    window.localStorage.clear();
    window.sessionStorage.clear();
    // A time the page counts from, as after any earlier visit.
    window.sessionStorage.setItem("genos.today.since.u.t", new Date().toISOString());
});
afterEach(() => vi.useRealTimers());

describe("the last Today, while the new one loads", () => {
    it("is on screen from the first render and is replaced by the new answer", async () => {
        await visit("first");
        let arrive: (v: unknown) => void = () => {};
        server(() => new Promise((resolve) => (arrive = resolve)));
        const view = open();
        expect(view.result.current.status).toBe("ready");
        expect(titleOf(view.result.current)).toBe("first");
        expect(view.result.current.updating).toBe(true);
        await act(async () => arrive({ data: answer("second") }));
        expect(titleOf(view.result.current)).toBe("second");
        expect(view.result.current.updating).toBe(false);
    });

    it("asks the same question again after a first visit, so the list does not empty", async () => {
        window.sessionStorage.clear();
        await visit("first");
        // Leaving has set "last looked": without a kept answer the next view counts from it.
        const get = server();
        expect(titleOf(open().result.current)).toBe("first");
        expect(get.mock.calls[0]).toEqual([
            "/briefing/today/",
            expect.objectContaining({ params: { team_id: "t", suggested: "later" } }),
        ]);
    });

    it("is never written to the device", async () => {
        await visit("a secret title");
        for (const store of [window.localStorage, window.sessionStorage]) {
            for (let i = 0; i < store.length; i++) {
                expect(store.getItem(store.key(i)!)).not.toContain("a secret title");
            }
        }
    });

    it.each([
        ["another person", "v", "t"],
        ["another team", "u", "t2"],
    ])("is not shown to %s", async (_who, user, team) => {
        await visit("mine");
        server();
        const view = open(user, team);
        expect(view.result.current.status).toBe("loading");
        expect(view.result.current.data).toBeNull();
    });

    it("is not shown after a team switch while the view stays open", async () => {
        server(gives("team one"));
        const view = renderHook(({ team }) => useBriefingToday("tok", team, "u"), {
            initialProps: { team: "t" },
        });
        await waitFor(() => expect(view.result.current.status).toBe("ready"));
        server();
        view.rerender({ team: "t2" });
        expect(view.result.current.data).toBeNull();
        expect(view.result.current.status).toBe("loading");
    });

    it("is forgotten at sign-out", async () => {
        await visit("mine");
        forgetPersonsRows();
        server();
        expect(open().result.current.data).toBeNull();
    });

    it("is forgotten at a team change, also on the way back", async () => {
        await visit("mine");
        await switchTeam({
            accessToken: "tok",
            myself: { userId: "u" } as never,
            setMyself: vi.fn(),
            teamId: "t2",
            teamName: "Two",
        });
        server();
        expect(open().result.current.data).toBeNull();
    });

    it("does not keep an answer asked for before a sign-out", async () => {
        let arrive: (v: unknown) => void = () => {};
        server(() => new Promise((resolve) => (arrive = resolve)));
        const view = open();
        forgetToday();
        await act(async () => arrive({ data: answer("late") }));
        view.unmount();
        server();
        expect(open().result.current.data).toBeNull();
    });

    it("is not shown on another day", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(2026, 10, 22, 23, 50));
        window.sessionStorage.setItem("genos.today.since.u.t", new Date().toISOString());
        await visit("yesterday");
        vi.setSystemTime(new Date(2026, 10, 23, 0, 10));
        server();
        expect(open().result.current.data).toBeNull();
    });

    it("stays, and says it is out of date, when the new one cannot be had", async () => {
        await visit("first");
        server(fails(500), gives("second"));
        const view = open();
        await waitFor(() => expect(view.result.current.status).toBe("error"));
        expect(titleOf(view.result.current)).toBe("first");
        expect(view.result.current.loadedAt).toEqual(expect.any(Number));
        act(() => view.result.current.refresh());
        await waitFor(() => expect(titleOf(view.result.current)).toBe("second"));
        expect(view.result.current.status).toBe("ready");
    });

    it("goes when the server says it is not this person's to read", async () => {
        await visit("first");
        server(fails(404));
        const view = open();
        await waitFor(() => expect(view.result.current.status).toBe("unavailable"));
        expect(view.result.current.data).toBeNull();
        view.unmount();
        server();
        expect(open().result.current.data).toBeNull();
    });

    it("keeps the agents card's numbers too, so it does not push the page down", async () => {
        const sessions = { data: { sessions: { items: [{ agent: "claude", changed: 2 }] } } };
        server(() => Promise.resolve(sessions));
        const first = renderHook(() => useAgentsToday("tok", "t", "u"));
        await waitFor(() => expect(first.result.current).not.toBeNull());
        first.unmount();
        server();
        expect(renderHook(() => useAgentsToday("tok", "t", "u")).result.current?.sessions).toBe(1);
        expect(renderHook(() => useAgentsToday("tok", "t2", "u")).result.current).toBeNull();
    });
});

describe("the page while it updates", () => {
    const page = (over: Partial<Parameters<typeof TodayBriefing>[0]["view"]>) => {
        const refresh = vi.fn();
        render(
            <CssVarsProvider>
                <TodayBriefing
                    view={{
                        status: "ready",
                        data: answer("Fix login"),
                        since: null,
                        refresh,
                        ...over,
                    }}
                />
            </CssVarsProvider>
        );
        return refresh;
    };

    it("says so on the refresh button, which spins and waits", () => {
        page({ updating: true });
        expect(screen.getByRole("progressbar")).toBeInTheDocument();
        expect(screen.getByTestId("today-updating-words")).toHaveTextContent("Updating");
        expect(screen.getByRole("button", { name: "Refresh" })).toBeDisabled();
        expect(screen.getByText("Fix login")).toBeInTheDocument();
    });

    it("says nothing when it is up to date", () => {
        page({ updating: false });
        expect(screen.queryByRole("progressbar")).toBeNull();
        expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
        expect(screen.getByTestId("today-updating-words")).toBeEmptyDOMElement();
    });

    it("keeps the rows after a failed update, with a retry", () => {
        const refresh = page({ status: "error", loadedAt: Date.parse("2026-11-22T09:00:00Z") });
        expect(screen.getByText("Fix login")).toBeInTheDocument();
        expect(screen.getByRole("alert")).toHaveTextContent("Could not update.");
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(refresh).toHaveBeenCalled();
    });
});
