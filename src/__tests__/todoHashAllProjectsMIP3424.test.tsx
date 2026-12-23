/**
 * MIP-3424: a `#` in a to-do title field offers tasks and milestones of EVERY project the
 * person can reach (the server task search), not only the open project's, and a picked row of
 * another project survives the save and a reload.
 */

import { useState, type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HashMentionDataProvider, type HashMentionData } from "../context/HashMentionDataContext";
import type { AgentMentionCandidate } from "../features/agentQA/mentions/types";
import {
    TodoMentionPoolProvider,
    TodoMentionsProvider,
    type TodoMentionPool,
} from "../features/chat/components/todo/titleMentions";
import {
    EMPTY_POOL,
    resolveTitleMentions,
    useTodoMentionPool,
    useTodoTitleMentions,
} from "../features/chat/components/todo/titleMentionsHelpers";
import type { TodoGroupProps } from "../types/chat";
import type { SearchTeamTasksResponse } from "../types/tasks";

const searchTasksMock = vi.hoisted(() => vi.fn());
vi.mock("../features/tasks/services/searchTasks", () => ({ searchTasks: searchTasksMock }));
const lookupMock = vi.hoisted(() => vi.fn());
vi.mock("../features/tasks/services/lookupTaskByDisplayId", () => ({
    lookupTaskByDisplayId: lookupMock,
}));

const row = (over: Partial<SearchTeamTasksResponse>) =>
    ({
        projectId: 2,
        projectName: "Marketing",
        taskId: 9,
        displayId: "MKT-9",
        title: "Launch post",
        isMilestone: false,
        status: { code: 0, status: "Open", color: "", textColor: "" },
        ...over,
    }) as unknown as SearchTeamTasksResponse;

const MILESTONE = row({
    taskId: 30,
    displayId: "MKT-30",
    title: "Launch week",
    isMilestone: true,
});

const candidate = (r: SearchTeamTasksResponse): AgentMentionCandidate =>
    ({
        ref: {
            kind: "task",
            taskId: r.taskId,
            label: r.title,
            isMilestone: Boolean(r.isMilestone),
        },
        trigger: "#",
        key: `task:${r.taskId}`,
        subtitle: r.displayId,
        projectId: r.projectId,
        projectName: r.projectName,
    }) as AgentMentionCandidate;

const poolWith = (over: Partial<TodoMentionPool>): TodoMentionPool => ({ ...EMPTY_POOL, ...over });

const fieldWrapper =
    (pool: TodoMentionPool) =>
    ({ children }: { children: ReactNode }) => (
        <TodoMentionPoolProvider pool={pool}>{children}</TodoMentionPoolProvider>
    );

beforeEach(() => {
    searchTasksMock.mockReset();
    lookupMock.mockReset();
});

