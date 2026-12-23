/**
 * MIP-3412: every day after today is folded behind one "Upcoming" row, so today's to-do is the
 * first day card in view. Covers fold, unfold, remembering, what the filters do inside it, and
 * each way into a folded day: Start tomorrow, Move to tomorrow, the reveal request other code
 * sends, a link, and the dialog's focus prop.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { VirtuosoMockContext } from "react-virtuoso";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToDoPane } from "../features/chat/ToDoPane";
import { buildTodoRows, requestTodoDayReveal } from "../features/chat/utils/todoUpcoming";
import type { TodoGroupProps } from "../types/chat";
import { getLocalCurrentDate, getLocalTomorrowDate } from "../utils/dateUtils";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../features/chat/components/todo/TodoGroupCard", () => ({
    TodoGroupCard: ({
        group,
        flash,
        highlightItemId,
        onMoveToTomorrow,
    }: {
        group: TodoGroupProps;
        flash?: boolean;
        highlightItemId?: number;
        onMoveToTomorrow?: (itemId: number) => void;
    }) => (
        <div
            data-flash={flash ? "yes" : "no"}
            data-highlight={highlightItemId ?? ""}
            data-testid="day"
        >
            {group.localDate}
            <button type="button" onClick={() => onMoveToTomorrow?.(group.items[0]?.itemId ?? 0)}>
                move {group.localDate}
            </button>
        </div>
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

const inDays = (n: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const pad = (x: number) => String(x).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const day = (
    groupId: number,
    localDate: string,
    items: number,
    categoryId: number | null = null
) =>
    ({
        groupId,
        localDate,
        items: Array.from({ length: items }, (_, i) => ({
            itemId: groupId * 10 + i,
            categoryId,
            parentItemId: null,
            isCompleted: false,
        })),
    }) as unknown as TodoGroupProps;

// The server's order: newest day first. Three future days (5 to-dos), today, one past day.
const GROUPS = () => [
    day(5, inDays(9), 1),
    day(4, inDays(3), 3),
    day(3, getLocalTomorrowDate(), 1),
    day(2, getLocalCurrentDate(), 2),
    day(1, inDays(-2), 1),
];

const renderPane = (
    groups: TodoGroupProps[],
    extra: { addItem?: ReturnType<typeof vi.fn>; moveItem?: ReturnType<typeof vi.fn> } = {},
    paneProps: Record<string, unknown> = {}
) => {
    const props = {
        useCM: {
            isSubChatVisible: false,
            showOnlyInCompleteTodos: false,
            setShowOnlyInCompleteTodos: vi.fn(),
        },
        useTG: {
            groups,
            categories: [],
            schedules: [],
            incompleteCount: 1,
            reminderByItemId: new Map(),
            addItem: extra.addItem ?? vi.fn().mockResolvedValue(undefined),
            moveItem: extra.moveItem ?? vi.fn().mockResolvedValue(true),
        },
        myself: {},
        useTEM: {},
        useUISM: {},
        setMyself: vi.fn(),
        socket: null,
        ...paneProps,
    };
    const tree = (g: TodoGroupProps[]) => (
        <VirtuosoMockContext.Provider value={{ viewportHeight: 2000, itemHeight: 100 }}>
            <CssVarsProvider>
                <ToDoPane
                    {...({
                        ...props,
                        useTG: { ...props.useTG, groups: g },
                    } as unknown as React.ComponentProps<typeof ToDoPane>)}
                />
            </CssVarsProvider>
        </VirtuosoMockContext.Provider>
    );
    const view = render(tree(groups));
    return { ...view, rerenderGroups: (g: TodoGroupProps[]) => view.rerender(tree(g)) };
};

const shownDays = () => screen.queryAllByTestId("day").map((n) => n.firstChild?.textContent);
const upcomingRow = () => screen.queryByRole("button", { expanded: false, name: /^Upcoming/ });
const anyUpcomingRow = () => screen.queryByRole("button", { name: /^Upcoming/ });

beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
});
afterEach(cleanup);

describe("buildTodoRows", () => {
    const today = getLocalCurrentDate();

    it("puts one row where the first future day was and keeps today first among the days", () => {
        const rows = buildTodoRows(GROUPS(), today, false);
        expect(rows.map((r) => r.kind)).toEqual(["upcoming", "day", "day"]);
        expect(rows[0]).toMatchObject({ days: 3, todos: 5 });
    });

    it("lists the future days after the row when open, in their own order", () => {
        const rows = buildTodoRows(GROUPS(), today, true);
        expect(rows.map((r) => (r.kind === "day" ? r.group.localDate : "row"))).toEqual([
            "row",
            inDays(9),
            inDays(3),
            getLocalTomorrowDate(),
            today,
            inDays(-2),
        ]);
    });

    it("has no row when no future day has a to-do", () => {
        const rows = buildTodoRows([day(3, inDays(2), 0), day(2, today, 1)], today, false);
        expect(rows.map((r) => r.kind)).toEqual(["day"]);
    });
});

describe("the Upcoming fold in the pane", () => {
    it("starts folded: today and past days, one Upcoming row, no future day card", () => {
        renderPane(GROUPS());

        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-2)]);
        const row = upcomingRow();
        expect(row).not.toBeNull();
        expect(row?.getAttribute("aria-label")).toBe("Upcoming · 3 days · 5 to-dos");
        expect(row?.getAttribute("aria-expanded")).toBe("false");
    });

    it("opens in place on a click and folds again on the next", () => {
        renderPane(GROUPS());

        fireEvent.click(upcomingRow() as HTMLElement);
        expect(shownDays()).toEqual([
            inDays(9),
            inDays(3),
            getLocalTomorrowDate(),
            getLocalCurrentDate(),
            inDays(-2),
        ]);
        expect(anyUpcomingRow()?.getAttribute("aria-expanded")).toBe("true");

        fireEvent.click(anyUpcomingRow() as HTMLElement);
        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-2)]);
        expect(anyUpcomingRow()?.getAttribute("aria-expanded")).toBe("false");
    });

    it("keeps the choice on this device: a new mount opens as it was left, and folds again when told", () => {
        const first = renderPane(GROUPS());
        fireEvent.click(upcomingRow() as HTMLElement);
        first.unmount();

        const second = renderPane(GROUPS());
        expect(shownDays()).toContain(getLocalTomorrowDate());
        fireEvent.click(anyUpcomingRow() as HTMLElement);
        second.unmount();

        renderPane(GROUPS());
        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-2)]);
    });

    it("counts only what the Incomplete view shows, and leaves the header totals alone", () => {
        const groups = GROUPS();
        // The farthest day is all completed, so the Incomplete view drops it.
        (groups[0].items[0] as { isCompleted: boolean }).isCompleted = true;
        renderPane(
            groups,
            {},
            {
                useCM: {
                    isSubChatVisible: false,
                    showOnlyInCompleteTodos: true,
                    setShowOnlyInCompleteTodos: vi.fn(),
                },
            }
        );
        expect(anyUpcomingRow()?.getAttribute("aria-label")).toBe("Upcoming · 2 days · 4 to-dos");
        // The header counts come from the hook, not from what is folded.
        expect(screen.getByText(/^All \(/)).toBeTruthy();
    });

    it("applies the tag filter inside Upcoming: days with no match are not counted", () => {
        const groups = [
            day(4, inDays(3), 2, 7),
            day(3, getLocalTomorrowDate(), 1, null),
            day(2, getLocalCurrentDate(), 1, 7),
        ];
        window.localStorage.setItem("genos-todo-tag-filter:v1", JSON.stringify([7]));
        renderPane(
            groups,
            {},
            {
                useTG: {
                    groups,
                    categories: [{ categoryId: 7, name: "Work" }],
                    schedules: [],
                    incompleteCount: 1,
                    reminderByItemId: new Map(),
                    addItem: vi.fn(),
                    moveItem: vi.fn(),
                },
            }
        );
        expect(anyUpcomingRow()?.getAttribute("aria-label")).toBe("Upcoming · 1 day · 2 to-dos");
    });

    it("shows no row when there is no future day, and leaves today alone", () => {
        renderPane([day(2, getLocalCurrentDate(), 1), day(1, inDays(-1), 1)]);

        expect(anyUpcomingRow()).toBeNull();
        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-1)]);
    });
});

describe("every way into a folded day opens it", () => {
    it("Move to tomorrow opens Upcoming and rings tomorrow", async () => {
        const moveItem = vi.fn().mockResolvedValue(true);
        const { rerenderGroups } = renderPane(
            [day(2, getLocalCurrentDate(), 2), day(1, inDays(-1), 1)],
            { moveItem }
        );
        expect(anyUpcomingRow()).toBeNull();

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: `move ${getLocalCurrentDate()}` }));
        });
        expect(moveItem).toHaveBeenCalledWith(20, getLocalTomorrowDate());

        // The list gets the new day when the move lands.
        await act(async () => {
            rerenderGroups([
                day(3, getLocalTomorrowDate(), 1),
                day(2, getLocalCurrentDate(), 1),
                day(1, inDays(-1), 1),
            ]);
        });
        expect(shownDays()).toContain(getLocalTomorrowDate());
        const tomorrowCard = screen
            .getAllByTestId("day")
            .find((n) => n.firstChild?.textContent === getLocalTomorrowDate());
        expect(tomorrowCard?.getAttribute("data-flash")).toBe("yes");
        // A reveal is for now: it is not kept.
        expect(window.localStorage.getItem("genos-todo-upcoming-open:v1")).toBeNull();
    });

    it("a failed move does not open anything", async () => {
        renderPane(GROUPS(), { moveItem: vi.fn().mockResolvedValue(false) });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: `move ${getLocalCurrentDate()}` }));
        });
        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-2)]);
    });

    it("Start tomorrow opens Upcoming on the new day", async () => {
        const addItem = vi.fn().mockResolvedValue(undefined);
        const { rerenderGroups } = renderPane([day(2, getLocalCurrentDate(), 1)], { addItem });

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Start tomorrow" }));
        });
        expect(addItem).toHaveBeenCalledWith(
            expect.objectContaining({ localDate: getLocalTomorrowDate() })
        );
        await act(async () => {
            rerenderGroups([day(3, getLocalTomorrowDate(), 1), day(2, getLocalCurrentDate(), 1)]);
        });
        expect(shownDays()).toEqual([getLocalTomorrowDate(), getLocalCurrentDate()]);
    });

    it("the reveal request other code sends opens a folded day and rings it", async () => {
        renderPane(GROUPS());
        expect(shownDays()).not.toContain(inDays(3));

        await act(async () => {
            requestTodoDayReveal(inDays(3));
        });
        expect(shownDays()).toContain(inDays(3));
        const card = screen
            .getAllByTestId("day")
            .find((n) => n.firstChild?.textContent === inDays(3));
        expect(card?.getAttribute("data-flash")).toBe("yes");
    });

    it("the reveal request waits for a day that is not in the list yet", async () => {
        const { rerenderGroups } = renderPane([day(2, getLocalCurrentDate(), 1)]);
        await act(async () => {
            requestTodoDayReveal(inDays(4));
        });
        await act(async () => {
            rerenderGroups([day(3, inDays(4), 1), day(2, getLocalCurrentDate(), 1)]);
        });
        expect(shownDays()).toContain(inDays(4));
    });

    it("a reveal of today or a past day opens nothing", async () => {
        renderPane(GROUPS());
        await act(async () => {
            requestTodoDayReveal(getLocalCurrentDate());
        });
        expect(shownDays()).toEqual([getLocalCurrentDate(), inDays(-2)]);
        expect(anyUpcomingRow()?.getAttribute("aria-expanded")).toBe("false");
    });

    it("a link to a to-do on a future day (openTodoPane) opens Upcoming and highlights it", async () => {
        renderPane(GROUPS());
        await act(async () => {
            window.dispatchEvent(
                new CustomEvent("openTodoPane", { detail: { itemId: 40, localDate: inDays(3) } })
            );
            await new Promise<void>((r) => setTimeout(r, 5));
        });
        const card = screen
            .getAllByTestId("day")
            .find((n) => n.firstChild?.textContent === inDays(3));
        expect(card?.getAttribute("data-highlight")).toBe("40");
    });

    it("a link whose date is stale opens Upcoming once the day that holds the to-do loads", async () => {
        const { rerenderGroups } = renderPane([day(2, getLocalCurrentDate(), 1)]);
        await act(async () => {
            // The link says yesterday; the to-do (item 40) has since moved three days out.
            window.dispatchEvent(
                new CustomEvent("openTodoPane", { detail: { itemId: 40, localDate: inDays(-1) } })
            );
            await new Promise<void>((r) => setTimeout(r, 5));
        });
        expect(anyUpcomingRow()).toBeNull();
        await act(async () => {
            rerenderGroups([day(4, inDays(3), 1), day(2, getLocalCurrentDate(), 1)]);
        });
        expect(shownDays()).toContain(inDays(3));
    });

    it("a start that adds no day leaves Upcoming folded", async () => {
        renderPane(GROUPS().slice(3), { addItem: vi.fn().mockResolvedValue(undefined) });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Start tomorrow" }));
            await new Promise<void>((r) => setTimeout(r, 5));
        });
        expect(anyUpcomingRow()).toBeNull();
    });

    it("a link found on a cold load (session handover) opens Upcoming", () => {
        window.sessionStorage.setItem(
            "todoDeepLinkTarget",
            JSON.stringify({ itemId: 50, localDate: inDays(9) })
        );
        renderPane(GROUPS());
        expect(shownDays()).toContain(inDays(9));
    });

    it("the dialog's focusTarget prop opens Upcoming too", () => {
        renderPane(GROUPS(), {}, { hostedInModal: true, focusTarget: { localDate: inDays(3) } });
        expect(shownDays()).toContain(inDays(3));
    });

    it("a link to today leaves Upcoming folded", async () => {
        renderPane(GROUPS());
        await act(async () => {
            window.dispatchEvent(
                new CustomEvent("openTodoPane", {
                    detail: { itemId: 20, localDate: getLocalCurrentDate() },
                })
            );
            await new Promise<void>((r) => setTimeout(r, 5));
        });
        expect(anyUpcomingRow()?.getAttribute("aria-expanded")).toBe("false");
    });

    it("folding after a link folds it for good (the link does not reopen it)", async () => {
        renderPane(GROUPS());
        await act(async () => {
            window.dispatchEvent(
                new CustomEvent("openTodoPane", { detail: { itemId: 40, localDate: inDays(3) } })
            );
            await new Promise<void>((r) => setTimeout(r, 5));
        });
        const row = anyUpcomingRow() as HTMLElement;
        expect(within(row).getByText("Upcoming")).toBeTruthy();
        fireEvent.click(row);
        expect(shownDays()).not.toContain(inDays(3));
    });
});
