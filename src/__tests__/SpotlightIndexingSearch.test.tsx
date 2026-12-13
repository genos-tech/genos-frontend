// A fresh demo workspace's search index is built after its content (MIP-3244): while the api
// says so, an empty answer is asked again instead of standing as "no matches".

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

const advance = (ms: number) =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });

// The wait, then the re-run: React runs the new search effect when the first `act` ends, so
// its zero-delay send needs a second one.
const nextAsk = async () => {
    await advance(5100);
    await advance(10);
};

const openAndType = async (query: string) => {
    const hook = renderHook(() => useSpotlight({ accessToken: "token", teamId: "team-1" }));
    act(() => {
        hook.result.current.open();
        hook.result.current.setQuery(query);
    });
    await advance(700);
    return hook;
};

describe("Spotlight while the index is being built", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        mockSearch.mockReset();
    });

    it("asks the same words again until the index is ready", async () => {
        let ready = false;
        mockSearch.mockImplementation(async ({ query }) =>
            ready
                ? { query, results: [{ entity_id: "1" } as never] }
                : { query, results: [], indexing: true }
        );
        const hook = await openAndType("homepage");
        expect(hook.result.current.isIndexing).toBe(true);
        expect(mockSearch).toHaveBeenCalledTimes(2);

        await nextAsk();
        expect(mockSearch).toHaveBeenCalledTimes(4);
        expect(hook.result.current.isIndexing).toBe(true);

        ready = true;
        await nextAsk();
        expect(hook.result.current.results).toHaveLength(1);
        expect(hook.result.current.isIndexing).toBe(false);

        await advance(20000);
        expect(mockSearch).toHaveBeenCalledTimes(6);
    });

    it("does not ask again when the answer is final", async () => {
        mockSearch.mockImplementation(async ({ query }) => ({ query, results: [] }));
        const hook = await openAndType("nothing");
        await advance(20000);
        expect(hook.result.current.isIndexing).toBe(false);
        expect(mockSearch).toHaveBeenCalledTimes(2);
    });

    it("stops asking when the overlay closes", async () => {
        mockSearch.mockImplementation(async ({ query }) => ({
            query,
            results: [],
            indexing: true,
        }));
        const hook = await openAndType("homepage");
        act(() => {
            hook.result.current.close();
        });
        await advance(20000);
        expect(hook.result.current.isIndexing).toBe(false);
        expect(mockSearch).toHaveBeenCalledTimes(2);
    });
});
