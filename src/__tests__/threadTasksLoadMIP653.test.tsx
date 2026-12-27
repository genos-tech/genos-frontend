/** MIP-653: how the thread pane and the new-task form learn a thread's tasks. */
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useThreadTasks } from "../features/chat/hooks/useThreadTasks";
import { TasksOnThread } from "../features/tasks/components/contents/base/TasksOnThread";
import { emitTaskMetadataSaved } from "../features/tasks/services/taskEvents";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";

const byThread = vi.hoisted(() => vi.fn());
const byId = vi.hoisted(() => vi.fn());
const getToken = vi.hoisted(() => () => "token");
vi.mock("../features/tasks/services/loadTasksByThreadId", () => ({
    loadTasksByThreadId: byThread,
}));
vi.mock("../features/tasks/services/loadSpecificTask", () => ({ loadSpecificTask: byId }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../hooks/common/useTokenSession", () => ({
    useTokenSession: () => ({ getToken, sessionKey: "s" }),
}));

const task = (id: number) => ({
    id,
    displayId: `WEB-${id}`,
    title: `Task ${id}`,
    status: { status: "Open" },
    project: { projectId: 7 },
});
const card = (taskId: number) => ({ taskExist: true, taskId });
const setId = vi.fn();
type Thread = Record<string, unknown>;
const hook = (thread: Thread, slot = -1) =>
    renderHook(
        (p: { thread: Thread }) =>
            useThreadTasks({
                currentThreadTaskId: slot,
                myself: { teamId: "team" } as never,
                setCurrentThreadTaskId: setId,
                useCM: { currentThreadChat: p.thread, currentMainChat: null } as never,
                useTM: { allTasks: [] } as never,
            }),
        { initialProps: { thread } }
    );
const ids = (r: { current: { tasks: { id?: unknown }[] } }) => r.current.tasks.map((t) => t.id);
const dm = (more: Thread = {}) => ({
    chatId: "c",
    chatType: 1,
    messages: [],
    threadId: "t",
    ...more,
});

beforeEach(() => {
    vi.clearAllMocks();
    byThread.mockResolvedValue([]);
    byId.mockResolvedValue([]);
});
afterEach(cleanup);

describe("useThreadTasks", () => {
    it("lists every task of a chat thread with one request, and names the first", async () => {
        byThread.mockResolvedValue([task(1), task(2)]);
        const { result } = hook(dm());
        await waitFor(() => expect(ids(result)).toEqual([1, 2]));
        expect(byThread).toHaveBeenCalledTimes(1);
        expect(byId).not.toHaveBeenCalled();
        expect(setId).toHaveBeenCalledWith(1);
    });

    it("reads again when another card comes in, and keeps the list meanwhile", async () => {
        byThread.mockResolvedValue([task(1)]);
        const { result, rerender } = hook(dm({ messages: [card(1)], taskId: 1 }));
        await waitFor(() => expect(ids(result)).toEqual([1]));
        byThread.mockResolvedValue([task(1), task(2)]);
        rerender({ thread: dm({ messages: [card(1), {}], taskId: 1 }) }); // a plain reply
        expect(byThread).toHaveBeenCalledTimes(1);
        rerender({ thread: dm({ messages: [card(1), {}, card(2)], taskId: 1 }) });
        expect(ids(result)).toEqual([1]);
        await waitFor(() => expect(ids(result)).toEqual([1, 2]));
    });

    it("reads again after a task was saved; a failed read keeps what is shown", async () => {
        byThread.mockResolvedValue([task(1), task(2)]);
        const { result } = hook(dm());
        await waitFor(() => expect(ids(result)).toEqual([1, 2]));
        byThread.mockResolvedValue(null);
        await act(async () => emitTaskMetadataSaved());
        expect(byThread).toHaveBeenCalledTimes(2);
        expect(ids(result)).toEqual([1, 2]);
    });

    it("never shows another thread's tasks", async () => {
        byThread.mockResolvedValue([task(1), task(2)]);
        const { result, rerender } = hook(dm());
        await waitFor(() => expect(ids(result)).toEqual([1, 2]));
        byThread.mockReturnValue(new Promise(() => {}));
        rerender({ thread: dm({ threadId: "other" }) });
        expect(ids(result)).toEqual([]);
    });

    it("looks a card's task up by id when the server has no link", async () => {
        byId.mockResolvedValue([task(9)]);
        const { result } = hook(dm({ messages: [card(9)], project: { projectId: 7 }, taskId: 9 }));
        await waitFor(() => expect(ids(result)).toEqual([9]));
    });

    it("shows the card's task when the list cannot be read and nothing is shown yet", async () => {
        byThread.mockResolvedValue(null);
        byId.mockResolvedValue([task(9)]);
        const { result } = hook(dm({ messages: [card(9)], project: { projectId: 7 }, taskId: 9 }));
        await waitFor(() => expect(ids(result)).toEqual([9]));
    });

    it("reads again for a task made here before its card arrives", async () => {
        byThread.mockResolvedValue([task(1)]);
        const { result, rerender } = hook(dm({ messages: [card(1)], taskId: 1 }));
        await waitFor(() => expect(ids(result)).toEqual([1]));
        byThread.mockResolvedValue([task(1), task(2)]);
        rerender({ thread: dm({ messages: [card(1)], taskId: 2 }) });
        await waitFor(() => expect(ids(result)).toEqual([1, 2]));
    });

    it("a thread without a task never borrows the one that was open before", async () => {
        const { result } = hook(dm({ project: { projectId: 7 } }), 10);
        await waitFor(() => expect(setId).toHaveBeenCalledWith(-1));
        expect(byId).not.toHaveBeenCalled();
        expect(ids(result)).toEqual([]);
    });

    it("a project chat's thread is one task, by id", async () => {
        byId.mockResolvedValue([task(5)]);
        const { result } = hook(dm({ chatType: 3, project: { projectId: 7 }, taskId: 5 }));
        await waitFor(() => expect(ids(result)).toEqual([5]));
        expect(byThread).not.toHaveBeenCalled();
    });
});

describe("TasksOnThread, in the new-task form", () => {
    const openModalByHref = vi.fn(() => "opened" as const);
    const show = () =>
        render(
            <UrlLinkModalProvider value={{ openModalByHref }}>
                <TasksOnThread
                    myself={{ teamId: "team" } as never}
                    thread={{ chatId: "c", chatType: 1, threadId: "t" }}
                />
            </UrlLinkModalProvider>
        );

    it("lists what is already there; a row opens the task over the form", async () => {
        byThread.mockResolvedValue([task(1), task(2)]);
        show();
        expect(await screen.findByText("Already on this thread")).toBeTruthy();
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        fireEvent.click(screen.getByText("Task 2"));
        expect(openModalByHref).toHaveBeenCalledWith("/workspace/tasks/project/7/task/2");
    });

    it.each([[[]], [null]])("shows nothing for a thread with none (%s)", async (found) => {
        byThread.mockResolvedValue(found);
        const { container } = show();
        await act(async () => {});
        expect(container.textContent).toBe("");
    });
});
