import { afterEach, expect, it, vi } from "vitest";

import { closeLocalCache, reopenLocalCache } from "../../db/localCacheGate";
import { WorkerChannel } from "../../db/workers/pool";

type Load = { load: { req: object; res: number } };

const fakeWorker = () => ({ postMessage: vi.fn(), terminate: vi.fn() }) as unknown as Worker;

afterEach(reopenLocalCache);

it("a sign-out ends the workers and what they were loading; the next sign-in has new ones", async () => {
    const workers: Worker[] = [];
    const channel = new WorkerChannel<Load>("tasks", () => {
        workers.push(fakeWorker());
        return workers[workers.length - 1];
    });
    const loading = channel.request("load", {});

    closeLocalCache();
    await expect(loading).rejects.toThrow("terminated");
    expect(workers[0].terminate).toHaveBeenCalledTimes(1);
    await expect(channel.request("load", {})).rejects.toThrow("Signed out");
    expect(workers).toHaveLength(1);

    reopenLocalCache();
    void channel.request("load", {});
    expect(workers).toHaveLength(2);
    expect(workers[1].postMessage).toHaveBeenCalledTimes(1);
});
