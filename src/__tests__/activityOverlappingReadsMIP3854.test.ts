/**
 * Calls for the activity feed that overlap share one read and one follow-up (MIP-3854).
 */
import "fake-indexeddb/auto";

import axios from "axios";
import { deleteDB } from "idb";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DB_NAME } from "../db/config";
import { ActivityService } from "../db/services";
import { activityHandlers } from "../db/workers/handlers/activity.handlers";
import type { UserProps } from "../types/admin";

vi.mock("axios", () => ({ default: { get: vi.fn(), isAxiosError: () => false } }));

const TEAM = "11111111-1111-1111-1111-111111111111";
const myself = { userId: "u-me", userName: "Me", teamId: TEAM, teamName: "A" } as UserProps;

const wire = (id: string) => ({
    id,
    activityType: 5,
    recipientUserId: "u-me",
    teamId: TEAM,
    channelId: "c-1",
    channelKind: 2,
    messageId: `m-${id}`,
    actor: null,
    message: { id: `m-${id}`, channelId: "c-1", channelKind: 2, sender: null, bodyText: id },
    meta: {},
    isRead: false,
    tsCreated: new Date(Date.now() - 60_000).toISOString(),
});

/** Every request waits until the test answers it. */
let waiting: Array<{ url: string; answer: (data: unknown) => void; fail: () => void }> = [];
let asked: string[] = [];

const load = async (accessToken = "tok") =>
    activityHandlers.loadActivityHistory({ myself, accessToken });
const nextRequest = () =>
    vi.waitFor(() => {
        expect(waiting.length).toBeGreaterThan(0);
        return waiting.shift()!;
    });
const page = (ids: string[], extra: Record<string, unknown> = {}) => ({
    activities: ids.map(wire),
    server_time: new Date().toISOString(),
    ...extra,
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const stored = async () =>
    (await new ActivityService().getAllActivityMessages()).map((a) => a.activityId).sort();

describe("overlapping reads of the activity feed", () => {
    beforeEach(async () => {
        waiting = [];
        asked = [];
        vi.mocked(axios.get)
            .mockReset()
            .mockImplementation(
                ((url: string) =>
                    new Promise((resolve, reject) => {
                        asked.push(url);
                        waiting.push({
                            url,
                            answer: (data) => resolve({ data }),
                            fail: () => reject(new Error("offline")),
                        });
                    })) as never
            );
        await deleteDB(DB_NAME);
    });

    it("walks the pages once for calls made together, then asks once for what is new", async () => {
        const calls = [load(), load(), load(), load()];

        (await nextRequest()).answer(page(["a"], { has_more: true, next_cursor: "c1" }));
        await settle();
        expect(asked).toHaveLength(2);
        (await nextRequest()).answer(page(["b"]));

        const followUp = await nextRequest();
        expect(followUp.url).toContain("read_state=1");
        followUp.answer(page(["c"], { ids: ["a", "b", "c"], unread_ids: ["a", "b", "c"] }));
        await Promise.all(calls);

        expect(asked).toHaveLength(3);
        expect(await stored()).toEqual(["a", "b", "c"]);
    });

    it("resolves a call only after a read that began after it", async () => {
        const first = load();
        const request = await nextRequest();
        let secondDone = false;
        const second = load().then(() => {
            secondDone = true;
        });

        request.answer(page(["a"]));
        await first;
        const followUp = await nextRequest();
        expect(secondDone).toBe(false);
        followUp.answer(page([], { ids: ["a"], unread_ids: ["a"] }));
        await second;
    });

    it("still runs the follow-up when the read before it fails", async () => {
        const first = load("old");
        const request = await nextRequest();
        const second = load("new");

        request.fail();
        await expect(first).rejects.toThrow("Failed to load activity history");
        (await nextRequest()).answer(page(["a"]));
        await second;

        expect(await stored()).toEqual(["a"]);
        expect(vi.mocked(axios.get).mock.calls[1][1]?.headers).toEqual({
            Authorization: "Bearer new",
        });
    });

    it("reads again for a call made after the earlier ones finished", async () => {
        const first = load();
        (await nextRequest()).answer(page(["a"]));
        await first;

        const later = load();
        (await nextRequest()).answer(page([], { ids: ["a"], unread_ids: ["a"] }));
        await later;

        expect(asked).toHaveLength(2);
    });

    it("gives up on a request that never answers", async () => {
        const call = load();
        const request = await nextRequest();

        expect(vi.mocked(axios.get).mock.calls[0][1]?.timeout).toBe(30_000);
        request.answer(page([]));
        await call;
    });
});
