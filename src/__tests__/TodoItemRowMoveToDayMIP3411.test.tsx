// TodoItemRow — "Move to a day…" (MIP-3411): where it is offered, and what the calendar does.
//
//   * offered on a top-level to-do, on any day (a to-do already on tomorrow can still go
//     further), and not on a subitem (its day is its parent's);
//   * a surface that does not wire the move up gets no menu item;
//   * the calendar opens on the to-do's own month with the focus on its own day, which is
//     marked and cannot be picked; any other day moves the to-do there and closes it.

import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TodoItemRow } from "../features/chat/components/todo/TodoItemRow";
import { ChatManagementState } from "../hooks/chats/useChatManagement";
import { TeamManagementState } from "../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../hooks/common/useUIStateManagement";
import { UserProps } from "../types/admin";
import { TodoItemProps } from "../types/chat";
import { getLocalTomorrowDate } from "../utils/dateUtils";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));

const DAY = "2026-07-12"; // a Sunday

const makeItem = (overrides: Partial<TodoItemProps> = {}): TodoItemProps => ({
    itemId: 88,
    groupId: 1,
    categoryId: null,
    parentItemId: null,
    title: "ship the fix",
    notes: null,
    isCompleted: false,
    sortOrder: 0,
    tsCreatedAt: "2026-07-12T00:00:00Z",
    tsUpdatedAt: "2026-07-12T00:00:00Z",
    tsCompletedAt: null,
    ...overrides,
});

const renderRow = (
    item: TodoItemProps,
    localDate: string,
    onMoveToDay: ((itemId: number, localDate: string) => void) | undefined
) =>
    render(
        <CssVarsProvider>
            <TodoItemRow
                categories={[]}
                item={item}
                localDate={localDate}
                myself={{} as UserProps}
                setMyself={vi.fn()}
                socket={null}
                useCM={{} as unknown as ChatManagementState}
                useTEM={{} as unknown as TeamManagementState}
                useUISM={{} as unknown as UIStateManagementState}
                onAddSubitem={vi.fn()}
                onCategoryChange={vi.fn()}
                onCategoryCreate={vi.fn()}
                onDelete={vi.fn()}
                onMoveToDay={onMoveToDay}
                onMoveToTomorrow={vi.fn()}
                onNotesCommit={vi.fn()}
                onTitleCommit={vi.fn()}
                onToggleComplete={vi.fn()}
            />
        </CssVarsProvider>
    );

const openMenu = async () => {
    fireEvent.click(screen.getByLabelText("More options"));
    await screen.findByText("Delete");
};

const openPicker = async (onMove = vi.fn()) => {
    renderRow(makeItem(), DAY, onMove);
    await openMenu();
    fireEvent.click(screen.getByText("Move to a day…"));
    await screen.findByRole("grid");
    return onMove;
};

describe("TodoItemRow — move to a day: the menu row", () => {
    beforeEach(() => vi.clearAllMocks());

    it("offers the row next to Move to tomorrow", async () => {
        renderRow(makeItem(), DAY, vi.fn());
        await openMenu();
        expect(screen.getByText("Move to tomorrow")).toBeTruthy();
        expect(screen.getByText("Move to a day…")).toBeTruthy();
    });

    it("offers it on a to-do that is already on tomorrow", async () => {
        renderRow(makeItem(), getLocalTomorrowDate(), vi.fn());
        await openMenu();
        expect(screen.queryByText("Move to tomorrow")).toBeNull();
        expect(screen.getByText("Move to a day…")).toBeTruthy();
    });

    it("hides it on a subitem", async () => {
        renderRow(makeItem({ parentItemId: 87 }), DAY, vi.fn());
        await openMenu();
        expect(screen.queryByText("Move to a day…")).toBeNull();
    });

    it("hides it where the surface does not wire the move up", async () => {
        renderRow(makeItem(), DAY, undefined);
        await openMenu();
        expect(screen.queryByText("Move to a day…")).toBeNull();
    });
});

describe("TodoItemRow — move to a day: the calendar", () => {
    beforeEach(() => vi.clearAllMocks());

    it("opens on the to-do's own month, with the focus on its own day", async () => {
        await openPicker();
        expect(screen.getByRole("grid", { name: "July 2026" })).toBeTruthy();
        const own = screen.getByRole("gridcell", { name: /July 12, 2026, Current day/ });
        await waitFor(() => expect(document.activeElement).toBe(own));
    });

    it("does not let the current day be picked", async () => {
        const onMove = await openPicker();
        const own = screen.getByRole("gridcell", { name: /July 12, 2026, Current day/ });
        expect(own.getAttribute("aria-disabled")).toBe("true");
        fireEvent.click(own);
        expect(onMove).not.toHaveBeenCalled();
        // Still open: nothing was picked.
        expect(screen.getByRole("grid")).toBeTruthy();
    });

    it("moves the to-do to the picked day and closes", async () => {
        const onMove = await openPicker();
        fireEvent.click(screen.getByRole("gridcell", { name: /July 15, 2026/ }));
        expect(onMove).toHaveBeenCalledTimes(1);
        expect(onMove).toHaveBeenCalledWith(88, "2026-07-15");
        await waitFor(() => expect(screen.queryByRole("grid")).toBeNull());
    });

    it("moves with the keyboard: arrows to a day, Enter picks it", async () => {
        const onMove = await openPicker();
        const own = screen.getByRole("gridcell", { name: /July 12, 2026, Current day/ });
        await waitFor(() => expect(document.activeElement).toBe(own));
        fireEvent.keyDown(own, { key: "ArrowDown" }); // a week later
        const next = screen.getByRole("gridcell", { name: /July 19, 2026/ });
        await waitFor(() => expect(document.activeElement).toBe(next));
        fireEvent.keyDown(next, { key: "Enter" });
        expect(onMove).toHaveBeenCalledWith(88, "2026-07-19");
    });

    it("can pick a day in another month and a day in the past", async () => {
        const onMove = await openPicker();
        fireEvent.click(screen.getByLabelText("Previous month"));
        expect(screen.getByRole("grid", { name: "June 2026" })).toBeTruthy();
        fireEvent.click(screen.getByRole("gridcell", { name: /June 3, 2026/ }));
        expect(onMove).toHaveBeenCalledWith(88, "2026-06-03");
    });

    it("closes on Escape without moving", async () => {
        const onMove = await openPicker();
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("grid")).toBeNull());
        expect(onMove).not.toHaveBeenCalled();
    });
});
