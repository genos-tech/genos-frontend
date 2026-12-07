/**
 * The task-view cache (MIP-3000): written when the pane's loads answer, dropped when the server
 * refuses the task, on a team switch and on sign-out, and never read after 24 hours or by
 * another team or person.
 */
import "fake-indexeddb/auto";

import { deleteDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DB_NAME, initDB, MAX_CACHED_TASK_VIEWS, STORES } from "../../db/config";
import { allowTaskView, purgeTaskView, taskViewWriter } from "../../db/services/task-view.service";
// Importing the store is what plugs the writer in, as the task pane's code does in the app.
import { readTaskView, TASK_VIEW_MAX_AGE_MS } from "../../db/services/task-view.store";
import { DatabaseUtils } from "../../db/utils/database";
import { loadTaskNotes } from "../../features/notes/task-notes/services/loadTaskNotes";
import { ACTIVE_CHILD_STATUSES } from "../../features/tasks/services/childTaskStatuses";
import { loadSpecificChildTasks } from "../../features/tasks/services/loadSpecificChildTasks";
import { loadSpecificTask } from "../../features/tasks/services/loadSpecificTask";
import { loadTaskActivities } from "../../features/tasks/services/loadTaskActivities";
import { loadTaskComments } from "../../features/tasks/services/loadTaskComments";
import { loadTaskDeliveries } from "../../features/tasks/services/loadTaskDeliveries";
import { loadTaskDependencies } from "../../features/tasks/services/loadTaskDependencies";
import type { UserProps } from "../../types/admin";

const get = vi.fn();
vi.mock("../../services/api", () => ({ authApi: () => ({ get }) }));

const me = { teamId: "team-a", userId: "u1" } as UserProps;

const refusal = (status: number) =>
    Object.assign(new Error("refused"), { isAxiosError: true, response: { status, data: {} } });

const view = (taskId: number, owner: UserProps = me) => readTaskView(owner, taskId);

const keepComments = (taskId: number, owner: UserProps = me) =>
    taskViewWriter(owner, taskId, "comments")([{ commentId: 1 } as never]);

