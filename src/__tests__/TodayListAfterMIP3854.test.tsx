/**
 * MIP-3854: "Look at these first" is asked for after the rest of Today, so the page does not wait
 * for it. Until it comes its card holds the place, or keeps the rows it already had. Layout is not
 * testable in jsdom; it is checked in a real browser (see the PR).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BriefingToday, normaliseBriefing } from "../features/today/briefingToday";
import { TodayBriefing } from "../features/today/TodayBriefing";
import { forgetToday } from "../features/today/todayMemory";
import { useBriefingToday } from "../features/today/useBriefingToday";
import {
    __resetQuickActions,
    useQuickActionView,
    useTodayQuickActions,
} from "../features/today/useTodayQuickActions";
import { __resetUndoables, flushUndoables } from "../hooks/common/useUndoableAction";
import { authApi } from "../services/api";

vi.mock("../services/api", () => ({ authApi: vi.fn(), forgetApiWaiting: vi.fn() }));
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("../features/tasks/services/deleteTaskCommit", () => ({ afterTaskDeleted: vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/tasks/components/TaskMentionHoverCard", () => ({
    TaskMentionHoverCard: () => null,
}));

const row = (taskId: number, title: string) => ({
    taskId,
    projectId: 3,
    displayId: `WEB-${taskId}`,
    title,
    status: "Open",
    daysUntilDue: -2,
});

const WINDOW = {
    since: "2026-11-22T00:00:00Z",
    until: "2026-11-22T09:00:00Z",
    timeZone: "UTC",
    localDate: "2026-11-22",
};

/** The first answer of a new API: the rest of the page, the list to come. */
const rest = (title = "Fix login", later: boolean | null = true) => ({
    window: { ...WINDOW },
    overdue: [row(11, title)],
    overdueCount: 1,
    suggestedNext: [],
    ...(later === null ? {} : { suggestedNextLater: later }),
});
const nextOf = (...titles: [number, string][]) => ({
    suggestedNext: titles.map(([id, title]) => row(id, title)),
});

type Pending = { path: string; give: (data: unknown) => void; fail: (status: number) => void };
let asked: Pending[] = [];
const paths = () => asked.map((a) => a.path);
const give = (at: number, data: unknown) => act(async () => asked[at].give(data));
const fail = (at: number, status: number) => act(async () => asked[at].fail(status));

beforeEach(() => {
    asked = [];
    vi.mocked(authApi).mockReturnValue({
        get: vi.fn(
            (path: string) =>
                new Promise((resolve, reject) =>
                    asked.push({
                        path,
                        give: (data) => resolve({ data }),
                        fail: (status) =>
                            reject(
                                Object.assign(new Error("no"), {
                                    isAxiosError: true,
                                    response: { status },
                                })
                            ),
                    })
                )
        ),
    } as never);
    forgetToday();
    __resetQuickActions();
    __resetUndoables();
    window.localStorage.clear();
    window.sessionStorage.clear();
});

const open = () => renderHook(() => useBriefingToday("tok", "t", "u"));
const listOf = (data: BriefingToday | null) => data?.suggestedNext.map((t) => t.title);

/** Load Today whole and leave, as a visit to the dashboard does. */
const visit = async () => {
    const view = open();
    await give(0, rest());
    await give(1, nextOf([21, "Old pick"]));
    view.unmount();
    asked = [];
};

describe("the two reads of Today", () => {
    it("shows the rest at once and asks for the list only then", async () => {
        const view = open();
        expect(paths()).toEqual(["/briefing/today/"]);

        await give(0, rest());

        expect(view.result.current.status).toBe("ready");
        expect(view.result.current.data?.overdue).toHaveLength(1);
        expect(view.result.current.data?.suggestedNextLater).toBe(true);
        expect(view.result.current.updating).toBe(false);
        expect(paths()).toEqual(["/briefing/today/", "/briefing/today/next/"]);

        await give(1, nextOf([21, "Pick"]));

        expect(listOf(view.result.current.data)).toEqual(["Pick"]);
        expect(view.result.current.data?.suggestedNextLater).toBeUndefined();
        expect(view.result.current.data?.overdue).toHaveLength(1);
    });

    it.each([
        ["an older API, which sends the whole answer", null],
        ["a person with nothing open", false],
    ])("asks once with %s", async (_what, later) => {
        const view = open();
        await give(0, { ...rest("Fix login", later), ...nextOf([21, "Pick"]) });
        expect(listOf(view.result.current.data)).toEqual(["Pick"]);
        expect(paths()).toEqual(["/briefing/today/"]);
    });

    it("keeps the rows it had in their place until the new list comes", async () => {
        await visit();
        const view = open();
        expect(listOf(view.result.current.data)).toEqual(["Old pick"]);

        await give(0, rest("Newer"));

        expect(view.result.current.data?.overdue[0].title).toBe("Newer");
        expect(listOf(view.result.current.data)).toEqual(["Old pick"]);
        expect(view.result.current.updating).toBe(true);
        // What was saved against the answer they are from stays applied to the kept rows.
        expect(view.result.current.data?.suggestedSource).not.toBe(
            view.result.current.data?.window
        );
        expect(view.result.current.data?.suggestedSource).toBeDefined();

        await give(1, nextOf([22, "New pick"]));
        expect(view.result.current.data?.suggestedSource).toBeUndefined();

        expect(listOf(view.result.current.data)).toEqual(["New pick"]);
        expect(view.result.current.updating).toBe(false);
    });

    it("asks for the list again on coming back before it ever came", async () => {
        const first = open();
        await give(0, rest());
        first.unmount();
        asked = [];

        const view = open();

        expect(view.result.current.data?.suggestedNextLater).toBe(true);
        await give(0, rest());
        await give(1, nextOf([21, "Pick"]));
        expect(listOf(view.result.current.data)).toEqual(["Pick"]);
    });

    it("says when only the list failed, and asks again on retry", async () => {
        const view = open();
        await give(0, rest());
        await fail(1, 500);

        expect(view.result.current.status).toBe("ready");
        expect(view.result.current.suggestedFailed).toBe(true);
        expect(view.result.current.data?.overdue).toHaveLength(1);

        act(() => view.result.current.refresh());
        expect(view.result.current.suggestedFailed).toBeFalsy();
        await give(2, rest());
        await give(3, nextOf([21, "Pick"]));
        expect(listOf(view.result.current.data)).toEqual(["Pick"]);
    });

    it("keeps no list and no memory when the server refuses the list, and says so", async () => {
        await visit();
        const view = open();
        await give(0, rest());
        await fail(1, 404);

        expect(listOf(view.result.current.data)).toEqual([]);
        expect(view.result.current.data?.suggestedNextLater).toBeUndefined();
        expect(view.result.current.suggestedFailed).toBe(true);
        view.unmount();
        expect(open().result.current.data).toBeNull();
    });

    it("drops a list asked for one team when the team has changed", async () => {
        const view = renderHook(({ team }) => useBriefingToday("tok", team, "u"), {
            initialProps: { team: "t" },
        });
        await give(0, rest());
        view.rerender({ team: "t2" });
        await give(1, nextOf([21, "Team one's pick"]));
        expect(view.result.current.data).toBeNull();
    });
});

