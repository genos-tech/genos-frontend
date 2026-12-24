/**
 * MIP-3665: a failed background sync is re-run by itself, so the "couldn't sync" banner goes
 * away once the API answers again, with no click and no reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { syncStatus, tasksScope } from "../services/syncStatus";

let apiUp = false;
/** What `App` registers: a run that reports what each load got. */
const retry = vi.fn(async () => {
    syncStatus.begin();
    await Promise.resolve();
    for (const scope of syncStatus.getSnapshot().failed) syncStatus.report(scope, apiUp);
    syncStatus.end();
});

const after = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

beforeEach(() => {
    vi.useFakeTimers();
    syncStatus.__reset();
    apiUp = false;
    retry.mockClear();
    syncStatus.setRetry(retry);
});
afterEach(() => {
    syncStatus.__reset();
    vi.useRealTimers();
});

describe("a failed sync runs again by itself (MIP-3665)", () => {
    it("clears the failure once the API answers, and then stops", async () => {
        syncStatus.report("inbox", false);
        apiUp = true;

        await after(5);

        expect(retry).toHaveBeenCalledTimes(1);
        expect(syncStatus.getSnapshot().failed).toEqual([]);
        await after(600);
        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("waits twice as long after each failed run, up to a minute", async () => {
        syncStatus.report("channels", false);

        for (const [wait, runs] of [
            [5, 1],
            [10, 2],
            [20, 3],
            [40, 4],
            [60, 5],
            [60, 6],
        ]) {
            await after(wait - 1);
            expect(retry).toHaveBeenCalledTimes(runs - 1);
            await after(1);
            expect(retry).toHaveBeenCalledTimes(runs);
        }
    });

    it("is the same outage from run to run, so a closed banner stays closed", async () => {
        syncStatus.report("channels", false);
        const { episode } = syncStatus.getSnapshot();

        await after(5 + 10 + 20);

        expect(retry).toHaveBeenCalledTimes(3);
        expect(syncStatus.getSnapshot().episode).toBe(episode);
    });

    it("starts the wait over for the next outage", async () => {
        syncStatus.report("members", false);
        await after(5 + 10 + 20);
        syncStatus.report("members", true);
        retry.mockClear();

        syncStatus.report(tasksScope(5), false);
        await after(5);

        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("a failure that another load clears is not run again", async () => {
        syncStatus.report("projects", false);
        syncStatus.report("projects", true);

        await after(600);

        expect(retry).not.toHaveBeenCalled();
    });

    it("the reads that show their own error are left to their own Retry", async () => {
        syncStatus.report("flags", false);
        syncStatus.report("notes:recents", false);

        await after(600);

        expect(retry).not.toHaveBeenCalled();
    });

    it("does not start a second run beside one that is going", async () => {
        syncStatus.report("activity", false);
        syncStatus.begin();

        await after(600);
        expect(retry).not.toHaveBeenCalled();

        syncStatus.end();
        await after(60);
        expect(retry).toHaveBeenCalled();
    });

    it("a failure reported before the retry is registered is run once it is", async () => {
        syncStatus.setRetry(null);
        syncStatus.report("inbox", false);
        await after(600);

        syncStatus.setRetry(retry);
        await after(5);

        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("stops with the team it was about", async () => {
        syncStatus.report("inbox", false);
        syncStatus.reset();

        await after(600);

        expect(retry).not.toHaveBeenCalled();
    });
});
