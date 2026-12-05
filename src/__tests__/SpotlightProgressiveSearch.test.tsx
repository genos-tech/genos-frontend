// Progressive Spotlight search: a settled query fires TWO passes —
// an instant keyword-only pass (use_vector: false, no query embedding
// server-side) that paints first, and the authoritative hybrid pass
// that replaces it. These tests pin the ordering contract:
//   1. keyword results render before hybrid lands;
//   2. hybrid results replace keyword results;
//   3. a keyword response arriving AFTER hybrid is ignored;
//   4. hybrid failure keeps keyword results (no error banner) but
//      surfaces the error when nothing rendered at all.

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSpotlight } from "../features/spotlight/useSpotlight";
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

const result = (id: string) => ({ entity_id: id }) as never;

type Deferred = {
    resolve: (results: unknown[]) => void;
    reject: (err: unknown) => void;
};

// Route the two passes to separate deferreds so each test controls
// exactly when the keyword and hybrid responses land.
const armSearchMock = () => {
    const lanes: { keyword: Deferred; hybrid: Deferred } = {
        keyword: undefined as never,
        hybrid: undefined as never,
    };
    mockSearch.mockImplementation(
        ({ use_vector, query }) =>
            new Promise((resolve, reject) => {
                lanes[use_vector ? "hybrid" : "keyword"] = {
                    resolve: (results) => resolve({ query, results } as never),
                    reject,
                };
            })
    );
    return lanes;
};

const openAndType = async (query: string) => {
    const hook = renderHook(() => useSpotlight({ accessToken: "token", teamId: "team-1" }));
    act(() => {
        hook.result.current.open();
        hook.result.current.setQuery(query);
    });
    // Past both pauses (DEBOUNCE_MS and HYBRID_DEBOUNCE_MS in
    // useSpotlight), so both passes are issued.
    await act(async () => {
        await vi.advanceTimersByTimeAsync(700);
    });
    return hook;
};

type Hook = ReturnType<typeof useSpotlight>;

const sent = () =>
    mockSearch.mock.calls.map(([a]) => `${a.query}:${a.use_vector ? "hybrid" : "keyword"}`);

const pauseShort = async (query: string) => {
    const hook = renderHook(() => useSpotlight({ accessToken: "token", teamId: "team-1" }));
    act(() => {
        hook.result.current.open();
        hook.result.current.setQuery(query);
    });
    await act(async () => {
        await vi.advanceTimersByTimeAsync(450);
    });
    return hook;
};

describe("Spotlight progressive search", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("paints keyword results first, then replaces them with hybrid results", async () => {
        const lanes = armSearchMock();
        const hook = await openAndType("roadmap");
        expect(mockSearch).toHaveBeenCalledTimes(2);

        await act(async () => {
            lanes.keyword.resolve([result("kw-1")]);
        });
        expect(hook.result.current.results).toEqual([result("kw-1")]);
        expect(hook.result.current.isLoading).toBe(false);

        await act(async () => {
            lanes.hybrid.resolve([result("hy-1"), result("hy-2")]);
        });
        expect(hook.result.current.results).toEqual([result("hy-1"), result("hy-2")]);
    });

    it("ignores a keyword response that arrives after hybrid already landed", async () => {
        const lanes = armSearchMock();
        const hook = await openAndType("roadmap");

        await act(async () => {
            lanes.hybrid.resolve([result("hy-1")]);
        });
        await act(async () => {
            lanes.keyword.resolve([result("kw-late")]);
        });
        expect(hook.result.current.results).toEqual([result("hy-1")]);
    });

    it("keeps keyword results without an error banner when the hybrid pass fails", async () => {
        const lanes = armSearchMock();
        const hook = await openAndType("roadmap");

        await act(async () => {
            lanes.keyword.resolve([result("kw-1")]);
        });
        await act(async () => {
            lanes.hybrid.reject(new Error("opensearch down"));
        });
        expect(hook.result.current.results).toEqual([result("kw-1")]);
        expect(hook.result.current.error).toBeNull();
    });

    it("surfaces the error when both passes produce nothing to show", async () => {
        const lanes = armSearchMock();
        const hook = await openAndType("roadmap");

        await act(async () => {
            lanes.keyword.reject(new Error("bm25 down"));
        });
        await act(async () => {
            lanes.hybrid.reject(new Error("opensearch down"));
        });
        expect(hook.result.current.error).not.toBeNull();
        expect(hook.result.current.results).toEqual([]);
    });

    it("sends the keyword pass on a short pause and the hybrid pass on a longer one", async () => {
        armSearchMock();
        const hook = renderHook(() => useSpotlight({ accessToken: "token", teamId: "team-1" }));
        act(() => hook.result.current.open());
        const type = async (query: string, pause: number) => {
            act(() => hook.result.current.setQuery(query));
            await act(async () => {
                await vi.advanceTimersByTimeAsync(pause);
            });
        };

        await type("road", 450);
        await type("roadm", 450);
        expect(sent()).toEqual(["road:keyword", "roadm:keyword"]);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000);
        });
        // A trailing space is the same search.
        await type("roadm ", 2000);
        expect(sent()).toEqual(["road:keyword", "roadm:keyword", "roadm:hybrid"]);
    });

    it("searchNow sends the waiting hybrid pass at once, and only once", async () => {
        armSearchMock();
        const hook = await pauseShort("roadmap");
        expect(sent()).toEqual(["roadmap:keyword"]);

        await act(async () => {
            hook.result.current.searchNow("roadmap");
            hook.result.current.searchNow("roadmap");
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000);
        });
        expect(sent()).toEqual(["roadmap:keyword", "roadmap:hybrid"]);
    });

    it("searchNow sends both passes at once for text the search has not seen", async () => {
        armSearchMock();
        const hook = await pauseShort("road");

        await act(async () => {
            hook.result.current.searchNow("roadmap");
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });
        expect(sent()).toEqual(["road:keyword", "roadmap:keyword", "roadmap:hybrid"]);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(2000);
        });
        expect(sent()).toHaveLength(3);
    });

    it.each([
        ["the query is cleared", (h: Hook) => h.setQuery("")],
        ["the overlay closes", (h: Hook) => h.close()],
    ])("drops the waiting hybrid pass when %s", async (_name, leave) => {
        armSearchMock();
        const hook = await pauseShort("roadmap");

        act(() => leave(hook.result.current));
        await act(async () => {
            hook.result.current.searchNow("");
            await vi.advanceTimersByTimeAsync(2000);
        });
        expect(sent()).toEqual(["roadmap:keyword"]);
    });

    it("keeps loading, not 'no matches', while an empty keyword answer waits for hybrid", async () => {
        const lanes = armSearchMock();
        const hook = await pauseShort("roadmap");

        await act(async () => {
            lanes.keyword.resolve([]);
        });
        expect(hook.result.current.isLoading).toBe(true);
    });
});
