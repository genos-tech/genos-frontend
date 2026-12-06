// A busy search (503 `search_busy`) is asked once more before it counts as a
// failed one (MIP-2905).

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSpotlight } from "../features/spotlight/useSpotlight";
import { getMessages } from "../i18n";
import { searchSpotlight } from "../services/searchApi";

vi.mock("../services/agentApi", () => ({
    askAgentStream: vi.fn(),
    decideAgent: vi.fn(),
    fetchAgentSessionDetail: vi.fn(async () => null),
    fetchAgentSessions: vi.fn(async () => []),
    submitAgentFeedback: vi.fn(async () => true),
}));

vi.mock("../services/searchApi", () => ({
    searchSpotlight: vi.fn(),
}));

vi.mock("../hooks/common/spotlightPreferencesState", () => ({
    useSpotlightPreferences: () => ({ aiAnswers: true, webSearch: true }),
}));

const mockSearch = vi.mocked(searchSpotlight);

const row = (id: string) => ({ entity_id: id }) as never;

const refusal = (error: string, headers: Record<string, string> = {}) => ({
    isAxiosError: true,
    response: { status: 503, data: { error }, headers },
});
const busy = () => refusal("search_busy");

// The keyword pass never answers unless a test says so, so what these tests
// see is the hybrid pass alone. Each hybrid call takes the next outcome.
const arm = (hybrid: Array<unknown[] | { isAxiosError: boolean }>, keyword?: unknown[]) => {
    mockSearch.mockImplementation(({ use_vector, query }) => {
        if (!use_vector) {
            return keyword
                ? Promise.resolve({ query, results: keyword } as never)
                : new Promise<never>(() => {});
        }
        const next = hybrid.shift();
        return Array.isArray(next)
            ? Promise.resolve({ query, results: next } as never)
            : Promise.reject(next);
    });
};

const hybridCalls = () =>
    mockSearch.mock.calls.filter(([a]) => a.use_vector).map(([a]) => a.query);

const advance = (ms: number) =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });

// 700 ms is past both typing pauses, so both passes have gone out.
const search = async (query: string) => {
    const hook = renderHook(() => useSpotlight({ accessToken: "token", teamId: "team-1" }));
    act(() => {
        hook.result.current.open();
        hook.result.current.setQuery(query);
    });
    await advance(700);
    return hook;
};

const failed = () => getMessages().spotlight.errors.searchFailed;

describe("Spotlight busy search", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        vi.useFakeTimers();
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("shows the results of the retry and no error", async () => {
        arm([busy(), [row("hy-1")]]);
        const hook = await search("roadmap");
        expect(hook.result.current.error).toBeNull();
        expect(hook.result.current.isLoading).toBe(true);

        await advance(1000);
        expect(hybridCalls()).toEqual(["roadmap", "roadmap"]);
        expect(hook.result.current.results).toEqual([row("hy-1")]);
        expect(hook.result.current.error).toBeNull();
        expect(hook.result.current.isLoading).toBe(false);
    });

    it("shows today's error when the retry is busy too, and asks no third time", async () => {
        arm([busy(), busy()]);
        const hook = await search("roadmap");
        await advance(10_000);
        expect(hybridCalls()).toHaveLength(2);
        expect(hook.result.current.error).toBe(failed());
        expect(hook.result.current.isLoading).toBe(false);
    });

    it("keeps keyword results on screen while it retries and after it fails", async () => {
        arm([busy(), busy()], [row("kw-1")]);
        const hook = await search("roadmap");
        expect(hook.result.current.results).toEqual([row("kw-1")]);
        await advance(1000);
        expect(hook.result.current.results).toEqual([row("kw-1")]);
        expect(hook.result.current.error).toBeNull();
    });

    it("drops the retry when a newer query starts", async () => {
        arm([busy(), [row("new")]]);
        const hook = await search("roadmap");
        act(() => hook.result.current.setQuery("budget"));
        await advance(5000);
        expect(hybridCalls()).toEqual(["roadmap", "budget"]);
        expect(hook.result.current.results).toEqual([row("new")]);
        expect(hook.result.current.error).toBeNull();
    });

    it("waits as long as Retry-After says when the header can be read", async () => {
        arm([refusal("search_busy", { "retry-after": "3" }), [row("hy-1")]]);
        await search("roadmap");
        await advance(2000);
        expect(hybridCalls()).toHaveLength(1);
        await advance(1000);
        expect(hybridCalls()).toHaveLength(2);
    });

    it("does not retry another kind of failure", async () => {
        arm([refusal("search_unavailable")]);
        const hook = await search("roadmap");
        await advance(10_000);
        expect(hybridCalls()).toHaveLength(1);
        expect(hook.result.current.error).toBe(failed());
    });
});
