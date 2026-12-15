/**
 * useTodoGroups — completing a PARENT cascades completion to its
 * still-open children (ToDoPane request): closing a parent should never
 * leave open subitems behind. A todo's done-state follows its parent; we
 * don't hold a parent open on account of its children, and we don't
 * propagate upward from children. The cascade fires only on completion —
 * re-opening a parent leaves children as they are.
 */
import { createElement } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../../components/ui/feedback/Toast";
import { __resetToasts } from "../../components/ui/feedback/toastStore";
import { TODO_CHANGED_EVENT } from "../../features/agentQA/todoWriteTools";
import { loadTodoGroups } from "../../features/chat/components/todo/services/loadTodoGroups";
import {
    createTodoCategory,
    loadTodoCategories,
    updateTodoCategory,
} from "../../features/chat/components/todo/services/todoCategories";
import {
    createTodoItem,
    deleteTodoItem,
    updateTodoItem,
} from "../../features/chat/components/todo/services/todoItems";
import {
    cancelTodoReminder,
    loadTodoReminders,
} from "../../features/chat/components/todo/services/todoReminders";
import {
    claimTodoScheduleDay,
    createTodoSchedule,
    loadTodoSchedules,
    releaseTodoScheduleDay,
    updateTodoSchedule,
} from "../../features/chat/components/todo/services/todoSchedules";
import { __resetUndoables, flushUndoables } from "../../hooks/common/useUndoableAction";
import { useTodoGroups } from "../../hooks/useTodoGroups";
import { enFull as en } from "../../i18n/locales/en/full";
import { UserProps } from "../../types/admin";
import {
    TodoCategoryProps,
    TodoGroupProps,
    TodoItemProps,
    TodoScheduleProps,
} from "../../types/chat";
import { getLocalCurrentDate } from "../../utils/dateUtils";

vi.mock("../../features/chat/components/todo/services/loadTodoGroups", () => ({
    loadTodoGroups: vi.fn(),
}));
vi.mock("../../features/chat/components/todo/services/todoItems", () => ({
    createTodoItem: vi.fn(),
    updateTodoItem: vi.fn(),
    deleteTodoItem: vi.fn(),
    deleteTodoItemOnExit: vi.fn(),
}));
vi.mock("../../features/chat/components/todo/services/todoCategories", () => ({
    loadTodoCategories: vi.fn().mockResolvedValue([]),
    createTodoCategory: vi.fn(),
    updateTodoCategory: vi.fn(),
    deleteTodoCategory: vi.fn(),
}));
vi.mock("../../features/chat/components/todo/services/todoSchedules", () => ({
    loadTodoSchedules: vi.fn().mockResolvedValue([]),
    createTodoSchedule: vi.fn(),
    updateTodoSchedule: vi.fn(),
    deleteTodoSchedule: vi.fn(),
    claimTodoScheduleDay: vi.fn(),
    releaseTodoScheduleDay: vi.fn(),
}));
vi.mock("../../features/chat/components/todo/services/todoReminders", () => ({
    loadTodoReminders: vi.fn().mockResolvedValue([]),
    setTodoReminder: vi.fn(),
    cancelTodoReminder: vi.fn(),
}));
vi.mock("../../db/services/todo.service", () => ({
    TodoService: class {
        async getGroupsByUser() {
            return [];
        }
        async cacheGroups() {}
        async deleteGroup() {}
    },
}));

const createTodoCategoryMock = createTodoCategory as unknown as ReturnType<typeof vi.fn>;
const loadTodoCategoriesMock = loadTodoCategories as unknown as ReturnType<typeof vi.fn>;
const updateTodoCategoryMock = updateTodoCategory as unknown as ReturnType<typeof vi.fn>;
const loadTodoGroupsMock = loadTodoGroups as unknown as ReturnType<typeof vi.fn>;
const updateTodoItemMock = updateTodoItem as unknown as ReturnType<typeof vi.fn>;
const createTodoItemMock = createTodoItem as unknown as ReturnType<typeof vi.fn>;
const createTodoScheduleMock = createTodoSchedule as unknown as ReturnType<typeof vi.fn>;
const loadTodoSchedulesMock = loadTodoSchedules as unknown as ReturnType<typeof vi.fn>;
const updateTodoScheduleMock = updateTodoSchedule as unknown as ReturnType<typeof vi.fn>;
const claimDayMock = claimTodoScheduleDay as unknown as ReturnType<typeof vi.fn>;
const releaseDayMock = releaseTodoScheduleDay as unknown as ReturnType<typeof vi.fn>;
const deleteTodoItemMock = deleteTodoItem as unknown as ReturnType<typeof vi.fn>;
const loadTodoRemindersMock = loadTodoReminders as unknown as ReturnType<typeof vi.fn>;
const cancelTodoReminderMock = cancelTodoReminder as unknown as ReturnType<typeof vi.fn>;

const myself = {
    userId: "u1",
    teamId: "t1",
    userName: "Me",
    userEmail: "me@example.com",
} as UserProps;

const mkItem = (
    itemId: number,
    parentItemId: number | null,
    isCompleted = false
): TodoItemProps => ({
    itemId,
    groupId: 100,
    categoryId: null,
    parentItemId,
    title: `Item ${itemId}`,
    notes: null,
    isCompleted,
    sortOrder: itemId,
    tsCreatedAt: "2026-01-01T00:00:00Z",
    tsUpdatedAt: "2026-01-01T00:00:00Z",
    tsCompletedAt: null,
});

