/** Views showing the same cached task check it against the server once. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import { revalidateCachedTask } from "../features/tasks/services/revalidateCachedTask";
import { servedFromCache } from "../features/tasks/services/servedFromCache";
import { forgetInFlightTask } from "../features/tasks/services/taskLoadInFlight";

vi.mock("../features/tasks/services/loadSpecificTask", () => ({ loadSpecificTask: vi.fn() }));

const load = vi.mocked(loadSpecificTask);
const ME = { userId: "u1", teamId: "t1" } as never;

const cached = (id: number) => {
    const loaded = [{ id, updatedAt: "a", attachments: [] }] as never[];
    servedFromCache.add(loaded);
    return loaded;
};
const check = (id: number) => revalidateCachedTask(ME, 1, cached(id), "token");

beforeEach(() => {
    load.mockReset();
    load.mockImplementation(async () => [{ id: 5, updatedAt: "b", attachments: [] }] as never);
});

describe("revalidateCachedTask", () => {
    it("shares one request between checks that run together", async () => {
        const [a, b] = await Promise.all([check(5), check(5)]);
        expect(load).toHaveBeenCalledTimes(1);
        expect(a?.updatedAt).toBe("b");
        expect(b?.updatedAt).toBe("b");
    });

    it("asks again once the first check is over, or after a write to the task", async () => {
        await check(5);
        await check(5);
        expect(load).toHaveBeenCalledTimes(2);
        const before = check(5);
        forgetInFlightTask(5);
        await Promise.all([before, check(5)]);
        expect(load).toHaveBeenCalledTimes(4);
    });
});
