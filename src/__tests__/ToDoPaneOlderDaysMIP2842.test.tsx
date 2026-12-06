/**
 * MIP-2842: when the All list asks for older days. It does when it is shown down to the first
 * day below the recent window, also right after another view of the same length.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { VirtuosoMockContext } from "react-virtuoso";
import { describe, expect, it, vi } from "vitest";

import { ToDoPane } from "../features/chat/ToDoPane";
import type { TodoGroupProps } from "../types/chat";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../features/chat/components/todo/TodoGroupCard", () => ({
    TodoGroupCard: ({ group }: { group: TodoGroupProps }) => (
        <div data-testid="day">{group.localDate}</div>
    ),
}));
vi.mock("../features/chat/components/todo/titleMentions", () => ({
    TodoMentionsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("../features/chat/components/todo/ModalManageTodoTags", () => ({
    ModalManageTodoTags: () => null,
}));
vi.mock("../features/chat/components/todo/ModalScheduledTodos", () => ({
    ModalScheduledTodos: () => null,
}));

const day = (groupId: number, localDate: string) =>
    ({
        groupId,
        localDate,
        items: [{ itemId: groupId, categoryId: null, parentItemId: null, isCompleted: false }],
    }) as unknown as TodoGroupProps;

const recent = (count: number) =>
    Array.from({ length: count }, (_, i) =>
        day(i + 1, new Date(Date.UTC(2026, 10, 30 - i)).toISOString().slice(0, 10))
    );

const pane = (groups: TodoGroupProps[], incompleteTab: boolean, loadOlder: () => void) => {
    const props = {
        useCM: {
            isSubChatVisible: false,
            showOnlyInCompleteTodos: incompleteTab,
            setShowOnlyInCompleteTodos: vi.fn(),
        },
        useTG: {
            groups,
            categories: [],
            schedules: [],
            incompleteCount: groups.length,
            reminderByItemId: new Map(),
            hasOlder: true,
            olderItemCount: 5,
            loadedFrom: "2026-10-01",
            loadOlder,
            ensureLoadedFrom: vi.fn(),
            ensureAll: vi.fn(),
        },
        myself: {},
        useTEM: {},
        useUISM: {},
        setMyself: vi.fn(),
        socket: null,
    };
    return (
        <VirtuosoMockContext.Provider value={{ viewportHeight: 1000, itemHeight: 100 }}>
            <CssVarsProvider>
                <ToDoPane {...(props as unknown as React.ComponentProps<typeof ToDoPane>)} />
            </CssVarsProvider>
        </VirtuosoMockContext.Provider>
    );
};

describe("older days in the All list", () => {
    it("are read for a short list chosen after the Incomplete one", () => {
        const loadOlder = vi.fn();
        const { rerender } = render(pane(recent(2), true, loadOlder));
        expect(loadOlder).not.toHaveBeenCalled();

        rerender(pane(recent(2), false, loadOlder));
        expect(loadOlder).toHaveBeenCalled();
    });

    it("are read as soon as an old open day below the gap is shown", () => {
        const loadOlder = vi.fn();
        render(pane([...recent(3), day(99, "2026-03-01")], false, loadOlder));

        expect(loadOlder).toHaveBeenCalled();
    });

    it("are not read while the gap is far below what is shown", () => {
        const loadOlder = vi.fn();
        render(pane([...recent(30), day(99, "2026-03-01")], false, loadOlder));

        expect(loadOlder).not.toHaveBeenCalled();
    });
});
