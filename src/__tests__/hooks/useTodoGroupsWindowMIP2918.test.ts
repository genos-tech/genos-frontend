/**
 * MIP-2918: startup asks for every open to-do and 7 days of completed ones; older ones are
 * read when asked for, and a later re-read keeps them.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TODO_CHANGED_EVENT } from "../../features/agentQA/todoWriteTools";
import {
    loadTodoGroups,
    loadTodoItemDay,
    TodoWindowRequest,
} from "../../features/chat/components/todo/services/loadTodoGroups";
import { useTodoGroups } from "../../hooks/useTodoGroups";
import { UserProps } from "../../types/admin";
import { TodoGroupProps } from "../../types/chat";

vi.mock("../../features/chat/components/todo/services/loadTodoGroups", () => ({
    loadTodoGroups: vi.fn(),
    loadTodoItemDay: vi.fn(),
}));
vi.mock("../../features/chat/components/todo/services/todoCategories", () => ({
    loadTodoCategories: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../features/chat/components/todo/services/todoSchedules", () => ({
    loadTodoSchedules: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../features/chat/components/todo/services/todoReminders", () => ({
    loadTodoReminders: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../db/services/todo.service", () => ({
    TodoService: class {
        async getGroupsByUser() {
            return [];
        }
        async cacheGroups() {}
    },
}));

const myself = { userId: "u1", teamId: "t1" } as UserProps;
const load = vi.mocked(loadTodoGroups);
const item = (itemId: number) => ({ itemId, title: `t${itemId}`, isCompleted: true });
const group = (groupId: number, localDate: string) =>
    ({
        groupId,
        localDate,
        isCompleted: true,
        items: [item(groupId * 10)],
        tsCreatedAt: "",
        tsUpdatedAt: "",
    }) as unknown as TodoGroupProps;

/** One old completed day: sent once `doneSince` reaches it or it is asked for whole. */
const OLD = "2026-01-10";
const server = async (...args: unknown[]) => {
    const request = args[4] as TodoWindowRequest | undefined;
    // The bare range read behind the `#` picker.
    if (!request) return [group(3, args[2] as string)];
    const doneSince = "doneSince" in request ? request.doneSince : "2999-01-01";
    const reached = doneSince <= OLD || (request.wholeDays ?? []).includes(OLD);
    request.onWindow({
        doneSince,
        nextDoneSince: reached ? null : "2025-12-12",
        older: reached ? { items: 0, groups: 0 } : { items: 3, groups: 1 },
    });
    return [group(1, "2999-01-02"), ...(reached ? [group(2, OLD)] : [])];
};
const asked = () =>
    load.mock.calls
        .filter((c) => c[4])
        .map((c) => {
            const { onWindow: _, ...request } = c[4] as TodoWindowRequest;
            return request;
        });

const mount = async () => {
    const view = renderHook(() => useTodoGroups(myself, "token"));
    await waitFor(() => expect(view.result.current.isLoading).toBe(false));
    return view.result;
};
const reread = () => act(async () => void window.dispatchEvent(new Event(TODO_CHANGED_EVENT)));

beforeEach(() => {
    load.mockReset().mockImplementation(server);
    vi.mocked(loadTodoItemDay).mockReset();
});
afterEach(cleanup);

describe("useTodoGroups: older completed to-dos", () => {
    it("starts with 7 days of completed to-dos and counts what was left out", async () => {
        const result = await mount();
        expect(asked()).toEqual([{ doneDays: 7 }]);
        expect(result.current.hasOlder).toBe(true);
        expect(result.current.olderItemCount).toBe(3);
    });

    it("loads the next page on request, and a re-read keeps it", async () => {
        load.mockImplementation(async (...args) => {
            const request = args[4] as TodoWindowRequest;
            if (request && "doneDays" in request) {
                request.onWindow({
                    doneSince: "2999-01-01",
                    nextDoneSince: "2025-12-12",
                    older: { items: 3, groups: 1 },
                });
                return [group(1, "2999-01-02")];
            }
            return server(...args);
        });
        const result = await mount();
        await act(() => result.current.loadMore());
        expect(asked().at(-1)).toEqual({ doneSince: "2025-12-12" });
        await reread();
        expect(asked().at(-1)).toEqual({ doneSince: "2025-12-12" });
    });

    it("keeps the button when a read fails", async () => {
        const result = await mount();
        load.mockResolvedValue(undefined);
        await act(() => result.current.loadMore());
        expect(result.current.hasOlder).toBe(true);
    });

    it("reads a linked old day whole, and keeps it on later re-reads", async () => {
        const result = await mount();
        await act(async () => void (await result.current.revealTodo(OLD, 20)));
        expect(asked().at(-1)).toMatchObject({ wholeDays: [OLD] });
        await reread();
        expect(asked().at(-1)).toMatchObject({ wholeDays: [OLD] });
        expect(result.current.groups.map((g) => g.groupId)).toEqual([1, 2]);
        expect(loadTodoItemDay).not.toHaveBeenCalled();
    });

    it("drops a day whose read fails, so later re-reads work", async () => {
        const result = await mount();
        load.mockResolvedValueOnce(undefined);
        await act(async () => void (await result.current.revealTodo("2026-02-30")));
        await reread();
        expect(asked().at(-1)).not.toHaveProperty("wholeDays");
    });

    it("keeps a link looked up before the first read started", async () => {
        let found: Promise<boolean> | undefined;
        const view = renderHook(() => {
            const todos = useTodoGroups(myself, "token");
            const { revealTodo } = todos;
            found ??= Promise.resolve().then(() => revealTodo(OLD, 20));
            return todos;
        });
        await act(async () => expect(await found).toBe(true));
        await waitFor(() => expect(view.result.current.groups).toHaveLength(2));
    });

    it("looks up a to-do that has moved to another day", async () => {
        vi.mocked(loadTodoItemDay).mockResolvedValue(OLD);
        const result = await mount();
        let found = false;
        await act(async () => void (found = await result.current.revealTodo("2025-03-03", 20)));
        expect(found).toBe(true);
        expect(result.current.groups.map((g) => g.groupId)).toEqual([1, 2]);
    });

    it("offers the picker completed to-dos the list does not load", async () => {
        const result = await mount();
        await waitFor(() => expect(result.current.mentionGroups).toHaveLength(2));
        expect(result.current.groups).toHaveLength(1);
    });

    it("shows no button when the server answers with everything", async () => {
        load.mockResolvedValue([group(1, "2999-01-02")]);
        const result = await mount();
        expect(result.current.hasOlder).toBe(false);
    });

    it("never shows the previous team's older days after a team switch", async () => {
        const view = renderHook((me: UserProps) => useTodoGroups(me, "token"), {
            initialProps: myself,
        });
        await waitFor(() => expect(view.result.current.isLoading).toBe(false));
        let answer = () => {};
        load.mockImplementationOnce(
            (...args) =>
                new Promise((resolve) => {
                    answer = () => resolve(server(...args));
                })
        );
        let older = Promise.resolve();
        act(() => void (older = view.result.current.loadMore()));
        load.mockImplementation(async (...args) => {
            await server(...args);
            return [group(9, "2999-01-03")];
        });
        view.rerender({ ...myself, teamId: "t2" });
        await act(async () => {
            answer();
            await older;
        });
        await waitFor(() => expect(view.result.current.isLoading).toBe(false));
        expect(view.result.current.groups.map((g) => g.groupId)).toEqual([9]);
    });
});
