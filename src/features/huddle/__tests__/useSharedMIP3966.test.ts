import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLiveHuddle } from "../liveHuddles";
import { fetchShared, putOnCall } from "../together/togetherApi";
import { useShared } from "../together/useShared";
import type { Call } from "../types";

vi.mock("../liveHuddles", () => ({ useLiveHuddle: vi.fn() }));
vi.mock("../together/togetherApi", () => ({
    fetchShared: vi.fn(),
    putOnCall: vi.fn(),
    takeOffCall: vi.fn(),
}));

const task = { kind: "task", id: 1, projectId: 1, sharedBy: "ann" } as const;
const call = { huddleId: "h1", channelId: "c1", phase: "connected" } as Call;
const settle = () => act(async () => {});

beforeEach(() => {
    vi.mocked(fetchShared).mockReset().mockResolvedValue([]);
    vi.mocked(useLiveHuddle).mockReturnValue(undefined);
});
afterEach(cleanup);

describe("the list of what is on the call", () => {
    it("is read on joining, and again when the server says the huddle changed", async () => {
        const { result, rerender } = renderHook(() => useShared(call));
        await settle();
        expect(result.current.items).toEqual([]);

        vi.mocked(fetchShared).mockResolvedValue([task]);
        vi.mocked(useLiveHuddle).mockReturnValue({ huddleId: "h1" } as never);
        rerender();
        await settle();
        expect(result.current.items).toEqual([task]);
    });

    it("is not undone by an older answer that comes late", async () => {
        let late: (items: never[]) => void = () => {};
        vi.mocked(fetchShared).mockReturnValue(new Promise((done) => (late = done)));
        vi.mocked(putOnCall).mockResolvedValue([task]);
        const { result } = renderHook(() => useShared(call));
        await act(async () => void (await result.current.put(task)));
        await act(async () => late([]));
        expect(result.current.items).toEqual([task]);
    });

    it("stays away from a server that has no list", async () => {
        vi.mocked(fetchShared).mockRejectedValue(new Error("404"));
        const { result } = renderHook(() => useShared(call));
        await settle();
        expect(result.current.items).toBeNull();
    });
});