// parent(1) -> children 2,3 ; plus an unrelated top-level item 4.
const seedGroup = (childrenCompleted = false): TodoGroupProps => ({
    groupId: 100,
    localDate: "2026-07-08",
    isCompleted: false,
    items: [
        mkItem(1, null, childrenCompleted),
        mkItem(2, 1, childrenCompleted),
        mkItem(3, 1, childrenCompleted),
        mkItem(4, null, false),
    ],
    tsCreatedAt: "2026-01-01T00:00:00Z",
    tsUpdatedAt: "2026-01-01T00:00:00Z",
});

const parentOf = (itemId: number): number | null => (itemId === 2 || itemId === 3 ? 1 : null);

// updateTodoItem echoes the patched row back (what the real service returns).
const echoUpdate = () =>
    updateTodoItemMock.mockImplementation(async (_t: unknown, itemId: number, patch: object) => ({
        ...mkItem(itemId, parentOf(itemId)),
        ...patch,
    }));

const flush = () =>
    act(async () => {
        await new Promise((r) => setTimeout(r, 0));
    });

const completionById = (items: TodoItemProps[]): Record<number, boolean> =>
    Object.fromEntries(items.map((i) => [i.itemId, i.isCompleted]));

afterEach(() => {
    __resetUndoables();
    __resetToasts();
    vi.clearAllMocks();
});

// Deleting a to-do is an Undo toast (MIP-1300): the DELETE is sent when the window ends.
// `windowEnds` is "the window ended" without waiting 8 s.
const renderToasts = () => render(createElement(CssVarsProvider, null, createElement(ToastHost)));
const LABELS = { message: "To-do deleted", errorMessage: "Couldn't delete" };
const deleteItem = (
    result: { current: { removeItem: (id: number, l: typeof LABELS) => void } },
    id: number
) => act(() => result.current.removeItem(id, LABELS));
const windowEnds = () => act(async () => flushUndoables("navigate"));

describe("useTodoGroups — identity guard", () => {
    // Regression: since the App-root lift the hook can mount before
    // `myself` resolves; an unguarded load hit /todo/groups/?team_id=
    // and 500'd on the server's UUID validation.
    it("does not fetch (load or refresh) while myself is empty", async () => {
        const empty = { userId: "", teamId: "", userName: "", userEmail: "" } as UserProps;
        const { result } = renderHook(() => useTodoGroups(empty, "token"));
        await flush();
        expect(loadTodoGroupsMock).not.toHaveBeenCalled();
        await act(async () => {
            await result.current.refresh();
        });
        expect(loadTodoGroupsMock).not.toHaveBeenCalled();
    });

    it("fetches once myself carries user + team ids", async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        expect(loadTodoGroupsMock).toHaveBeenCalledTimes(1);
    });
});

describe("useTodoGroups — external invalidator", () => {
    // The agent's to-do writes (Spotlight and the thread/note ask) announce
    // themselves with the `todoChanged` window event; the pane has no other
    // way to learn of them.
    it("re-reads the groups when `todoChanged` is dispatched", async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        expect(loadTodoGroupsMock).toHaveBeenCalledTimes(1);

        await act(async () => {
            window.dispatchEvent(new CustomEvent("todoChanged"));
            await new Promise((r) => setTimeout(r, 0));
        });
        expect(loadTodoGroupsMock).toHaveBeenCalledTimes(2);
    });
});

describe("useTodoGroups — parent completion cascades to children", () => {
    it("closing a parent closes its still-open children (and only those)", async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        echoUpdate();
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        await act(async () => {
            await result.current.patchItem(1, { isCompleted: true });
        });
        await flush();

        // Parent + both children persisted as completed; unrelated item 4 not touched.
        const completedPatched = updateTodoItemMock.mock.calls
            .filter((c) => (c[2] as { isCompleted?: boolean }).isCompleted === true)
            .map((c) => c[1] as number)
            .sort();
        expect(completedPatched).toEqual([1, 2, 3]);
        expect(updateTodoItemMock.mock.calls.some((c) => c[1] === 4)).toBe(false);

        const byId = completionById(result.current.groups[0].items);
        expect(byId[1]).toBe(true);
        expect(byId[2]).toBe(true);
        expect(byId[3]).toBe(true);
        expect(byId[4]).toBe(false);
        expect(result.current.incompleteCount).toBe(1); // only item 4 remains open
    });

    it("completing a child does NOT propagate up to the parent or across siblings", async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        echoUpdate();
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        await act(async () => {
            await result.current.patchItem(2, { isCompleted: true });
        });
        await flush();

        expect(updateTodoItemMock).toHaveBeenCalledTimes(1);
        expect(updateTodoItemMock.mock.calls[0][1]).toBe(2);
        const byId = completionById(result.current.groups[0].items);
        expect(byId[1]).toBe(false); // parent stays open
        expect(byId[3]).toBe(false); // sibling stays open
    });

    it("re-opening a parent leaves its children completed (cascade is close-only)", async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup(true)]); // parent + children all done
        echoUpdate();
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        await act(async () => {
            await result.current.patchItem(1, { isCompleted: false });
        });
        await flush();

        expect(updateTodoItemMock).toHaveBeenCalledTimes(1);
        expect(updateTodoItemMock.mock.calls[0][1]).toBe(1);
        const byId = completionById(result.current.groups[0].items);
        expect(byId[1]).toBe(false); // parent re-opened
        expect(byId[2]).toBe(true); // children untouched
        expect(byId[3]).toBe(true);
    });
});

