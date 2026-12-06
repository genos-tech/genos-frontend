/**
 * A field the person changed is never left out of a save (MIP-2917): saves of the open task
 * that overlap, answer in either order or fail, driven through the real save hook and edit
 * state. The PUT is a stub whose answers the test releases.
 */
import { useState } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { storedFieldsOf, withMirroredValues } from "../features/tasks/services/taskSaveFields";
import { useSendUpdatedTask } from "../hooks/tasks/useSendUpdatedTask";
import { useTaskEditState } from "../hooks/tasks/useTaskEditState";
import { UserProps } from "../types/admin";
import { TaskProps } from "../types/tasks";

const put = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ put }) }));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn().mockResolvedValue(null),
    cacheFullTask: vi.fn().mockResolvedValue(undefined),
    invalidateCachedFullTask: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../features/tasks/services/addTask", () => ({
    addTask: vi.fn().mockResolvedValue(null),
}));
vi.mock("../features/tasks/services/uploadTaskAttachments", () => ({
    uploadTaskAttachments: vi.fn().mockResolvedValue([]),
}));

const myself = { teamId: "t1", userId: "u1" } as unknown as UserProps;

const task = (record = true): TaskProps => {
    const copy = {
        id: 42,
        displayId: "KDS-42",
        title: "Old title",
        body: [],
        project: { projectId: 1, projectName: "Kds", systemUserId: "sys" },
        storedProjectId: 1,
        assignee: { userId: "u1" },
        reporter: { userId: "u1" },
        priority: { priority: "Medium" },
        effortLevel: { level: "Medium" },
        status: { status: "Open" },
        dueDate: "",
        links: [],
        tags: [],
        attachments: [],
        parentTaskId: null,
        threadId: null,
    } as unknown as TaskProps;
    return record ? { ...copy, storedFields: storedFieldsOf(copy) } : copy;
};

type Pending = { ok: () => void; fail: () => void };
let pending: Pending[] = [];

const mount = (initial: TaskProps) =>
    renderHook(() => {
        const edit = useTaskEditState(initial);
        const [preview, setPreview] = useState<TaskProps | undefined>(initial);
        const send = useSendUpdatedTask({
            socket: null,
            myself,
            accessToken: "tok",
            currentPreviewTask: preview,
            setCurrentPreviewTask: setPreview,
            taskEditState: edit,
        });
        return { edit, preview, setPreview, send };
    });

type Harness = ReturnType<typeof mount>["result"];

const open = (record = true) => {
    const initial = task(record);
    const { result } = mount(initial);
    act(() => {
        result.current.edit.setTmpCurrentTaskContent(initial);
        result.current.edit.setTaskTitle(initial.title);
        result.current.edit.setInitTaskTitle(initial.title);
    });
    return result;
};

const setPriority = (r: Harness, priority: string) =>
    act(() => {
        r.current.edit.setTmpCurrentTaskContent((prev) => ({
            ...prev,
            priority: { ...prev.priority, priority },
        }));
    });
const setTitle = (r: Harness, title: string) =>
    act(() => {
        r.current.edit.setTaskTitle(title);
        r.current.edit.setTmpCurrentTaskContent((prev) => ({ ...prev, title }));
    });

// Starts a save and waits until its PUT is out.
const save = async (r: Harness) => {
    const count = put.mock.calls.length;
    let done: Promise<void> = Promise.resolve();
    act(() => {
        done = r.current.send(false, true);
    });
    await waitFor(() => expect(put.mock.calls.length).toBe(count + 1));
    return { done };
};
const answer = async (n: number, { done }: { done: Promise<void> }, how: keyof Pending = "ok") => {
    await act(async () => {
        pending[n][how]();
        await done;
    });
};
const lastBody = () => put.mock.calls[put.mock.calls.length - 1][1] as Record<string, unknown>;

