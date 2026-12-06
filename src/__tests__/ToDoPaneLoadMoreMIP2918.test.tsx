/**
 * MIP-2918: older completed to-dos come with a "Load more" button at the end of the All list,
 * never by scrolling, and the counts include what is not loaded.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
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

const item = (itemId: number, isCompleted: boolean) => ({
    itemId,
    categoryId: null,
    parentItemId: null,
    isCompleted,
});
const groups = [
    { groupId: 1, localDate: "2026-11-30", items: [item(1, false), item(2, true)] },
] as unknown as TodoGroupProps[];

const pane = (over: {
    incompleteTab?: boolean;
    hasOlder?: boolean;
    loadMore?: () => Promise<void>;
    groups?: TodoGroupProps[];
}) => {
    const props = {
        useCM: {
            isSubChatVisible: false,
            showOnlyInCompleteTodos: over.incompleteTab ?? false,
            setShowOnlyInCompleteTodos: vi.fn(),
        },
        useTG: {
            groups: over.groups ?? groups,
            categories: [],
            schedules: [],
            incompleteCount: 1,
            reminderByItemId: new Map(),
            hasOlder: over.hasOlder ?? true,
            olderItemCount: 5,
            loadMore: over.loadMore ?? vi.fn(async () => {}),
            revealTodo: vi.fn(),
        },
        myself: {},
        useTEM: {},
        useUISM: {},
        setMyself: vi.fn(),
        socket: null,
    };
    return render(
        <VirtuosoMockContext.Provider value={{ viewportHeight: 1000, itemHeight: 100 }}>
            <CssVarsProvider>
                <ToDoPane {...(props as unknown as React.ComponentProps<typeof ToDoPane>)} />
            </CssVarsProvider>
        </VirtuosoMockContext.Provider>
    );
};
const button = () => screen.queryByRole("button", { name: "Load more" });

describe("Load more", () => {
    it("loads only when pressed", () => {
        const loadMore = vi.fn(async () => {});
        pane({ loadMore });
        expect(loadMore).not.toHaveBeenCalled();
        fireEvent.click(button()!);
        expect(loadMore).toHaveBeenCalledTimes(1);
    });

    it("counts what is not loaded", () => {
        pane({});
        // 2 loaded + 5 held back, 1 of them open.
        expect(screen.getByText("6 of 7 items completed")).toBeTruthy();
    });

    it("is gone when nothing older is left", () => {
        pane({ hasOlder: false });
        expect(button()).toBeNull();
    });

    it("is not offered on Incomplete", () => {
        pane({ incompleteTab: true });
        expect(button()).toBeNull();
    });

    it("is offered when the list itself is empty", () => {
        pane({ groups: [] });
        expect(button()).toBeTruthy();
    });
});