describe("useTodoGroups — reminders follow the to-do they are about", () => {
    /**
     * Reminders live in THIS hook rather than a store of their own because
     * completing a to-do cancels its reminder server-side. Split across two
     * owners, a ticked-off row would go on promising a nudge that will never
     * arrive — so the local map has to move with the completion, and move
     * back if the completion didn't land.
     */
    const reminder = {
        id: "r-1",
        itemId: 2,
        remindAt: "2099-01-01T09:00:00Z",
        tsCreated: "2026-01-01T00:00:00Z",
    };

    const bootWithReminder = async () => {
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        loadTodoRemindersMock.mockResolvedValue([reminder]);
        const hook = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        return hook;
    };

    it("loads the pending set on boot — nothing else announces reminders", async () => {
        const { result } = await bootWithReminder();
        expect(result.current.reminderByItemId.get(2)).toEqual(reminder);
    });

    it("keeps what it had when the read FAILS (undefined ≠ none)", async () => {
        const { result } = await bootWithReminder();
        loadTodoRemindersMock.mockResolvedValue(undefined);
        await act(async () => {
            await result.current.refreshReminders();
        });
        expect(result.current.reminderByItemId.get(2)).toEqual(reminder);
    });

    it("drops the reminder when the to-do is completed (the server cancels it)", async () => {
        echoUpdate();
        const { result } = await bootWithReminder();
        await act(async () => {
            await result.current.patchItem(2, { isCompleted: true });
        });
        expect(result.current.reminderByItemId.has(2)).toBe(false);
    });

    it("keeps it on any other patch — renaming a to-do cancels nothing", async () => {
        echoUpdate();
        const { result } = await bootWithReminder();
        await act(async () => {
            await result.current.patchItem(2, { title: "renamed" });
        });
        expect(result.current.reminderByItemId.get(2)).toEqual(reminder);
    });

    it("puts it back when the completion PATCH never landed", async () => {
        // No server-side cancellation happened, so a dropped local copy
        // would be a reminder the user still has and can no longer see.
        updateTodoItemMock.mockResolvedValue(undefined);
        const { result } = await bootWithReminder();
        await act(async () => {
            await result.current.patchItem(2, { isCompleted: true });
        });
        expect(result.current.reminderByItemId.get(2)).toEqual(reminder);
    });

    it("drops it when the row is deleted, so its sweep can't re-arm forever", async () => {
        deleteTodoItemMock.mockResolvedValue(true);
        const { result } = await bootWithReminder();
        deleteItem(result, 2);
        await windowEnds();
        expect(result.current.reminderByItemId.has(2)).toBe(false);
    });

    it("drops a deleted parent's children and their reminders with it (MIP-1304)", async () => {
        deleteTodoItemMock.mockResolvedValue(true);
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        loadTodoRemindersMock.mockResolvedValue([reminder, { ...reminder, id: "r-3", itemId: 3 }]);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        expect(result.current.reminderByItemId.size).toBe(2);

        deleteItem(result, 1);
        await windowEnds();

        // Parent 1 and its sub-items 2 and 3 are gone; the unrelated item 4 stays.
        expect(result.current.groups[0].items.map((i) => i.itemId)).toEqual([4]);
        expect(result.current.reminderByItemId.size).toBe(0);
        expect(deleteTodoItemMock).toHaveBeenCalledTimes(1);
        expect(deleteTodoItemMock.mock.calls[0][1]).toBe(1);
    });

    it("a refused delete brings back the rows and every reminder it dropped (MIP-1304)", async () => {
        deleteTodoItemMock.mockResolvedValue(false);
        const reminders = [reminder, { ...reminder, id: "r-3", itemId: 3 }];
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        loadTodoRemindersMock.mockResolvedValue(reminders);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        deleteItem(result, 1);
        await windowEnds();

        expect(result.current.groups[0].items.map((i) => i.itemId)).toEqual([1, 2, 3, 4]);
        expect([...result.current.reminderByItemId.keys()].sort()).toEqual([2, 3]);
    });

    it("deleting one sub-item leaves its parent and siblings (MIP-1304)", async () => {
        deleteTodoItemMock.mockResolvedValue(true);
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        deleteItem(result, 2);
        await windowEnds();
        expect(result.current.groups[0].items.map((i) => i.itemId)).toEqual([1, 3, 4]);
    });

    it("restores the row's reminder when a cancel is refused", async () => {
        cancelTodoReminderMock.mockRejectedValue(new Error("500"));
        const { result } = await bootWithReminder();
        await act(async () => {
            await expect(result.current.cancelItemReminder(2)).rejects.toThrow();
        });
        expect(result.current.reminderByItemId.get(2)).toEqual(reminder);
    });
});