describe("task-view cache", () => {
    beforeEach(async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        get.mockReset();
        localStorage.setItem("teamId", me.teamId!);
        await deleteDB(DB_NAME);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("keeps what each of the six loads answers, in one record", async () => {
        const answers: Record<string, unknown> = {
            "/task/comment/": [{ commentId: 1 }],
            "/task/activity/": [{ activityId: 2 }],
            "/task/childTasks/": { tasks: [{ id: 3 }], statusCounts: { Open: 1 } },
            "/task/dependency/list/": { blocking: [{ taskId: 4 }], blockedBy: [] },
            "/task/deliveries/": [{ deliveryId: 5 }],
            "/note/task/": [{ noteId: 6 }],
        };
        get.mockImplementation(async (url: string) => ({ data: answers[url.split("?")[0]] }));

        await loadTaskComments(me, 11, "t");
        await loadTaskActivities(me, 11, "t");
        await loadSpecificChildTasks(me, 1, 11, "t", ACTIVE_CHILD_STATUSES);
        await loadTaskDependencies(11, "t", me);
        await loadTaskDeliveries(me, 11, "t");
        await loadTaskNotes(me, 1, 11, "t");

        await vi.waitFor(async () =>
            expect(await view(11)).toEqual({
                comments: answers["/task/comment/"],
                activities: answers["/task/activity/"],
                childTasks: answers["/task/childTasks/"],
                dependencies: answers["/task/dependency/list/"],
                deliveries: answers["/task/deliveries/"],
                notes: answers["/note/task/"],
            })
        );
    });

    it("keeps no failed answer, no page and no wider sub-task list", async () => {
        get.mockRejectedValue(refusal(500));
        await loadTaskDeliveries(me, 12, "t", { forceRefresh: true });
        await loadTaskActivities(me, 12, "t");
        get.mockResolvedValue({ data: [{ id: 1 }] });
        await loadTaskActivities(me, 12, "t", { limit: 5 });
        await loadSpecificChildTasks(me, 1, 12, "t", [...ACTIVE_CHILD_STATUSES, "Closed"]);
        await loadSpecificChildTasks(me, 1, 12, "t");
        // A write that does land, so the wait below has something to wait for.
        await keepComments(12);

        expect(Object.keys((await view(12)) ?? {})).toEqual(["comments"]);
    });

    it("keeps nothing once that team is no longer signed in, in any tab", async () => {
        const late = taskViewWriter(me, 3, "comments");
        localStorage.setItem("teamId", "");
        await late([]);
        await keepComments(4);

        expect(await view(3)).toBeNull();
        expect(await view(4)).toBeNull();
    });

    it("does not let an earlier request overwrite a later one", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const first = taskViewWriter(me, 5, "deliveries");
        vi.setSystemTime(Date.now() + 10);
        await taskViewWriter(me, 5, "deliveries")([{ deliveryId: 2 } as never]);
        await first([{ deliveryId: 1 } as never]);

        expect((await view(5))?.deliveries).toEqual([{ deliveryId: 2 }]);
    });

    it("is never read by another team or another person", async () => {
        await keepComments(1);

        expect(await view(1, { ...me, teamId: "team-b" })).toBeNull();
        expect(await view(1, { ...me, userId: "u2" })).toBeNull();
        expect(await view(1)).not.toBeNull();
    });

    it("starts over when another team writes the same task id", async () => {
        await keepComments(1);
        const other = { ...me, teamId: "team-b" };
        localStorage.setItem("teamId", "team-b");
        await taskViewWriter(other, 1, "deliveries")([]);

        expect(await view(1, other)).toEqual({ deliveries: [] });
        expect(await view(1)).toBeNull();
    });

    it("does not read a part older than 24 hours", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
        await keepComments(1);
        vi.setSystemTime(Date.now() + TASK_VIEW_MAX_AGE_MS - 1000);
        await taskViewWriter(me, 1, "deliveries")([]);
        expect(Object.keys((await view(1)) ?? {}).sort()).toEqual(["comments", "deliveries"]);

        vi.setSystemTime(Date.now() + 2000);
        expect(await view(1)).toEqual({ deliveries: [] });

        vi.setSystemTime(Date.now() + TASK_VIEW_MAX_AGE_MS);
        expect(await view(1)).toBeNull();
    });

    it.each([403, 404])("drops both copies of a task answered with %i", async (status) => {
        get.mockResolvedValue({ data: [{ id: 21, taskTitle: "kept" }] });
        await loadSpecificTask(me, 1, 21, "t", { forceRefresh: true });
        await keepComments(21);
        const db = await initDB();
        expect(await db.get(STORES.TASK_FULL, 21)).toBeDefined();

        get.mockRejectedValue(refusal(status));
        await loadSpecificTask(me, 1, 21, "t", { forceRefresh: true });

        expect(await db.get(STORES.TASK_FULL, 21)).toBeUndefined();
        expect(await db.get(STORES.TASK_VIEW, 21)).toBeUndefined();
        // A side load still on its way must not write it back.
        await keepComments(21);
        expect(await view(21)).toBeNull();

        // Until the task loads again.
        get.mockResolvedValue({ data: [{ id: 21 }] });
        await loadSpecificTask(me, 1, 21, "t", { forceRefresh: true });
        await keepComments(21);
        expect(await view(21)).not.toBeNull();
    });

    it("keeps the copies when the load fails for another reason", async () => {
        await keepComments(22);
        get.mockRejectedValue(refusal(500));
        await loadSpecificTask(me, 1, 22, "t", { forceRefresh: true });

        expect(await view(22)).not.toBeNull();
    });

    it.each([
        ["a team switch", () => DatabaseUtils.clearTeamScopedStores()],
        ["a sign-out", () => DatabaseUtils.wipeLocalCache()],
    ])("is emptied by %s, also against a load asked for before it", async (_, wipe) => {
        await keepComments(1);
        const late = taskViewWriter(me, 2, "comments");

        await wipe();
        await late([]);

        expect(await view(1)).toBeNull();
        expect(await view(2)).toBeNull();
    });

    it("lets a purged task be written again once allowed", async () => {
        await purgeTaskView(30);
        await keepComments(30);
        expect(await view(30)).toBeNull();

        allowTaskView(30);
        await keepComments(30);
        expect(await view(30)).not.toBeNull();
    });

    it("keeps at most the capped number of tasks, dropping the least recently written", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const db = await initDB();
        for (let id = 1; id <= MAX_CACHED_TASK_VIEWS; id += 1) {
            await db.put(STORES.TASK_VIEW, { id, owner: "x", savedAt: id, parts: {} });
        }
        await keepComments(MAX_CACHED_TASK_VIEWS + 1);

        expect(await db.count(STORES.TASK_VIEW)).toBe(MAX_CACHED_TASK_VIEWS);
        expect(await db.get(STORES.TASK_VIEW, 1)).toBeUndefined();
    });
});