describe("a task closed on the page while the list is on its way", () => {
    const useTM = {
        allTasks: [],
        setAllTasks: vi.fn(),
        currentPreviewTask: undefined,
        setCurrentPreviewTask: vi.fn(),
    } as never;
    const page = () =>
        renderHook(() => {
            const view = useBriefingToday("tok", "t", "u");
            const run = useTodayQuickActions({
                useTM,
                localDate: view.data?.window.localDate,
                data: view.data,
            });
            return { run, view, shown: useQuickActionView(view).view };
        });

    it("stays gone when the list, read before the write, arrives after it", async () => {
        const { result } = page();
        await give(0, rest());
        act(() => result.current.run(row(11, "Fix login"), "done"));
        await act(async () => flushUndoables());

        await give(1, nextOf([11, "Fix login"], [21, "Pick"]));

        expect(listOf(result.current.shown.data)).toEqual(["Pick"]);
        expect(result.current.shown.data?.overdue).toEqual([]);
    });

    it("does not come back with the list kept from the answer before", async () => {
        const { result } = page();
        await give(0, rest());
        await give(1, nextOf([11, "Fix login"], [21, "Pick"]));
        act(() => result.current.run(row(11, "Fix login"), "done"));
        await act(async () => flushUndoables());
        act(() => result.current.view.refresh());

        await give(2, { ...rest(), overdue: [], overdueCount: 0 });

        expect(listOf(result.current.shown.data)).toEqual(["Pick"]);
    });

    it("stays gone when the new list cannot be had and the old one is left", async () => {
        const { result } = page();
        await give(0, rest());
        await give(1, nextOf([11, "Fix login"], [21, "Pick"]));
        act(() => result.current.run(row(11, "Fix login"), "done"));
        await act(async () => flushUndoables());
        act(() => result.current.view.refresh());

        await give(2, { ...rest(), overdue: [], overdueCount: 0 });
        await fail(3, 500);

        expect(listOf(result.current.shown.data)).toEqual(["Pick"]);
    });
});

describe("the card of the list", () => {
    const draw = (over: Partial<Parameters<typeof TodayBriefing>[0]["view"]>) => {
        const refresh = vi.fn();
        render(
            <CssVarsProvider>
                <TodayBriefing
                    view={{
                        status: "ready",
                        data: normaliseBriefing(rest()),
                        since: null,
                        refresh,
                        ...over,
                    }}
                />
            </CssVarsProvider>
        );
        return refresh;
    };
    const card = () => screen.queryByRole("region", { name: "Look at these first" });

    it("waits in its place, without a count", () => {
        draw({});
        expect(card()?.querySelector("[data-skeleton]")).toBeInTheDocument();
        expect(card()?.querySelector("h3")).toHaveTextContent(/^Look at these first$/);
        // After what is due, where the list will be.
        expect(screen.getAllByRole("region").map((s) => s.getAttribute("aria-label"))).toEqual([
            "Due and overdue",
            "Look at these first",
        ]);
    });

    it("shows the rows and the count once they are there", () => {
        draw({
            data: normaliseBriefing({
                ...rest(),
                ...nextOf([21, "Pick"]),
                suggestedNextLater: false,
            }),
        });
        expect(card()).toHaveTextContent("Pick");
        expect(card()?.querySelector("[data-skeleton]")).toBeNull();
    });

    it("is not there with nothing to show", () => {
        draw({ data: normaliseBriefing(rest("Fix login", false)) });
        expect(card()).toBeNull();
    });

    it("says it could not load the list, with a retry", () => {
        const refresh = draw({ suggestedFailed: true });
        expect(screen.getByRole("alert")).toHaveTextContent("Could not load the latest list.");
        expect(card()?.querySelector("[data-skeleton]")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(refresh).toHaveBeenCalled();
    });

    it("stops waiting when the whole page failed to update", () => {
        draw({ status: "error", loadedAt: Date.parse("2026-11-22T09:00:00Z") });
        expect(card()).toBeNull();
    });
});