describe("to-do title field `#` menu", () => {
    it("offers a task and a milestone of a project that is not the open one", async () => {
        const searchTasks = vi.fn().mockResolvedValue([candidate(row({})), candidate(MILESTONE)]);
        const input = {
            selectionStart: 11,
            value: "see #launch",
            focus: () => {},
            setSelectionRange: () => {},
        } as unknown as HTMLInputElement;
        const { result: r2 } = renderHook(
            () => {
                const [value, setValue] = useState("see #launch");
                const m = useTodoTitleMentions({ inputRef: { current: input }, value, setValue });
                return { value, m };
            },
            { wrapper: fieldWrapper(poolWith({ searchTasks })) }
        );
        act(() => r2.current.m.syncCaret());
        await waitFor(() => expect(r2.current.m.suggestions).toHaveLength(2));
        expect(searchTasks).toHaveBeenCalledWith("launch");
        const rows = r2.current.m.suggestions;
        expect(rows.map((c) => c.subtitle)).toEqual(["MKT-9", "MKT-30"]);
        expect(rows[0].projectName).toBe("Marketing");
        expect(rows[1].ref).toMatchObject({ isMilestone: true });
    });

    it("writes a picked task of another project as its id, so it can be found again", async () => {
        const searchTasks = vi.fn().mockResolvedValue([candidate(MILESTONE)]);
        const input = {
            selectionStart: 7,
            value: "#launch",
            focus: () => {},
            setSelectionRange: () => {},
        } as unknown as HTMLInputElement;
        const { result } = renderHook(
            () => {
                const [value, setValue] = useState("#launch");
                const m = useTodoTitleMentions({ inputRef: { current: input }, value, setValue });
                return { value, m };
            },
            { wrapper: fieldWrapper(poolWith({ searchTasks })) }
        );
        act(() => result.current.m.syncCaret());
        await waitFor(() => expect(result.current.m.suggestions).toHaveLength(1));
        act(() => result.current.m.onSelect(result.current.m.suggestions[0]));
        expect(result.current.value).toBe("#MKT-30 ");
        // Live highlight while editing: the picked token is marked.
        expect(result.current.m.highlightRanges.map((r) => [r.start, r.end])).toEqual([[0, 7]]);
    });

    it("asks the server for nothing while the field is not open", () => {
        const searchTasks = vi.fn().mockResolvedValue([]);
        const input = {
            selectionStart: 7,
            value: "#launch",
            focus: () => {},
            setSelectionRange: () => {},
        } as unknown as HTMLInputElement;
        const { result } = renderHook(
            () => {
                const [value, setValue] = useState("#launch");
                return useTodoTitleMentions({
                    inputRef: { current: input },
                    value,
                    setValue,
                    enabled: false,
                });
            },
            { wrapper: fieldWrapper(poolWith({ searchTasks })) }
        );
        act(() => result.current.syncCaret());
        expect(searchTasks).not.toHaveBeenCalled();
    });
});

describe("the to-do pane's own pool (TodoMentionsProvider)", () => {
    const group = (title: string): TodoGroupProps =>
        ({
            groupId: 1,
            localDate: "2099-01-01",
            isCompleted: false,
            items: [{ itemId: 1, title, isCompleted: false }],
        }) as unknown as TodoGroupProps;

    const data = (todoGroups: TodoGroupProps[] = []): HashMentionData => ({
        tasks: [],
        notes: [],
        chats: [],
        allChats: [],
        projects: [{ projectId: 2, projectName: "Marketing" } as never],
        todoGroups,
        myself: { teamId: 5 } as never,
        refresh: () => {},
    });

    const wrapper = (d: HashMentionData) =>
        function W({ children }: { children: ReactNode }) {
            return (
                <HashMentionDataProvider value={d}>
                    <TodoMentionsProvider>{children}</TodoMentionsProvider>
                </HashMentionDataProvider>
            );
        };

    it("carries the server task search, so no to-do field loses it", async () => {
        searchTasksMock.mockResolvedValue({ results: [row({}), MILESTONE], hasMore: false });
        const { result } = renderHook(() => useTodoMentionPool(), { wrapper: wrapper(data()) });
        expect(result.current.searchTasks).toBeTypeOf("function");
        const rows = await result.current.searchTasks!("launch");
        expect(rows.map((c) => c.subtitle)).toEqual(["MKT-9", "MKT-30"]);
        expect(rows[0].projectName).toBe("Marketing");
    });

    it("keeps the chip, link and hover card of a saved other-project task after a reload", async () => {
        lookupMock.mockResolvedValue(row({}));
        const { result } = renderHook(() => useTodoMentionPool(), {
            wrapper: wrapper(data([group("Write #MKT-9 now")])),
        });
        await waitFor(() =>
            expect(resolveTitleMentions("Write #MKT-9 now", result.current)).toHaveLength(1)
        );
        const [m] = resolveTitleMentions("Write #MKT-9 now", result.current);
        expect(m.href).toBe("/workspace/tasks/project/2/task/9");
        expect(m.taskCard).toMatchObject({ projectId: "2", taskId: "9", displayId: "MKT-9" });
    });
});
