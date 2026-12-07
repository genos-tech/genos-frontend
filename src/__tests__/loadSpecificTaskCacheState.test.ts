import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import { taskCacheStateOf } from "../features/tasks/services/servedFromCache";
import { UserProps } from "../types/admin";

const getCachedFullTask = vi.fn();
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: (...args: unknown[]) => getCachedFullTask(...args),
    cacheFullTask: vi.fn(async () => {}),
}));
vi.mock("../services/api", () => ({
    authApi: () => ({
        get: async () => ({ data: [{ id: 7, updatedAt: "2026-12-02 10:00:00" }] }),
    }),
}));

const me = { userId: "u1", teamId: "t1" } as UserProps;
const copy = { id: 7, updatedAt: "2026-12-01 10:00:00" };

beforeEach(() => {
    vi.clearAllMocks();
});

describe("what the local copy did for a load (MIP-3000)", () => {
    it("hit: the copy was good enough to draw", async () => {
        getCachedFullTask.mockResolvedValue(copy);
        expect(taskCacheStateOf(await loadSpecificTask(me, 1, 7, "tok"))).toBe("hit");
    });

    it("partial: there was a copy, older than the table row", async () => {
        getCachedFullTask.mockResolvedValue(copy);
        const answer = await loadSpecificTask(me, 1, 7, "tok", {
            expectedMinUpdatedAt: "2026-12-02 10:00:00",
        });
        expect(taskCacheStateOf(answer)).toBe("partial");
    });

    it("miss: there was no copy", async () => {
        getCachedFullTask.mockResolvedValue(null);
        expect(taskCacheStateOf(await loadSpecificTask(me, 1, 7, "tok"))).toBe("miss");
    });
});
