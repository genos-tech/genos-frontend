/**
 * Boot and wake keep the activity feed with a delta, not the whole window (MIP-2722): the server
 * lists the ids still unread, so a read on another device clears the badge here.
 */
import "fake-indexeddb/auto";

import axios from "axios";
import { deleteDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DB_NAME } from "../db/config";
import { CheckpointRepository } from "../db/repositories/checkpoints";
import { ActivityService } from "../db/services";
import {
    ACTIVITY_FULL_RELOAD_MS,
    activityHandlers,
} from "../db/workers/handlers/activity.handlers";
import type { UserProps } from "../types/admin";

vi.mock("axios", () => ({ default: { get: vi.fn(), isAxiosError: () => false } }));

const TEAM = "11111111-1111-1111-1111-111111111111";
const myself = { userId: "u-me", userName: "Me", teamId: TEAM, teamName: "A" } as UserProps;

const wire = (id: string, isRead = false) => ({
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
    isRead,
    tsCreated: new Date(Date.now() - 60_000).toISOString(),
});

const answer = (activities: unknown[], extra: Record<string, unknown> = {}) =>
    vi.mocked(axios.get).mockResolvedValueOnce({
        data: { activities, server_time: new Date().toISOString(), ...extra },
    } as never);

const urlOf = (call: number) => String(vi.mocked(axios.get).mock.calls[call][0]);
const load = () => activityHandlers.loadActivityHistory({ myself, accessToken: "tok" });
const state = async () =>
    Object.fromEntries(
        (await new ActivityService().getAllActivityMessages()).map((a) => [a.activityId, a.isRead])
    );

describe("activity delta with read state", () => {
    beforeEach(async () => {
        vi.mocked(axios.get).mockReset();
        await deleteDB(DB_NAME);
        answer([wire("a"), wire("b")]);
        await load();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("asks for a delta, and a read on another device clears the row here", async () => {
        answer([], { ids: ["a", "b"], unread_ids: ["b"] });
        await load();

        expect(urlOf(1)).toContain("read_state=1");
        expect(axios.get).toHaveBeenCalledTimes(2);
        expect(await state()).toEqual({ a: true, b: false });
    });

    it("marks a row unread again when another device took back the read (MIP-3926)", async () => {
        answer([], { ids: ["a", "b"], unread_ids: ["b"] });
        await load();
        answer([], { ids: ["a", "b"], unread_ids: ["a", "b"] });
        await load();

        expect(await state()).toEqual({ a: false, b: false });
    });

    it("keeps unread a row that arrived while the request was running", async () => {
        vi.mocked(axios.get).mockImplementationOnce((async () => {
            await new ActivityService().addActivityMessage({
                activityId: "live",
                teamId: TEAM,
                isRead: false,
                tsSent: new Date().toISOString(),
            } as never);
            return {
                data: {
                    activities: [],
                    ids: ["a", "b"],
                    unread_ids: ["a", "b"],
                    server_time: "t",
                },
            };
        }) as never);
        await load();

        expect(await state()).toEqual({ a: false, b: false, live: false });
    });

    it("does not bring back a row the same answer removes", async () => {
        answer([], { ids: ["b"], unread_ids: [], tombstones: ["a"] });
        await load();

        expect(await state()).toEqual({ b: true });
    });

    it("loads rows cached without their task link again, in full (MIP-3579)", async () => {
        await deleteDB(DB_NAME);
        await new CheckpointRepository().setCheckpoint("activity-v7", new Date().toISOString(), {
            fullAt: new Date().toISOString(),
            teamId: TEAM,
        });
        answer([wire("a")], { ids: ["a"], unread_ids: ["a"] });
        await load();

        expect(urlOf(1)).not.toContain("read_state");
    });

    it("reloads the whole window when the server cannot list the unread ids", async () => {
        answer([], { ids: null, unread_ids: null });
        answer([wire("a", true)]);
        await load();

        expect(urlOf(2)).not.toContain("read_state");
        expect(await state()).toEqual({ a: true });
    });

    it("reloads the whole window once the last full load is old, then goes back to deltas", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now() + ACTIVITY_FULL_RELOAD_MS - 60_000);
        answer([], { ids: ["a", "b"], unread_ids: ["a", "b"] });
        await load();
        expect(urlOf(1)).toContain("read_state=1");

        // A delta does not restart the clock.
        vi.setSystemTime(Date.now() + 120_000);
        answer([wire("a")]);
        await load();
        expect(urlOf(2)).not.toContain("read_state");
        expect(await state()).toEqual({ a: false });

        answer([], { ids: ["a", "b"], unread_ids: ["a"] });
        await load();
        expect(urlOf(3)).toContain("read_state=1");
    });

    it("leaves another team's rows alone: the list is for this team only", async () => {
        await new ActivityService().addActivityMessage({
            activityId: "elsewhere",
            teamId: "other-team",
            isRead: false,
            tsSent: new Date().toISOString(),
        } as never);
        answer([], { ids: ["a", "b"], unread_ids: ["a", "b"] });
        await load();

        expect((await state()).elsewhere).toBe(false);
    });

    it("drops a cached row the server no longer holds", async () => {
        answer([], { ids: ["b"], unread_ids: ["b"] });
        await load();

        expect(await state()).toEqual({ b: false });
    });

    it("reloads the whole window when the checkpoint is another team's", async () => {
        answer([wire("c")]);
        await activityHandlers.loadActivityHistory({
            myself: { ...myself, teamId: "other-team" },
            accessToken: "tok",
        });

        expect(urlOf(1)).not.toContain("read_state");
    });
});
