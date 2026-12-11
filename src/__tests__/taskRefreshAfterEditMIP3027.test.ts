/**
 * MIP-3027: a change made in the task pane before the background refresh answers made the
 * pane drop that refresh for the rest of the visit.
 *
 * `loadTask` draws a task from this device, then asks the server. The server's copy replaced
 * the shown one only while the shown object was the very one drawn. A status pick in between
 * puts a new object in `currentPreviewTask`, so the answer was thrown away: the pane kept the
 * older tags, links and fields, and the next edit of a list started from the older list.
 *
 * Now the answer is laid over the edited copy field by field: the server's value where the
 * field is still what was drawn, the person's edit where it is not. Real `useTaskManagement`.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cachedDraw } from "../features/tasks/services/cachedDrawSlot";
import { isMergedRefresh, mergeRefresh } from "../features/tasks/services/mergeRefresh";
import {
    changedSaveFields,
    storedFieldsOf,
    taskSaveFields,
} from "../features/tasks/services/taskSaveFields";
import { useTaskManagement } from "../hooks/tasks/useTaskManagement";
import type { UserProps } from "../types/admin";
import type { TagListProps, TaskProps, TaskStatusProps } from "../types/tasks";

const get = vi.fn();
const getCachedFullTask = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: (id: number) => getCachedFullTask(id),
    cacheFullTask: vi.fn(),
    invalidateCachedFullTask: vi.fn(),
}));

const myself = { teamId: "t1", userId: "u1" } as UserProps;
const status = (code: number, name: string): TaskStatusProps =>
    ({ code, status: name, color: "#000", textColor: "#fff" }) as TaskStatusProps;
const OPEN = status(0, "Open");
const CLOSED = status(2, "Closed");
const tag = (tagId: number, tagName: string) =>
    ({ tagId, tagName, tagColor: "#00f", tagTextColor: "#fff" }) as TagListProps;
const DESIGN = tag(1, "design");
const URGENT = tag(2, "urgent");

const task = (over: Partial<TaskProps> = {}): TaskProps => {
    const t = {
        id: 7,
        title: "Ship it",
        updatedAt: "2026-12-07 10:00:00+00:00",
        project: { projectId: 1 },
        status: OPEN,
        priority: { code: 1, priority: "Normal" },
        effortLevel: { code: 1, level: "Low" },
        assignee: null,
        reporter: null,
        dueDate: "",
        tags: [DESIGN],
        links: [],
        attachments: [],
        body: [],
        ...over,
    } as unknown as TaskProps;
    return { ...t, storedFields: storedFieldsOf(t) };
};

/** A server answer the test lets through when it wants to. */
const held = () => {
    let release!: (value: unknown) => void;
    get.mockReturnValue(new Promise((resolve) => (release = resolve)));
    return (t: TaskProps) => release({ data: [t] });
};

const start = () => {
    const { result } = renderHook(() => useTaskManagement(myself, "token", 1));
    act(() => result.current.setCurrentPreviewTaskId(7));
    let done!: Promise<void>;
    act(() => {
        done = result.current.loadTask(1, 7);
    });
    return { result, done: () => act(() => done) };
};

/** What the pane hands over after a status pick: its working copy with the new status. */
const pickStatus = (shown: TaskProps): TaskProps => ({ ...shown, status: CLOSED });

describe("a refresh that answers after an edit (MIP-3027)", () => {
    let drawn: TaskProps;
    beforeEach(() => {
        get.mockReset();
        drawn = task();
        getCachedFullTask.mockReset().mockResolvedValue(drawn);
        cachedDraw.current = vi.fn(async () => drawn);
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("shows both the edit and what the server brought", async () => {
        const answer = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));
        act(() => result.current.setCurrentPreviewTask(pickStatus(drawn)));

        // Someone else added a tag; the server has not seen the status pick yet.
        answer(task({ tags: [DESIGN, URGENT], updatedAt: "2026-12-07 11:00:00+00:00" }));
        await done();
        await act(async () => {});

        const shown = result.current.currentPreviewTask!;
        expect(shown.status.status).toBe("Closed");
        expect(shown.tags.map((t) => t.tagName)).toEqual(["design", "urgent"]);
        expect(shown.updatedAt).toBe("2026-12-07 11:00:00+00:00");
    });

    it("a following tag save keeps the server's tag, and the status is still sent", async () => {
        const answer = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));
        act(() => result.current.setCurrentPreviewTask(pickStatus(drawn)));
        answer(task({ tags: [DESIGN, URGENT], updatedAt: "2026-12-07 11:00:00+00:00" }));
        await done();
        await act(async () => {});

        const shown = result.current.currentPreviewTask!;
        // The tag list the next edit starts from is the server's.
        const next = { ...shown, tags: [...shown.tags, tag(3, "qa")] };
        const sent = changedSaveFields(taskSaveFields(next as TaskProps), next.storedFields);
        expect((sent.tags as { tagName: string }[]).map((t) => t.tagName)).toEqual([
            "design",
            "urgent",
            "qa",
        ]);
        // The merge alone is not an edit: only the status pick is still to be sent.
        expect(Object.keys(changedSaveFields(taskSaveFields(shown), shown.storedFields))).toEqual([
            "status",
        ]);
    });

    it("keeps the server's answer out when the person moved to another task", async () => {
        const answer = held();
        const { result, done } = start();
        await waitFor(() => expect(result.current.currentPreviewTask).toBe(drawn));
        act(() => result.current.setCurrentPreviewTaskId(8));

        answer(task({ tags: [DESIGN, URGENT] }));
        await done();
        await act(async () => {});

        // Task 7's answer is not laid over anything once task 8 is the one asked for.
        expect(result.current.currentPreviewTask).toBe(drawn);
    });
});

describe("mergeRefresh", () => {
    const shown = task();

    it("takes the server's value for every field still as drawn, the edit for the others", () => {
        const edited = { ...shown, status: CLOSED, title: "Ship it today" };
        const fresh = task({ tags: [URGENT], title: "Ship it now", dueDate: "2026-12-20" });

        const merged = mergeRefresh(edited, shown, fresh);

        expect(merged.status).toEqual(CLOSED);
        expect(merged.title).toBe("Ship it today");
        expect(merged.tags).toEqual([URGENT]);
        expect(merged.dueDate).toBe("2026-12-20");
        expect(isMergedRefresh(merged)).toBe(true);
    });

    it("leaves the description on screen as it is", () => {
        const edited = { ...shown, status: CLOSED };
        const fresh = task({ body: [{ type: "paragraph", content: "newer words" }] as never });

        expect(mergeRefresh(edited, shown, fresh).body).toBe(edited.body);
    });

    it("answers the edited copy itself when the server brought nothing new", () => {
        const edited = { ...shown, status: CLOSED };

        expect(mergeRefresh(edited, shown, task())).toBe(edited);
    });

    it("has nothing left to send for an edit the server already holds", () => {
        const edited = { ...shown, status: CLOSED };
        const merged = mergeRefresh(edited, shown, task({ status: CLOSED, tags: [URGENT] }));

        expect(changedSaveFields(taskSaveFields(merged), merged.storedFields)).toEqual({});
    });

    it("still sends an edit the server holds another value for", () => {
        const edited = { ...shown, status: CLOSED };
        const merged = mergeRefresh(edited, shown, task({ status: status(1, "WIP") }));

        expect(merged.status).toEqual(CLOSED);
        expect(changedSaveFields(taskSaveFields(merged), merged.storedFields)).toEqual({
            status: "Closed",
        });
    });
});