describe("useTodoGroups — scheduled-todo materialization is not duplicated", () => {
    // Regression: a scheduled todo appeared TWICE in the morning. The
    // `lastMaterializedDate` cursor and the title-match set are both only
    // observable after their awaited writes land, so two materialize passes
    // that start before either commits (the midnight timer firing while a
    // token-refresh re-runs the load effect) each created the item. A
    // synchronous in-session claim, taken before any await, closes the gap.
    const mkSchedule = (over: Partial<TodoScheduleProps> = {}): TodoScheduleProps => ({
        scheduleId: 1,
        categoryId: null,
        title: "Daily standup",
        rrule: "RRULE:FREQ=DAILY",
        startDate: "2020-01-01",
        isActive: true,
        lastMaterializedDate: null,
        tsCreatedAt: "2020-01-01T00:00:00Z",
        tsUpdatedAt: "2020-01-01T00:00:00Z",
        ...over,
    });

    it("creates the item once when two materialize passes race", async () => {
        loadTodoGroupsMock.mockResolvedValue([]); // no group for today yet
        loadTodoSchedulesMock.mockResolvedValue([mkSchedule()]);
        // Cursor write echoes the row back (what the real service returns),
        // preserving lastMaterializedDate=null on an isActive-only patch so
        // the second pass still passes the cursor guard and reaches the claim.
        updateTodoScheduleMock.mockImplementation(
            async (_t: unknown, id: number, patch: Partial<TodoScheduleProps>) => ({
                ...mkSchedule({ scheduleId: id }),
                ...patch,
            })
        );
        // The server's claim of the day (MIP-3052): this tab's own guard must stop the second
        // pass before it asks, so the claim is asked for once.
        claimDayMock.mockImplementation(async (_t: unknown, id: number, date: string) => ({
            claimed: true,
            schedule: mkSchedule({ scheduleId: id, lastMaterializedDate: date }),
        }));

        // Hold createTodoItem pending so the load-effect's pass is suspended
        // mid-flight — exactly the window a second pass must not race through.
        let resolveCreate: ((v: TodoItemProps) => void) | undefined;
        createTodoItemMock.mockImplementation(
            () =>
                new Promise<TodoItemProps>((res) => {
                    resolveCreate = res;
                })
        );

        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        // Pass A (load effect) is now suspended inside createTodoItem.
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);

        // Pass B fires while A is still in flight (stands in for the midnight
        // timer / token-refresh re-run). Without the claim it would create a
        // second identical item.
        await act(async () => {
            await result.current.updateSchedule(1, { isActive: true });
        });
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);
        expect(claimDayMock).toHaveBeenCalledTimes(1);

        // Let A finish; still exactly one create.
        await act(async () => {
            resolveCreate?.({
                ...mkItem(999, null),
                groupId: 100,
                title: "Daily standup",
            });
            await flush();
        });
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);
    });
});

// "Move to tomorrow", for the leftovers of a day. The move is the one
// mutation that changes which GROUP an item belongs to, which is why it isn't
// a `patchItem({ localDate })`: `upsertItem` locates the group by the item's
// `groupId`, so upserting a moved item would file it under the target day
// while leaving the original where it was.
describe("useTodoGroups — moving a to-do to another day", () => {
    const TOMORROW = "2026-07-09";

    /** The server's answer to a move: the same row, re-homed. */
    const echoMove = (newGroupId = 200) =>
        updateTodoItemMock.mockImplementation(async (_t: unknown, itemId: number) => ({
            ...mkItem(itemId, parentOf(itemId)),
            groupId: newGroupId,
        }));

    const mounted = async (groups: TodoGroupProps[]) => {
        loadTodoGroupsMock.mockResolvedValue(groups);
        const hook = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        return hook;
    };

    it("sends the target date to the server", async () => {
        echoMove();
        const { result } = await mounted([seedGroup()]);
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);

        await act(async () => {
            await result.current.moveItem(4, TOMORROW);
        });

        expect(updateTodoItemMock).toHaveBeenCalledWith("token", 4, { localDate: TOMORROW });
    });

    it("does not leave the item behind on the day it came from", async () => {
        // The duplication this exists to prevent: the same to-do showing on
        // two days at once. Asserted before the reconciling reload lands, on
        // the locally-computed state — that reload would hide the bug.
        echoMove();
        const { result } = await mounted([seedGroup()]);
        let resolveReload: ((v: unknown) => void) | undefined;
        loadTodoGroupsMock.mockImplementation(
            () => new Promise((r) => (resolveReload = r as (v: unknown) => void))
        );

        act(() => {
            void result.current.moveItem(4, TOMORROW);
        });
        await flush();

        const occurrences = result.current.groups
            .flatMap((g) => g.items)
            .filter((i) => i.itemId === 4);
        expect(occurrences).toHaveLength(1);
        expect(occurrences[0].groupId).toBe(200);
        expect(result.current.groups.find((g) => g.groupId === 100)?.items).not.toContainEqual(
            expect.objectContaining({ itemId: 4 })
        );
        resolveReload?.([seedGroup()]);
    });

    it("stubs a target day that does not exist yet, with the right date", async () => {
        // The common case — the user moves a leftover before tomorrow's group
        // exists. The date has to be the one asked for: labelling the stub
        // "today" is what made a moved to-do flash under the wrong heading.
        echoMove();
        const { result } = await mounted([seedGroup()]);
        let resolveReload: ((v: unknown) => void) | undefined;
        loadTodoGroupsMock.mockImplementation(
            () => new Promise((r) => (resolveReload = r as (v: unknown) => void))
        );

        act(() => {
            void result.current.moveItem(4, TOMORROW);
        });
        await flush();

        const target = result.current.groups.find((g) => g.groupId === 200);
        expect(target?.localDate).toBe(TOMORROW);
        expect(target?.items.map((i) => i.itemId)).toEqual([4]);
        resolveReload?.([seedGroup()]);
    });

    it("takes the subitems along with their parent", async () => {
        // Server-side the children follow the parent, but they are not in the
        // response — only the parent is. Left alone they would keep pointing
        // at the group their parent just left.
        echoMove();
        const { result } = await mounted([seedGroup()]);
        let resolveReload: ((v: unknown) => void) | undefined;
        loadTodoGroupsMock.mockImplementation(
            () => new Promise((r) => (resolveReload = r as (v: unknown) => void))
        );

        act(() => {
            void result.current.moveItem(1, TOMORROW);
        });
        await flush();

        const target = result.current.groups.find((g) => g.groupId === 200);
        expect(target?.items.map((i) => i.itemId).sort()).toEqual([1, 2, 3]);
        const source = result.current.groups.find((g) => g.groupId === 100);
        expect(source?.items.map((i) => i.itemId)).toEqual([4]);
        resolveReload?.([seedGroup()]);
    });

    it("merges into an existing target day instead of adding a second card", async () => {
        echoMove(200);
        const existingTarget: TodoGroupProps = {
            groupId: 200,
            localDate: TOMORROW,
            isCompleted: false,
            items: [{ ...mkItem(9, null), groupId: 200 }],
            tsCreatedAt: "2026-01-01T00:00:00Z",
            tsUpdatedAt: "2026-01-01T00:00:00Z",
        };
        const { result } = await mounted([seedGroup(), existingTarget]);
        let resolveReload: ((v: unknown) => void) | undefined;
        loadTodoGroupsMock.mockImplementation(
            () => new Promise((r) => (resolveReload = r as (v: unknown) => void))
        );

        act(() => {
            void result.current.moveItem(4, TOMORROW);
        });
        await flush();

        expect(result.current.groups.filter((g) => g.localDate === TOMORROW)).toHaveLength(1);
        const target = result.current.groups.find((g) => g.groupId === 200);
        expect(target?.items.map((i) => i.itemId).sort()).toEqual([4, 9]);
        resolveReload?.([seedGroup(), existingTarget]);
    });

    it("changes nothing and reports failure when the server refuses", async () => {
        // No optimistic pass, so a refusal must leave the board exactly as it
        // was — and must not trigger the reconciling reload either.
        updateTodoItemMock.mockResolvedValue(undefined);
        const { result } = await mounted([seedGroup()]);
        loadTodoGroupsMock.mockClear();

        let ok: boolean | undefined;
        await act(async () => {
            ok = await result.current.moveItem(4, TOMORROW);
        });

        expect(ok).toBe(false);
        expect(loadTodoGroupsMock).not.toHaveBeenCalled();
        expect(result.current.groups.find((g) => g.groupId === 100)?.items).toHaveLength(4);
    });

    it("re-reads the groups afterwards so ordering and completion are the server's", async () => {
        echoMove();
        const { result } = await mounted([seedGroup()]);
        const reconciled: TodoGroupProps[] = [
            {
                groupId: 200,
                localDate: TOMORROW,
                isCompleted: false,
                items: [{ ...mkItem(4, null), groupId: 200 }],
                tsCreatedAt: "2026-01-01T00:00:00Z",
                tsUpdatedAt: "2026-01-01T00:00:00Z",
            },
        ];
        loadTodoGroupsMock.mockResolvedValue(reconciled);

        await act(async () => {
            await result.current.moveItem(4, TOMORROW);
        });

        expect(loadTodoGroupsMock).toHaveBeenCalled();
        expect(result.current.groups).toEqual(reconciled);
    });

    it("leaves the source day's remaining items untouched", async () => {
        echoMove();
        const { result } = await mounted([seedGroup()]);
        let resolveReload: ((v: unknown) => void) | undefined;
        loadTodoGroupsMock.mockImplementation(
            () => new Promise((r) => (resolveReload = r as (v: unknown) => void))
        );

        act(() => {
            void result.current.moveItem(1, TOMORROW);
        });
        await flush();

        const source = result.current.groups.find((g) => g.groupId === 100);
        expect(completionById(source?.items ?? [])).toEqual({ 4: false });
        resolveReload?.([seedGroup()]);
    });
});

