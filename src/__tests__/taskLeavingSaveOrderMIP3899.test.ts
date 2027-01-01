/**
 * MIP-3899: the saves of a task's description reach the server in the order they were made when
 * one is made on leaving the task. The real save hook; the PUT is answered by the test.
 */
import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { storedFieldsOf } from "../features/tasks/services/taskSaveFields";
import {
    forgetTaskBodySaves,
    trackTaskBodySave,
} from "../features/tasks/services/unsavedTaskBody";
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
const upload = vi.hoisted(() => vi.fn());
vi.mock("../features/tasks/services/uploadTaskAttachments", () => ({
    uploadTaskAttachments: upload,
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

const body = { current: [] as { type: "paragraph"; content: string }[] };
const words = (content: string) => {
    body.current = [{ type: "paragraph", content }];
};
const sentWords = () =>
    put.mock.calls.map((c) => (c[1] as { content: { content: string }[] }).content[0].content);
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));
const answer = async (n: number) => {
    await act(async () => pending[n].ok());
    await settle();
};

const openWith = (attachments: unknown[] = []) => {
    const initial = { ...task(), attachments } as TaskProps;
    const { result } = renderHook(() => {
        const edit = useTaskEditState(initial);
        const [preview, setPreview] = useState<TaskProps | undefined>(initial);
        const send = useSendUpdatedTask({
            socket: null,
            myself,
            accessToken: "tok",
            currentPreviewTask: preview,
            setCurrentPreviewTask: setPreview,
            taskEditState: edit,
            bodyRef: body,
        });
        return { edit, send };
    });
    act(() => {
        result.current.edit.setTmpCurrentTaskContent(initial);
        result.current.edit.setTaskTitle(initial.title);
        result.current.edit.setInitTaskTitle(initial.title);
    });
    return result;
};

describe("a save made on leaving a task", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        forgetTaskBodySaves();
        pending = [];
        upload.mockReset();
        upload.mockResolvedValue([]);
        put.mockReset();
        put.mockImplementation(
            () =>
                new Promise((resolve) => {
                    pending.push({
                        ok: () => resolve({ data: { task: {} } }),
                        fail: () => undefined,
                    });
                })
        );
    });

    it.each([
        ["switching tasks", [true, false, false]],
        ["the close button", [false, false, true]],
    ])("by %s goes before every later save of that task", async (_name, args) => {
        const r = openWith();
        const firstSaveOver = trackTaskBodySave(42, []);
        words("older");
        act(() => void r.current.send(args[0], args[1], args[2]));
        words("newer"); // the task was opened again and changed
        act(() => void r.current.send(false, true));
        await settle();
        expect(put).not.toHaveBeenCalled();

        await act(async () => firstSaveOver());
        await settle();
        expect(sentWords()).toEqual(["older"]);
        await answer(0);
        expect(sentWords()).toEqual(["older", "newer"]);
    });

    it("does not hold a later save for ever when it never gets an answer", async () => {
        const r = openWith();
        trackTaskBodySave(42, []);
        words("older");
        act(() => void r.current.send(true));
        words("newer");
        act(() => void r.current.send(false, true));
        await act(() => vi.advanceTimersByTimeAsync(61_000));
        expect(sentWords()).toEqual(["older", "newer"]);
    });

    it("keeps the files it carries to itself while it waits", async () => {
        const file = new File(["x"], "a.txt");
        const r = openWith([{ attachment_id: -1, file }]);
        const firstSaveOver = trackTaskBodySave(42, []);
        words("older");
        act(() => void r.current.send(true));
        act(() => void r.current.send(false, true));
        await act(async () => firstSaveOver());
        await settle();
        await answer(0);
        await answer(1);
        const carried = upload.mock.calls.flatMap((c) => c[1] as { attachment_id: number }[]);
        expect(carried.map((a) => a.attachment_id)).toEqual([-1]);
    });
});

describe("a save made on a task that stays open, while a description save is on its way", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        forgetTaskBodySaves();
        pending = [];
        upload.mockReset();
        upload.mockResolvedValue([]);
        put.mockReset();
        put.mockImplementation(
            () =>
                new Promise((resolve) => {
                    pending.push({
                        ok: () => resolve({ data: { task: {} } }),
                        fail: () => undefined,
                    });
                })
        );
    });

    const contentOf = (n: number) => (put.mock.calls[n][1] as { content: unknown }).content;

    it("sends a status or title change at once, without the description (MIP-3935)", async () => {
        const r = openWith();
        words("older");
        act(() => void r.current.send(false));
        await settle();
        words("newer");
        act(() => r.current.edit.setTaskTitle("New title"));
        act(() => void r.current.send(false, true));
        await settle();
        expect(put).toHaveBeenCalledTimes(2);
        expect(put.mock.calls[1][1]).toMatchObject({ title: "New title", content: null });
        await answer(1);
        await answer(0);
        // The next autosave carries the newer words.
        act(() => void r.current.send(false));
        await settle();
        expect(contentOf(2)).toEqual(body.current);
    });

    it("sends the save made before a delete after it (MIP-3935)", async () => {
        const r = openWith();
        words("older");
        act(() => void r.current.send(false));
        await settle();
        words("newer");
        act(() => void r.current.send(false));
        await settle();
        expect(sentWords()).toEqual(["older"]);
        await answer(0);
        expect(sentWords()).toEqual(["older", "newer"]);
    });

    it("sends the description with a status change when none is on its way", async () => {
        const r = openWith();
        words("newer");
        act(() => void r.current.send(false, true));
        await settle();
        expect(contentOf(0)).toEqual(body.current);
    });
});
