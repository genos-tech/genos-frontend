/**
 * A late answer of a save never lands on another task, and a metadata save the server never
 * answered is sent again quietly, twice at most (MIP-2922). Driven through the real save hook
 * and edit state; the PUT is a stub.
 */
import { useState } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { storedFieldsOf } from "../features/tasks/services/taskSaveFields";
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

const open = () => {
    const initial = task();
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
const lastBody = () => put.mock.calls[put.mock.calls.length - 1][1] as Record<string, unknown>;

const noAnswer = () => Promise.reject(new AxiosError("Network Error"));
const serverError = (status: number) =>
    Promise.reject(
        new AxiosError("failed", "ERR_BAD_RESPONSE", undefined, undefined, {
            status,
            data: {},
        } as never)
    );
// The save the person started, run to its end.
const send = (r: Harness) =>
    act(async () => {
        await r.current.send(false, true);
    });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("a late answer lands on its own task (MIP-2922)", () => {
    beforeEach(() => {
        put.mockReset();
    });

    it("answering after another task was opened leaves that task's title alone", async () => {
        let release: () => void = () => {};
        put.mockImplementation(
            () => new Promise((resolve) => (release = () => resolve({ data: { task: {} } })))
        );
        const r = open();
        // Typing changes the draft; the working copy takes the title after the save.
        act(() => r.current.edit.setTaskTitle("New title"));
        let done: Promise<void> = Promise.resolve();
        act(() => {
            done = r.current.send(false, true);
        });
        await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
        const other = { ...task(), id: 43, title: "Other title" };
        act(() => {
            r.current.edit.setTmpCurrentTaskContent(other);
            r.current.setPreview(other);
        });
        await act(async () => {
            release();
            await done;
        });
        expect(r.current.edit.tmpCurrentTaskContent.title).toBe("Other title");
        expect(r.current.preview?.title).toBe("Other title");
    });

    it("answering after another task was opened does not give an empty preview this task", async () => {
        let release: () => void = () => {};
        put.mockImplementation(
            () => new Promise((resolve) => (release = () => resolve({ data: { task: {} } })))
        );
        const r = open();
        act(() => r.current.edit.setTaskTitle("New title"));
        let done: Promise<void> = Promise.resolve();
        act(() => {
            done = r.current.send(false, true);
        });
        await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
        act(() => {
            r.current.edit.setTmpCurrentTaskContent({ ...task(), id: 43 });
            r.current.setPreview(undefined);
        });
        await act(async () => {
            release();
            await done;
        });
        expect(r.current.preview).toBeUndefined();
    });
});

describe("a metadata save nobody answered is sent again quietly (MIP-2922)", () => {
    beforeEach(() => {
        put.mockReset();
        vi.useFakeTimers({ shouldAdvanceTime: true });
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("sends only the fields not stored, with their value, after a short wait", async () => {
        put.mockImplementationOnce(noAnswer).mockResolvedValue({ data: { task: {} } });
        const r = open();
        setPriority(r, "High");
        await send(r);
        expect(put).toHaveBeenCalledTimes(1);
        await wait(1900);
        expect(put).toHaveBeenCalledTimes(1);
        await wait(200);
        expect(put).toHaveBeenCalledTimes(2);
        expect(lastBody().priority).toBe("High");
        for (const key of ["title", "status", "assignee", "due_date"]) {
            expect(key in lastBody()).toBe(false);
        }
        await wait(20000);
        expect(put).toHaveBeenCalledTimes(2);
    });

    it("retries a 5xx answer", async () => {
        put.mockImplementationOnce(() => serverError(503)).mockResolvedValue({
            data: { task: {} },
        });
        const r = open();
        setPriority(r, "High");
        await send(r);
        await wait(2100);
        expect(put).toHaveBeenCalledTimes(2);
    });

    it("gives up after two more tries", async () => {
        put.mockImplementation(noAnswer);
        const r = open();
        setPriority(r, "High");
        await send(r);
        await wait(2100);
        await wait(6100);
        await wait(60000);
        expect(put).toHaveBeenCalledTimes(3);
    });

    it("does not send a refusal again", async () => {
        put.mockImplementation(() => serverError(400));
        const r = open();
        setPriority(r, "High");
        await send(r);
        await wait(60000);
        expect(put).toHaveBeenCalledTimes(1);
    });

    it("stops when the person saves again meanwhile, and that save carries the newest value", async () => {
        put.mockImplementationOnce(noAnswer).mockResolvedValue({ data: { task: {} } });
        const r = open();
        setPriority(r, "High");
        await send(r);
        setPriority(r, "Low");
        await send(r);
        expect(put).toHaveBeenCalledTimes(2);
        expect(lastBody().priority).toBe("Low");
        await wait(60000);
        expect(put).toHaveBeenCalledTimes(2);
    });

    it("stops when another task was opened", async () => {
        put.mockImplementation(noAnswer);
        const r = open();
        setPriority(r, "High");
        await send(r);
        act(() => r.current.edit.setTmpCurrentTaskContent({ ...task(), id: 43 }));
        await wait(60000);
        expect(put).toHaveBeenCalledTimes(1);
    });

    it("does not retry a save fired while switching away", async () => {
        put.mockImplementation(noAnswer);
        const r = open();
        setPriority(r, "High");
        await act(async () => {
            await r.current.send(true, false);
        });
        await wait(60000);
        expect(put).toHaveBeenCalledTimes(1);
    });
});