describe("useTodoGroups — tag colours (MIP-759)", () => {
    // Earlier suites leave their own group / schedule fixtures on these mocks;
    // start from a clean load so only the categories are in play.
    beforeEach(() => {
        loadTodoGroupsMock.mockResolvedValue([]);
        loadTodoSchedulesMock.mockResolvedValue([]);
    });
    afterEach(() => loadTodoCategoriesMock.mockResolvedValue([]));

    const tag = (over: Partial<TodoCategoryProps> = {}): TodoCategoryProps => ({
        categoryId: 7,
        name: "Work",
        color: "#808080",
        textColor: "white",
        sortOrder: 0,
        tsCreatedAt: "2026-01-01T00:00:00Z",
        tsUpdatedAt: "2026-01-01T00:00:00Z",
        ...over,
    });

    it("addCategory sends the chosen colour and keeps the saved tag", async () => {
        const created = tag({ color: "#ff2323", textColor: "white" });
        createTodoCategoryMock.mockResolvedValueOnce(created);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        await act(async () => {
            await result.current.addCategory("Work", { color: "#ff2323", textColor: "white" });
        });

        expect(createTodoCategoryMock).toHaveBeenCalledWith("token", myself, "Work", 0, {
            color: "#ff2323",
            textColor: "white",
        });
        expect(result.current.categories).toEqual([created]);
    });

    it("updateCategory swaps in the saved tag so every chip recolours", async () => {
        loadTodoCategoriesMock.mockResolvedValue([tag()]);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        expect(result.current.categories[0].color).toBe("#808080");

        updateTodoCategoryMock.mockResolvedValueOnce(tag({ color: "#0044c2" }));
        await act(async () => {
            await result.current.updateCategory(7, { color: "#0044c2", textColor: "white" });
        });

        expect(updateTodoCategoryMock).toHaveBeenCalledWith("token", 7, {
            color: "#0044c2",
            textColor: "white",
        });
        expect(result.current.categories[0].color).toBe("#0044c2");
    });

    it("a refused update (rename clash) leaves the tag as it was and resolves undefined", async () => {
        loadTodoCategoriesMock.mockResolvedValue([tag()]);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();

        updateTodoCategoryMock.mockResolvedValueOnce(undefined);
        let saved: unknown = "unset";
        await act(async () => {
            saved = await result.current.updateCategory(7, { name: "Home" });
        });

        expect(saved).toBeUndefined();
        expect(result.current.categories[0].name).toBe("Work");
    });
});