describe("overlapping saves of the open task (MIP-2917)", () => {
    beforeEach(() => {
        pending = [];
        put.mockReset();
        put.mockImplementation(
            () =>
                new Promise((resolve, reject) => {
                    pending.push({
                        ok: () => resolve({ data: { task: {} } }),
                        fail: () => reject(new Error("network")),
                    });
                })
        );
    });

    it.each([
        ["in order", true, [0, 1]],
        ["in reverse order", true, [1, 0]],
        ["in order, no record at the start", false, [0, 1]],
        ["in reverse order, no record at the start", false, [1, 0]],
    ])("answers %s: a title changed back is sent", async (_name, record, order) => {
        const r = open(record);
        setPriority(r, "High");
        const first = await save(r);
        setTitle(r, "New title");
        const second = await save(r);
        const saves = [first, second];
        for (const n of order) await answer(n, saves[n]);

        setTitle(r, "Old title");
        const third = await save(r);
        expect(lastBody().title).toBe("Old title");
        await answer(2, third);
    });

    it("two saves of one field answering in reverse order: either value is sent next", async () => {
        const r = open();
        setTitle(r, "A");
        const first = await save(r);
        setTitle(r, "B");
        const second = await save(r);
        await answer(1, second);
        await answer(0, first);

        setTitle(r, "A");
        const third = await save(r);
        expect(lastBody().title).toBe("A");
        await answer(2, third);
    });

    it("a field saved alone is not sent again", async () => {
        const r = open();
        setPriority(r, "High");
        const first = await save(r);
        await answer(0, first);

        setTitle(r, "New title");
        const second = await save(r);
        expect("priority" in lastBody()).toBe(false);
        await answer(1, second);
    });

    it("a save with no answer from the server: changing back is still sent", async () => {
        const r = open();
        setTitle(r, "New title");
        const first = await save(r);
        await answer(0, first, "fail");

        setTitle(r, "Old title");
        const second = await save(r);
        expect(lastBody().title).toBe("Old title");
        await answer(1, second);
    });

    it.each([
        ["status", { status: { status: "Closed" } }, "Open"],
        ["due date", { dueDate: "2026-12-31" }, null],
    ])(
        "a %s written into the copy from elsewhere in the app, then changed back, is sent",
        async (_name, written, back) => {
            const r = open();
            const before = r.current.edit.tmpCurrentTaskContent;
            const mirrored = withMirroredValues(before, { ...before, ...written } as TaskProps);
            act(() => r.current.edit.setTmpCurrentTaskContent(mirrored));
            act(() =>
                r.current.edit.setTmpCurrentTaskContent((prev) => ({
                    ...prev,
                    status: before.status,
                    dueDate: before.dueDate,
                }))
            );
            const first = await save(r);
            const key = "status" in written ? "status" : "due_date";
            expect(lastBody()[key]).toBe(back);
            await answer(0, first);
        }
    );

    it("a copy reloaded while a save is on its way keeps its own record", async () => {
        const r = open();
        setTitle(r, "New title");
        const first = await save(r);
        const reloaded = task();
        act(() => {
            r.current.edit.setTmpCurrentTaskContent(reloaded);
            r.current.edit.setTaskTitle(reloaded.title);
        });
        await answer(0, first);
        expect(r.current.edit.tmpCurrentTaskContent.storedFields).toBe(reloaded.storedFields);
    });

    it("a title written back into a reloaded copy, then changed back, is sent", async () => {
        const r = open();
        // Typing changes the draft only; the working copy takes the title after the save.
        act(() => r.current.edit.setTaskTitle("New title"));
        const first = await save(r);
        act(() => r.current.edit.setTmpCurrentTaskContent(task()));
        await answer(0, first);
        expect(r.current.edit.tmpCurrentTaskContent.title).toBe("New title");

        act(() => r.current.edit.setTaskTitle("Old title"));
        const second = await save(r);
        expect(lastBody().title).toBe("Old title");
        await answer(1, second);
    });

    it("a task found moved elsewhere: the fields it saved are sent again", async () => {
        const r = open();
        setPriority(r, "High");
        put.mockImplementationOnce(() =>
            Promise.resolve({ data: { staleProject: true, task: { project: 2 } } })
        );
        await act(async () => {
            await r.current.send(false, true);
        });
        setPriority(r, "Medium");
        const second = await save(r);
        expect(lastBody().priority).toBe("Medium");
        pending[0].ok();
        await act(async () => {
            await second.done;
        });
    });

    it("an answer for a task no longer shown leaves the shown one alone", async () => {
        const r = open();
        setTitle(r, "New title");
        const first = await save(r);
        const other = { ...task(), id: 43 };
        act(() => r.current.edit.setTmpCurrentTaskContent(other));
        await answer(0, first);
        expect(r.current.edit.tmpCurrentTaskContent).toBe(other);
    });
});
