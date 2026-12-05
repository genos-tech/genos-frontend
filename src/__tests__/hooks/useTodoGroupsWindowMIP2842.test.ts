/**
 * MIP-2842: startup asks for recent and still-open groups only; older ones are read when
 * asked for, and a later re-read keeps them.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TODO_CHANGED_EVENT } from "../../features/agentQA/todoWriteTools";
import {
    loadTodoGroups,
    TodoWindowRequest,
} from "../../features/chat/components/todo/services/loadTodoGroups";
import { useTodoGroups } from "../../hooks/useTodoGroups";
import { UserProps } from "../../types/admin";

vi.mock("../../features/chat/components/todo/services/loadTodoGroups", () => ({
    loadTodoGroups: vi.fn(),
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
const group = (groupId: number, localDate: string) => ({
    groupId,
    localDate,
    isCompleted: true,
    items: [],
    tsCreatedAt: "",
    tsUpdatedAt: "",
});

/** One old group on 2026-01-10: it is sent once the window reaches it. */
const OLD = "2026-01-10";
const server = async (...args: unknown[]) => {
    const request = args[4] as TodoWindowRequest;
    const fullSince = "fullSince" in request ? request.fullSince : "2026-05-01";
    const reached = fullSince <= OLD;
    request.onWindow({
        fullSince,
        from: "2025-06-01",
        older: reached ? { groups: 0, items: 0 } : { groups: 1, items: 3 },
    });
    return [group(1, "2026-05-20"), ...(reached ? [group(2, OLD)] : [])];
};
const asked = () =>
    load.mock.calls.map((c) => {
        const { onWindow: _, ...request } = c[4] as TodoWindowRequest;
        return request;
    });

const mount = async () => {
    const view = renderHook(() => useTodoGroups(myself, "token"));
    await waitFor(() => expect(view.result.current.isLoading).toBe(false));
    return view.result;
};

beforeEach(() => {
    load.mockReset().mockImplementation(server);
});
afterEach(cleanup);

describe("useTodoGroups window", () => {
    it("starts with 30 days and counts what was left out", async () => {
        const result = await mount();
        expect(asked()).toEqual([{ recentDays: 30 }]);
        expect(result.current.hasOlder).toBe(true);
        expect(result.current.olderItemCount).toBe(3);
    });

    it("walks back until an older group shows, and a re-read keeps it", async () => {
        const result = await mount();
        await act(() => result.current.loadOlder());
        expect(result.current.groups.map((g) => g.groupId)).toEqual([1, 2]);
        expect(result.current.hasOlder).toBe(false);
        // 60 days a step, past the empty stretch.
        expect(asked().slice(1)).toEqual([
            { fullSince: "2026-03-02" },
            { fullSince: "2026-01-01" },
        ]);

        await act(async () => void window.dispatchEvent(new Event(TODO_CHANGED_EVENT)));
        expect(asked().at(-1)).toEqual({ fullSince: "2026-01-01" });
        expect(result.current.groups).toHaveLength(2);
    });

    it("reads a linked old day only when it was left out", async () => {
        const result = await mount();
        await act(() => result.current.ensureLoadedFrom("2026-05-20"));
        expect(load).toHaveBeenCalledTimes(1);
        await act(() => result.current.ensureLoadedFrom(OLD));
        expect(asked().at(-1)).toEqual({ fullSince: OLD });
        expect(result.current.groups).toHaveLength(2);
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
        act(() => void (older = view.result.current.ensureLoadedFrom(OLD)));
        load.mockImplementation(async (...args) => {
            await server(...args);
            return [group(9, "2026-05-21")];
        });
        view.rerender({ ...myself, teamId: "t2" });
        await act(async () => {
            answer();
            await older;
        });
        await waitFor(() => expect(view.result.current.isLoading).toBe(false));
        expect(view.result.current.groups.map((g) => g.groupId)).toEqual([9]);
    });

    it("stops walking back when a read fails", async () => {
        const result = await mount();
        load.mockResolvedValue(undefined);
        await act(() => result.current.loadOlder());
        expect(load).toHaveBeenCalledTimes(2);
        expect(result.current.hasOlder).toBe(true);
    });
});