describe("useTodoGroups — delete with Undo (MIP-1300)", () => {
    const reminder = {
        id: "r-1",
        itemId: 2,
        remindAt: "2099-01-01T09:00:00Z",
        tsCreated: "2026-01-01T00:00:00Z",
    };
    const boot = async (groups: TodoGroupProps[] = [seedGroup()]) => {
        loadTodoGroupsMock.mockResolvedValue(groups);
        loadTodoRemindersMock.mockResolvedValue([reminder]);
        const hook = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        return hook;
    };
    const ids = (r: { current: { groups: TodoGroupProps[] } }) =>
        r.current.groups.flatMap((g) => g.items.map((i) => i.itemId));

    it("hides the item (and its children) at once and sends nothing while the toast is up", async () => {
        const { result } = await boot();
        deleteItem(result, 1);
        expect(ids(result)).toEqual([4]);
        expect(deleteTodoItemMock).not.toHaveBeenCalled();
    });

    it("keeps derived values off the hidden rows: todayGroup, incompleteCount, reminders", async () => {
        const today = getLocalCurrentDate();
        const { result } = await boot([{ ...seedGroup(), localDate: today }]);
        expect(result.current.incompleteCount).toBe(4);
        deleteItem(result, 1);
        expect(result.current.incompleteCount).toBe(1);
        expect(result.current.todayGroup?.items.map((i) => i.itemId)).toEqual([4]);
        // Item 2 is a child of the deleted parent: its reminder leaves too.
        expect(result.current.reminderByItemId.has(2)).toBe(false);
    });

    it("Undo brings everything back and never calls the server", async () => {
        const { result } = await boot();
        renderToasts();
        deleteItem(result, 1);
        fireEvent.click(screen.getByText(en.common.feedback.toast.undo));
        expect(ids(result)).toEqual([1, 2, 3, 4]);
        expect(result.current.reminderByItemId.has(2)).toBe(true);
        await windowEnds();
        expect(deleteTodoItemMock).not.toHaveBeenCalled();
    });

    it("a todoChanged refetch during the window does not bring the item back", async () => {
        const { result } = await boot();
        deleteItem(result, 4);
        loadTodoGroupsMock.mockResolvedValue([seedGroup()]);
        window.dispatchEvent(new Event(TODO_CHANGED_EVENT));
        await flush();
        expect(ids(result)).toEqual([1, 2, 3]);
    });

    it("the schedule materializer still sees the pending row, so it does not re-create it", async () => {
        const today = getLocalCurrentDate();
        const group = {
            ...seedGroup(),
            localDate: today,
            items: [{ ...mkItem(4, null), title: "Standup" }],
        };
        const sched = {
            scheduleId: 9,
            title: "Standup",
            isActive: true,
            rrule: "RRULE:FREQ=DAILY",
            startDate: "2020-01-01",
            lastMaterializedDate: null,
            categoryId: null,
        } as unknown as TodoScheduleProps;
        loadTodoGroupsMock.mockResolvedValue([group]);
        loadTodoRemindersMock.mockResolvedValue([]);
        createTodoScheduleMock.mockResolvedValue(sched);
        updateTodoScheduleMock.mockResolvedValue({ ...sched, lastMaterializedDate: today });
        claimDayMock.mockResolvedValue({
            claimed: true,
            schedule: { ...sched, lastMaterializedDate: today },
        });
        createTodoItemMock.mockResolvedValue(undefined);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        deleteItem(result, 4);
        // A schedule due today is added while the delete of its to-do is still pending.
        await act(async () => {
            await result.current.addSchedule({ title: "Standup" } as never);
        });
        await flush();
        expect(createTodoScheduleMock).toHaveBeenCalled();
        expect(createTodoItemMock).not.toHaveBeenCalled();
    });

    it("sends one DELETE when the window ends and the row stays gone", async () => {
        deleteTodoItemMock.mockResolvedValue(true);
        const { result } = await boot();
        deleteItem(result, 4);
        await windowEnds();
        expect(deleteTodoItemMock).toHaveBeenCalledTimes(1);
        expect(deleteTodoItemMock.mock.calls[0][1]).toBe(4);
        loadTodoGroupsMock.mockResolvedValue([
            { ...seedGroup(), items: seedGroup().items.slice(0, 3) },
        ]);
        expect(ids(result)).toEqual([1, 2, 3]);
    });

    it("a refused DELETE shows the rows again and says so", async () => {
        deleteTodoItemMock.mockResolvedValue(false);
        const { result } = await boot();
        renderToasts();
        deleteItem(result, 4);
        await windowEnds();
        expect(ids(result)).toEqual([1, 2, 3, 4]);
        expect(screen.getByText("Couldn't delete")).toBeInTheDocument();
    });

    it("completing a parent does not cascade into a child that is being deleted", async () => {
        echoUpdate();
        const { result } = await boot();
        deleteItem(result, 2);
        await act(async () => {
            await result.current.patchItem(1, { isCompleted: true });
        });
        const patched = updateTodoItemMock.mock.calls.map((c) => c[1]).sort();
        expect(patched).toEqual([1, 3]);
    });
});

// MIP-1488: a to-do last written by an AI app carries `via`; the server clears it when the
// member edits the content themselves, so the row must not keep the chip while that PATCH
// is in flight, and must get it back if the PATCH never landed.
describe("useTodoGroups — a person's edit clears the via chip (MIP-1488)", () => {
    const VIA = { kind: "oauth", app: "claude" };
    const viaOf = (result: { current: { groups: TodoGroupProps[] } }, id: number) =>
        result.current.groups[0].items.find((i) => i.itemId === id)?.via;

    const boot = async () => {
        const group = seedGroup();
        group.items = group.items.map((i) => ({ ...i, via: VIA }));
        loadTodoGroupsMock.mockResolvedValue([group]);
        const hook = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        return hook;
    };

    it("clears it while a title edit is pending, and restores it when the PATCH fails", async () => {
        const { result } = await boot();
        let release: (v: undefined) => void = () => {};
        updateTodoItemMock.mockReturnValue(new Promise((r) => (release = r)));
        let pending: Promise<unknown> = Promise.resolve();
        act(() => {
            pending = result.current.patchItem(4, { title: "mine now" });
        });
        expect(viaOf(result, 4)).toBeNull();
        // The failed PATCH puts the row back as it was, chip included.
        await act(async () => {
            release(undefined);
            await pending;
        });
        expect(viaOf(result, 4)).toEqual(VIA);
        expect(viaOf(result, 2)).toEqual(VIA);
    });

    it("keeps it on a reorder and on a save that changes nothing", async () => {
        const { result } = await boot();
        updateTodoItemMock.mockReturnValue(new Promise(() => {}));
        act(() => {
            void result.current.patchItem(4, { sortOrder: 9 });
            void result.current.patchItem(4, { title: "Item 4", isCompleted: false });
        });
        expect(viaOf(result, 4)).toEqual(VIA);
    });

    it("takes the server's answer over its guess", async () => {
        const { result } = await boot();
        updateTodoItemMock.mockResolvedValue({ ...mkItem(4, null), title: "x", via: VIA });
        await act(async () => {
            await result.current.patchItem(4, { title: "x" });
        });
        expect(viaOf(result, 4)).toEqual(VIA);
    });
});

describe("useTodoGroups — a scheduled to-do's day is claimed on the server (MIP-3052)", () => {
    // Regression: "I got the same to-do twice in a day". The cursor is the only record that a day
    // was done, and a client read it, created the item, and only then wrote it. Two tabs, browsers
    // or devices that opened the app together all read "not done today" and each created the item;
    // the in-tab guard cannot see another tab. The client now claims the day first (one
    // conditional update on the server) and creates the item only when it won.
    const today = () => getLocalCurrentDate();
    const mkSchedule = (over: Partial<TodoScheduleProps> = {}): TodoScheduleProps => ({
        scheduleId: 1,
        categoryId: null,
        title: "Daily standup",
        rrule: "RRULE:FREQ=DAILY",
        startDate: "2020-01-01",
        isActive: true,
        lastMaterializedDate: null,
        tsCreatedAt: "2020-01-01T00:00:00Z",
        tsUpdatedAt: "2020-01-01T00:00:00Z",
        ...over,
    });
    const created = (title = "Daily standup"): TodoItemProps => ({
        ...mkItem(500, null),
        groupId: 100,
        title,
    });
    const won = (id = 1) => ({
        claimed: true,
        schedule: mkSchedule({ scheduleId: id, lastMaterializedDate: today() }),
    });
    const lost = (id = 1) => ({
        claimed: false,
        schedule: mkSchedule({ scheduleId: id, lastMaterializedDate: today() }),
    });
    const mount = async (schedules: TodoScheduleProps[]) => {
        loadTodoGroupsMock.mockResolvedValue([]); // no group for today yet
        loadTodoSchedulesMock.mockResolvedValue(schedules);
        loadTodoRemindersMock.mockResolvedValue([]);
        const hook = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        return hook;
    };

    afterEach(() => {
        loadTodoSchedulesMock.mockResolvedValue([]);
        claimDayMock.mockReset();
        releaseDayMock.mockReset();
    });

    it("claims today first, then creates the item, when the claim is won", async () => {
        claimDayMock.mockResolvedValue(won());
        createTodoItemMock.mockResolvedValue(created());
        await mount([mkSchedule()]);
        expect(claimDayMock).toHaveBeenCalledWith("token", 1, today());
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);
        // The claim comes first: an item made before the claim is the duplicate.
        expect(claimDayMock.mock.invocationCallOrder[0]).toBeLessThan(
            createTodoItemMock.mock.invocationCallOrder[0]
        );
        // The cursor is the claim's: no separate write follows the create.
        expect(updateTodoScheduleMock).not.toHaveBeenCalled();
    });

    it("creates nothing when another client holds the day, and adopts its cursor", async () => {
        claimDayMock.mockResolvedValue(lost());
        const { result } = await mount([mkSchedule()]);
        expect(claimDayMock).toHaveBeenCalledTimes(1);
        expect(createTodoItemMock).not.toHaveBeenCalled();
        expect(result.current.schedules[0].lastMaterializedDate).toBe(today());
    });

    it("two tabs that open together create ONE item, whichever is first to the server", async () => {
        // The server's side of the claim, shared by both tabs: the first call moves the cursor.
        let cursor: string | null = null;
        claimDayMock.mockImplementation(async (_t: unknown, id: number, date: string) => {
            const claimed = cursor === null || cursor < date;
            if (claimed) cursor = date;
            return {
                claimed,
                schedule: mkSchedule({ scheduleId: id, lastMaterializedDate: cursor }),
            };
        });
        createTodoItemMock.mockImplementation(async () => created());
        loadTodoGroupsMock.mockResolvedValue([]);
        // Both tabs load the rule BEFORE either has claimed: the same stale cursor (null).
        loadTodoSchedulesMock.mockResolvedValue([mkSchedule()]);
        loadTodoRemindersMock.mockResolvedValue([]);
        renderHook(() => useTodoGroups(myself, "token")); // tab A
        renderHook(() => useTodoGroups(myself, "token")); // tab B
        await flush();
        await flush();
        expect(claimDayMock).toHaveBeenCalledTimes(2);
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);
    });

    it("creates nothing and tries again later when the claim request fails", async () => {
        claimDayMock.mockResolvedValueOnce(undefined); // offline
        createTodoItemMock.mockResolvedValue(created());
        const { result } = await mount([mkSchedule()]);
        expect(createTodoItemMock).not.toHaveBeenCalled();

        // A later pass (the next open, the midnight timer) is not shut out by the failed one.
        claimDayMock.mockResolvedValue(won());
        updateTodoScheduleMock.mockResolvedValue(mkSchedule());
        await act(async () => {
            await result.current.updateSchedule(1, { isActive: true });
        });
        expect(claimDayMock).toHaveBeenCalledTimes(2);
        expect(createTodoItemMock).toHaveBeenCalledTimes(1);
    });

    it("hands the day back when the item could not be created, and a later pass creates it", async () => {
        claimDayMock.mockResolvedValue(won());
        releaseDayMock.mockResolvedValue(mkSchedule({ lastMaterializedDate: null }));
        createTodoItemMock.mockResolvedValueOnce(undefined); // the create failed
        const { result } = await mount([mkSchedule({ lastMaterializedDate: null })]);
        expect(releaseDayMock).toHaveBeenCalledWith("token", 1, today(), null);

        createTodoItemMock.mockResolvedValue(created());
        updateTodoScheduleMock.mockResolvedValue(mkSchedule());
        await act(async () => {
            await result.current.updateSchedule(1, { isActive: true });
        });
        expect(createTodoItemMock).toHaveBeenCalledTimes(2);
        expect(claimDayMock).toHaveBeenCalledTimes(2);
    });

    it("hands the day back to the cursor it started from, not to nothing", async () => {
        claimDayMock.mockResolvedValue(won());
        releaseDayMock.mockResolvedValue(mkSchedule({ lastMaterializedDate: "2026-01-01" }));
        createTodoItemMock.mockResolvedValue(undefined);
        await mount([mkSchedule({ lastMaterializedDate: "2026-01-01" })]);
        expect(releaseDayMock).toHaveBeenCalledWith("token", 1, today(), "2026-01-01");
    });

    it("does not hand the day back when the item WAS created", async () => {
        claimDayMock.mockResolvedValue(won());
        createTodoItemMock.mockResolvedValue(created());
        await mount([mkSchedule()]);
        expect(releaseDayMock).not.toHaveBeenCalled();
    });

    it("keeps the day without creating when the person already has a to-do by that title", async () => {
        loadTodoGroupsMock.mockResolvedValue([
            {
                ...seedGroup(),
                localDate: today(),
                items: [{ ...mkItem(7, null), title: "Daily standup" }],
            },
        ]);
        loadTodoSchedulesMock.mockResolvedValue([mkSchedule()]);
        loadTodoRemindersMock.mockResolvedValue([]);
        claimDayMock.mockResolvedValue(won());
        renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        // Claimed (so a delete then a reopen the same day does not bring it back), not created.
        expect(claimDayMock).toHaveBeenCalledTimes(1);
        expect(createTodoItemMock).not.toHaveBeenCalled();
        expect(releaseDayMock).not.toHaveBeenCalled();
    });

    // The tests above answer a claim with no `item`, as an api that predates it does: the
    // client creates the to-do itself. The api now creates it with the claim.
    it("shows the to-do the server made with the claim, and creates none itself", async () => {
        claimDayMock.mockResolvedValue({ ...won(), item: created() });
        // The first read is before the claim (no day yet); the next one has what it made.
        loadTodoSchedulesMock.mockResolvedValue([mkSchedule()]);
        loadTodoRemindersMock.mockResolvedValue([]);
        loadTodoGroupsMock.mockResolvedValueOnce([]);
        loadTodoGroupsMock.mockResolvedValue([
            { ...seedGroup(), localDate: today(), items: [created()] },
        ]);
        const { result } = renderHook(() => useTodoGroups(myself, "token"));
        await flush();
        expect(claimDayMock).toHaveBeenCalledTimes(1);
        expect(createTodoItemMock).not.toHaveBeenCalled();
        expect(releaseDayMock).not.toHaveBeenCalled();
        const todayGroup = result.current.groups.find((g) => g.localDate === today());
        expect(todayGroup?.items.map((i) => i.title)).toEqual(["Daily standup"]);
    });

    it("creates nothing when the server says the day already has the to-do", async () => {
        claimDayMock.mockResolvedValue({ ...won(), item: null });
        await mount([mkSchedule()]);
        expect(createTodoItemMock).not.toHaveBeenCalled();
        expect(releaseDayMock).not.toHaveBeenCalled();
    });

    it("does not ask for a day the cursor says is done, or for a paused rule", async () => {
        await mount([
            mkSchedule({ scheduleId: 1, lastMaterializedDate: today() }),
            mkSchedule({ scheduleId: 2, isActive: false }),
        ]);
        expect(claimDayMock).not.toHaveBeenCalled();
        expect(createTodoItemMock).not.toHaveBeenCalled();
    });
});
