import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { TodoService } from "../db/services/todo.service";
import { TODO_CHANGED_EVENT } from "../features/agentQA/todoWriteTools";
import { parseRecurrence } from "../features/calendar/utils/rrule";
import {
    loadTodoGroups,
    loadTodoItemDay,
    TodoWindowInfo,
} from "../features/chat/components/todo/services/loadTodoGroups";
import {
    createTodoCategory,
    deleteTodoCategory,
    loadTodoCategories,
    updateTodoCategory,
} from "../features/chat/components/todo/services/todoCategories";
import {
    createTodoItem,
    CreateTodoItemInput,
    deleteTodoItem,
    deleteTodoItemOnExit,
    updateTodoItem,
    UpdateTodoItemPatch,
} from "../features/chat/components/todo/services/todoItems";
import {
    cancelTodoReminder,
    loadTodoReminders,
    setTodoReminder,
} from "../features/chat/components/todo/services/todoReminders";
import {
    claimTodoScheduleDay,
    createTodoSchedule,
    CreateTodoScheduleInput,
    deleteTodoSchedule,
    loadTodoSchedules,
    releaseTodoScheduleDay,
    updateTodoSchedule,
    UpdateTodoSchedulePatch,
} from "../features/chat/components/todo/services/todoSchedules";
import {
    isTypingInTodoPane,
    mergeFreshGroups,
    PUSH_REFRESH_DELAY_MS,
} from "../features/chat/components/todo/todoPushSync";
import { TodoChangedDetail, V3_TODO_CHANGED_EVENT } from "../features/chat/services/handleV3Todo";
import { reminderSweepDelayMs } from "../features/chat/utils/reminderSweep";
import { completedTodoMentionCutoff } from "../features/chat/utils/todoMentionWindow";
import { occursOn } from "../features/chat/utils/todoSchedule";
import { requestInboxResync } from "../features/inbox/inboxResyncEvent";
import { useAskWhen } from "../features/webPart/askWhen";
import { accessTokenSessionKey } from "../services/accessTokenExpiry";
import { UserProps } from "../types/admin";
import {
    TodoCategoryProps,
    TodoGroupProps,
    TodoItemProps,
    TodoReminderProps,
    TodoScheduleProps,
} from "../types/chat";
import { localCalendarIso, parseCalendarDate } from "../utils/calendarDate";
import { getLocalCurrentDate } from "../utils/dateUtils";
import { keepIfEqual } from "../utils/keepIfEqual";
import { runUndoable, useUndoHidden } from "./common/useUndoableAction";

const todoService = new TodoService();

const recomputeGroupCompletion = (group: TodoGroupProps): TodoGroupProps => {
    const items = group.items ?? [];
    return {
        ...group,
        items,
        // To-dos held back are all completed, so they never open a day.
        isCompleted:
            (items.length > 0 || (group.heldBack?.items ?? 0) > 0) &&
            items.every((i) => i.isCompleted),
    };
};

/**
 * Would this patch change what the to-do SAYS (title, notes, done-ness, tag)? The
 * server stamps a to-do's `via` only on such a write and a person's own one clears
 * it (MIP-1488); a reorder or an identical save leaves it.
 */
const changesContent = (item: TodoItemProps, patch: UpdateTodoItemPatch): boolean =>
    (patch.title !== undefined && patch.title !== item.title) ||
    (patch.isCompleted !== undefined && patch.isCompleted !== item.isCompleted) ||
    (patch.categoryId !== undefined && patch.categoryId !== item.categoryId) ||
    (patch.notes !== undefined && JSON.stringify(patch.notes) !== JSON.stringify(item.notes));

/** Identity of a to-do in the Undo store (`useUndoableAction`). */
const todoItemKey = (itemId: number) => `todo-item:${itemId}`;

/** Toast texts for deleting a to-do. The hook lives above the i18n provider, so
 *  the caller (a component) brings the translated strings. */
export type TodoDeleteLabels = { message: ReactNode; errorMessage: ReactNode };

export type UseTodoGroupsState = ReturnType<typeof useTodoGroups>;

/** Completed to-dos of this many days, today included, are loaded at startup (MIP-2918). Open
 *  ones are always loaded. */
export const TODO_DONE_DAYS = 7;
/** The server takes this many single days; the ones asked for last are kept. */
const MAX_WHOLE_DAYS = 31;

const dayBefore = (isoDate: string) => {
    const date = parseCalendarDate(isoDate) as Date;
    date.setDate(date.getDate() - 1);
    return localCalendarIso(date);
};

export const useTodoGroups = (myself: UserProps, accessToken: string | null) => {
    // `rawGroups` is what the server last said (and the materializer, the refetch
    // and the item mutators work on). `groups`, further down, is what the screen
    // sees: raw minus the to-dos whose delete is waiting out its Undo window.
    const [rawGroups, setGroups] = useState<TodoGroupProps[]>([]);
    const [categories, setCategories] = useState<TodoCategoryProps[]>([]);
    const [schedules, setSchedules] = useState<TodoScheduleProps[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    // Pending "remind me about this to-do" nudges, by item.
    //
    // Reminders live HERE rather than in their own store because completion
    // and cancellation are one fact: the server retires a reminder when the
    // to-do is ticked off, so `patchOneItem` has to drop it locally in the
    // same breath. Split across two owners, a completed row would keep
    // promising a nudge that is never coming.
    const [reminderByItemId, setReminderByItemId] = useState<
        ReadonlyMap<number, TodoReminderProps>
    >(() => new Map());

    // What is loaded (MIP-2918): every open to-do, and completed ones from `doneSince` on. Older
    // completed ones come with "Load more", or a whole day at a time for a link. `null` = the
    // server sent everything, or has not answered.
    const [windowInfo, setWindowInfo] = useState<TodoWindowInfo | null>(null);
    const windowRef = useRef<TodoWindowInfo | null>(null);
    const wholeDaysRef = useRef<Set<string>>(new Set());
    const showWindow = useCallback((info: TodoWindowInfo | null) => {
        windowRef.current = info;
        setWindowInfo(info);
    }, []);

    // Counts the person / team / session the list belongs to: an answer asked for an
    // earlier one is never shown.
    const listRef = useRef(0);

    // Every read of the list goes through here, so a re-read keeps what is already loaded.
    // `commit` says whether the answer may be shown.
    const readGroups = useCallback(
        async (token: string | null, doneSince?: string) => {
            const list = listRef.current;
            for (;;) {
                const shownSince = windowRef.current?.doneSince;
                const since =
                    shownSince && (!doneSince || shownSince < doneSince) ? shownSince : doneSince;
                const wholeDays = [...wholeDaysRef.current]
                    .filter((day) => !since || day < since)
                    .slice(-MAX_WHOLE_DAYS);
                let info: TodoWindowInfo | null = null;
                const groups = await loadTodoGroups(myself, token, undefined, undefined, {
                    ...(since ? { doneSince: since } : { doneDays: TODO_DONE_DAYS }),
                    ...(wholeDays.length > 0 ? { wholeDays } : {}),
                    onWindow: (answer) => {
                        info = answer;
                    },
                });
                if (!groups) return;
                const next = info as TodoWindowInfo | null;
                const asked = new Set(wholeDays);
                const reachesLess = () =>
                    next !== null &&
                    ((windowRef.current !== null &&
                        next.doneSince > windowRef.current.doneSince) ||
                        [...wholeDaysRef.current]
                            .slice(-MAX_WHOLE_DAYS)
                            .some((day) => day < next.doneSince && !asked.has(day)));
                // More was asked for while this was in flight: ask again, for that too,
                // rather than drop what changed or take rows off the screen.
                if (list === listRef.current && reachesLess()) continue;
                const commit = () => {
                    if (list !== listRef.current || reachesLess()) return false;
                    showWindow(next);
                    return true;
                };
                return { groups, commit };
            }
        },
        [myself, showWindow]
    );

    // Completed to-dos the `#` picker offers that the list does not load. Not shown, not cached.
    const [mentionExtra, setMentionExtra] = useState<TodoGroupProps[]>([]);
    const loadMentionExtra = useCallback(
        async (token: string | null) => {
            const doneSince = windowRef.current?.doneSince;
            const from = completedTodoMentionCutoff();
            if (!doneSince || from >= doneSince) return;
            const list = listRef.current;
            const older = await loadTodoGroups(myself, token, from, dayBefore(doneSince));
            if (older && list === listRef.current) setMentionExtra(older);
        },
        [myself]
    );

    // Ref so handlers always see the latest groups without re-binding.
    const groupsRef = useRef<TodoGroupProps[]>([]);
    groupsRef.current = rawGroups;
    // Same for the token: an Undo window outlives a render.
    const accessTokenRef = useRef(accessToken);
    accessTokenRef.current = accessToken;
    const sessionKey = accessTokenSessionKey(accessToken);
    // Same for schedules — the materializer reads them from a ref so the
    // effects that call it don't need `schedules` in their dep arrays.
    const schedulesRef = useRef<TodoScheduleProps[]>([]);
    schedulesRef.current = schedules;
    // And for reminders, so the mutators below can read the current one
    // without taking the map as a dependency — it changes whenever any
    // reminder is set or fires, which would re-bind every item handler.
    const remindersRef = useRef<ReadonlyMap<number, TodoReminderProps>>(new Map());
    remindersRef.current = reminderByItemId;

    // Reset during render, not in the effect below: a link's lookup runs in a child's effect,
    // which comes first, and must already belong to this list.
    const ownerRef = useRef("");
    const owner = `${myself.userId}:${myself.teamId}:${sessionKey}`;
    if (ownerRef.current !== owner) {
        ownerRef.current = owner;
        listRef.current += 1;
        windowRef.current = null;
        wholeDaysRef.current = new Set();
    }

    // Load: IDB fast path, then authoritative fetch.
    //
    // Identity guard: since the App-root lift (the hook used to live in
    // ChatHome, which only mounts post-auth) the first render can run
    // with an empty `myself` — an unguarded fetch then hits
    // /todo/groups/?team_id= and 500s on the server's UUID validation.
    // In a screen of the phone app, at the first tap or key (MIP-3743).
    const wanted = useAskWhen("todos");
    useEffect(() => {
        if (!wanted || !sessionKey || !myself.userId || !myself.teamId) return;
        let cancelled = false;
        // Another person's or team's window says nothing about this one.
        setWindowInfo(null);
        setMentionExtra([]);
        // Reminders ride alongside rather than inside the `Promise.all`
        // below: they only annotate rows that are perfectly usable without
        // them, so putting them in the batch would make the list the user
        // actually opened wait on the decoration over it.
        //
        // `undefined` means the read FAILED, which is not the same as "no
        // reminders" — keep whatever we had rather than telling the user
        // theirs are gone.
        void loadTodoReminders(accessTokenRef.current).then((reminders) => {
            if (!cancelled && reminders) {
                setReminderByItemId(new Map(reminders.map((r) => [r.itemId, r])));
            }
        });
        (async () => {
            setIsLoading(true);
            const cached = await todoService.getGroupsByUser(myself.userId);
            if (!cancelled && cached.length > 0) {
                setGroups(cached);
            }
            const [read, cats, scheds] = await Promise.all([
                readGroups(accessTokenRef.current),
                loadTodoCategories(accessTokenRef.current, myself),
                loadTodoSchedules(accessTokenRef.current, myself),
            ]);
            const fresh = !cancelled && read?.commit() ? read.groups : undefined;
            if (fresh) {
                setGroups(fresh);
                void loadMentionExtra(accessTokenRef.current);
            }
            if (!cancelled && cats) {
                setCategories(cats);
            }
            if (!cancelled && scheds) {
                setSchedules(scheds);
            }
            if (!cancelled) setIsLoading(false);
            // Materialize any schedules due today now that both groups and
            // schedules are loaded. Deliberately after `setIsLoading(false)`
            // — it's a background top-up, not part of the initial render's
            // critical path, and it reads the freshly-fetched data via refs.
            if (!cancelled && fresh && scheds) {
                void materializeDueSchedules(fresh, scheds);
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myself.userId, myself.teamId, sessionKey, wanted]);

    // A to-do deleted with Undo (MIP-1300) leaves the screen at once, but the
    // server still has it until the window ends. So the hide sits HERE, at the
    // hook's output, and never in `rawGroups`: the refetch on `todoChanged` and
    // the schedule materializer read the raw rows (a raw row is also what keeps
    // the materializer from re-creating a schedule's item whose delete is still
    // pending), and an Undo is then just "stop hiding".
    const undoHidden = useUndoHidden();
    const hiddenItemIds = useMemo(() => {
        const ids = new Set<number>();
        if (undoHidden.size === 0) return ids;
        const all = rawGroups.flatMap((g) => g.items ?? []);
        for (const i of all) {
            if (undoHidden.has(todoItemKey(i.itemId))) ids.add(i.itemId);
        }
        // Sub-items leave with their parent (the server deletes them with it).
        for (const i of all) {
            if (i.parentItemId != null && ids.has(i.parentItemId)) ids.add(i.itemId);
        }
        return ids;
    }, [rawGroups, undoHidden]);
    const hiddenItemIdsRef = useRef(hiddenItemIds);
    hiddenItemIdsRef.current = hiddenItemIds;

    const groups = useMemo(() => {
        if (hiddenItemIds.size === 0) return rawGroups;
        return rawGroups.map((g) =>
            (g.items ?? []).some((i) => hiddenItemIds.has(i.itemId))
                ? recomputeGroupCompletion({
                      ...g,
                      items: g.items.filter((i) => !hiddenItemIds.has(i.itemId)),
                  })
                : g
        );
    }, [rawGroups, hiddenItemIds]);

    const visibleReminders = useMemo(() => {
        if (hiddenItemIds.size === 0) return reminderByItemId;
        return new Map([...reminderByItemId].filter(([itemId]) => !hiddenItemIds.has(itemId)));
    }, [reminderByItemId, hiddenItemIds]);

    // Persist any non-empty state to IDB: what the screen shows, so a reload in
    // the middle of an Undo window does not paint the deleted to-do from cache.
    useEffect(() => {
        if (groups.length > 0) {
            todoService.cacheGroups(groups, myself.userId);
        }
    }, [groups, myself.userId]);

    // Today's group (or undefined if none yet — lazy creation).
    const todayGroup = useMemo(() => {
        const today = getLocalCurrentDate();
        return groups.find((g) => g.localDate === today);
    }, [groups]);

    // Count of incomplete items across all visible groups. Defensive
    // against malformed cached records (e.g. stale IDB rows from a prior
    // schema where `items` wasn't a column).
    const incompleteCount = useMemo(
        () =>
            groups.reduce(
                (acc, g) => acc + (g.items ?? []).filter((i) => !i.isCompleted).length,
                0
            ),
        [groups]
    );

    // Mutators -----------------------------------------------------------

    // `localDate` is the date the CALLER asked the server to file this item
    // under, for the stub below. It's optional only because the callers that
    // can't know it (a patch response for an item already on screen) never
    // reach the stub branch — but where a group is genuinely new, guessing
    // today is wrong: a to-do created for TOMORROW would show up under
    // today's date, complete with the "(Today)" label, until the follow-up
    // load corrected it. That flash is the whole reason this is a parameter.
    const upsertItem = useCallback((item: TodoItemProps, localDate?: string) => {
        setGroups((prev) => {
            const idx = prev.findIndex((g) => g.groupId === item.groupId);
            if (idx === -1) {
                // Group was just created server-side; we don't have its
                // metadata locally. Insert a stub; a refresh will fill in
                // localDate / timestamps on the next load.
                const stub: TodoGroupProps = {
                    groupId: item.groupId,
                    localDate: localDate ?? getLocalCurrentDate(),
                    isCompleted: item.isCompleted,
                    items: [item],
                    tsCreatedAt: item.tsCreatedAt,
                    tsUpdatedAt: item.tsUpdatedAt,
                };
                return [stub, ...prev];
            }
            const existing = prev[idx];
            const items = existing.items.some((i) => i.itemId === item.itemId)
                ? existing.items.map((i) => (i.itemId === item.itemId ? item : i))
                : [...existing.items, item];
            const updated = recomputeGroupCompletion({ ...existing, items });
            return [...prev.slice(0, idx), updated, ...prev.slice(idx + 1)];
        });
    }, []);

    // Put a to-do the server just created on screen.
    const showCreatedItem = useCallback(
        async (created: TodoItemProps, localDate: string) => {
            upsertItem(created, localDate);
            // Re-fetch groups when the server created a brand-new group
            // for this date, so we get its real metadata (timestamps,
            // localDate) instead of the stub.
            if (!groupsRef.current.some((g) => g.groupId === created.groupId)) {
                const read = await readGroups(accessToken);
                if (read?.commit()) setGroups(read.groups);
            }
        },
        [accessToken, readGroups, upsertItem]
    );

    const addItem = useCallback(
        async (input: CreateTodoItemInput): Promise<TodoItemProps | undefined> => {
            const created = await createTodoItem(accessToken, myself, input);
            if (created) await showCreatedItem(created, input.localDate);
            return created;
        },
        [accessToken, myself, showCreatedItem]
    );

    // The server deletes a to-do's sub-items with it (a hard delete, nesting is one
    // level), so the screen must drop them too: removing only the row left its
    // children on screen until the next reload (MIP-1304).
    const removeItemLocally = useCallback((itemId: number) => {
        setMentionExtra((prev) =>
            prev.map((g) => ({
                ...g,
                items: g.items.filter((i) => i.itemId !== itemId && i.parentItemId !== itemId),
            }))
        );
        setGroups((prev) =>
            prev.map((g) => {
                if (!g.items.some((i) => i.itemId === itemId)) return g;
                return recomputeGroupCompletion({
                    ...g,
                    items: g.items.filter((i) => i.itemId !== itemId && i.parentItemId !== itemId),
                });
            })
        );
    }, []);

    // Forget this item's pending reminder. Declared here, above the item
    // mutators that call it: completing or deleting a to-do retires its
    // reminder server-side, and the local map has to follow or the row goes
    // on promising a nudge that will never arrive.
    const dropReminderLocally = useCallback((itemId: number) => {
        setReminderByItemId((prev) => {
            if (!prev.has(itemId)) return prev; // no re-render for the common case
            const next = new Map(prev);
            next.delete(itemId);
            return next;
        });
    }, []);

    // Patch a single item: optimistic local update first, then persist,
    // reverting that one item on server failure.
    const patchOneItem = useCallback(
        async (itemId: number, patch: UpdateTodoItemPatch): Promise<TodoItemProps | undefined> => {
            // Optimistic update: apply locally first.
            let prevSnapshot: TodoItemProps | undefined;
            setGroups((prev) =>
                prev.map((g) => {
                    if (!g.items.some((i) => i.itemId === itemId)) return g;
                    return recomputeGroupCompletion({
                        ...g,
                        items: g.items.map((i) => {
                            if (i.itemId !== itemId) return i;
                            prevSnapshot = i;
                            return {
                                ...i,
                                title: patch.title ?? i.title,
                                notes: patch.notes !== undefined ? patch.notes : i.notes,
                                isCompleted: patch.isCompleted ?? i.isCompleted,
                                // Mirror the server's own rule
                                // (`todo_views.py` stamps / clears
                                // `ts_completed_at` on every toggle) so
                                // the Completed Today view picks the item
                                // up on the optimistic pass instead of
                                // waiting for the response to land.
                                tsCompletedAt:
                                    patch.isCompleted === undefined
                                        ? i.tsCompletedAt
                                        : patch.isCompleted
                                          ? (i.tsCompletedAt ?? new Date().toISOString())
                                          : null,
                                categoryId:
                                    patch.categoryId !== undefined
                                        ? patch.categoryId
                                        : i.categoryId,
                                sortOrder: patch.sortOrder ?? i.sortOrder,
                                // Mirror the server's own rule (MIP-1488): a person's
                                // edit of the content makes the to-do theirs again, so
                                // an AI-app chip does not outlive their edit. A reorder
                                // leaves it. The response replaces this either way.
                                via: changesContent(i, patch) ? null : i.via,
                            };
                        }),
                    });
                })
            );

            // Mirror the server's own rule (`todo_views.patch` calls
            // `todo_reminders.cancel_pending`): finishing the to-do retires
            // the nudge. Done optimistically alongside the completion so the
            // row never shows "done" and "Reminder: 15:00" together.
            const droppedReminder =
                patch.isCompleted === true ? remindersRef.current.get(itemId) : undefined;
            if (patch.isCompleted === true) dropReminderLocally(itemId);

            const fresh = await updateTodoItem(accessToken, itemId, patch);
            if (!fresh) {
                // The PATCH never landed, so the server never cancelled
                // anything — put the reminder back with the item.
                if (droppedReminder) {
                    setReminderByItemId((prev) => new Map(prev).set(itemId, droppedReminder));
                }
                // Revert on failure.
                if (prevSnapshot) {
                    setGroups((prev) =>
                        prev.map((g) => {
                            if (!g.items.some((i) => i.itemId === itemId)) return g;
                            return recomputeGroupCompletion({
                                ...g,
                                items: g.items.map((i) =>
                                    i.itemId === itemId ? prevSnapshot! : i
                                ),
                            });
                        })
                    );
                }
                return;
            }
            upsertItem(fresh);
            return fresh;
        },
        [accessToken, dropReminderLocally, upsertItem]
    );

    // Public patch. Completing a PARENT cascades completion down to its
    // still-open children, so closing a parent never leaves open subitems
    // behind — a todo's done-state follows its parent; we don't hold a
    // parent "open" on account of its children. Only cascades on
    // completion (`isCompleted === true`); re-opening a parent leaves
    // children as they are, and every other patch (title / notes /
    // category) passes straight through. One-level nesting means children
    // have no children, so there's nothing to recurse into.
    const patchItem = useCallback(
        async (itemId: number, patch: UpdateTodoItemPatch): Promise<TodoItemProps | undefined> => {
            if (patch.isCompleted === true) {
                const group = groupsRef.current.find((g) =>
                    g.items.some((i) => i.itemId === itemId)
                );
                const openChildren = (group?.items ?? []).filter(
                    (i) =>
                        i.parentItemId === itemId &&
                        !i.isCompleted &&
                        !hiddenItemIdsRef.current.has(i.itemId)
                );
                for (const child of openChildren) {
                    void patchOneItem(child.itemId, { isCompleted: true });
                }
            }
            return patchOneItem(itemId, patch);
        },
        [patchOneItem]
    );

    /** Move a to-do to another day — carrying over the leftovers of a day.
     *
     *  Deliberately NOT a `patchItem({ localDate })`: every other patch
     *  leaves the item in the group it's already in, and `upsertItem` finds
     *  that group by the item's `groupId`. A move changes `groupId`, so
     *  upserting the response would ADD the item to the target group while
     *  leaving the original behind — the same to-do on two days at once.
     *
     *  Subitems follow their parent server-side, and they're not in the
     *  response (only the parent is), so they're moved here to match rather
     *  than left pointing at the day their parent just left. `refresh()`
     *  afterwards is what gets the real group metadata: a brand-new target
     *  day arrives as a stub, and both days' completion flags are the
     *  server's to decide. */
    const moveItem = useCallback(
        async (itemId: number, localDate: string): Promise<boolean> => {
            const moved = await updateTodoItem(accessToken, itemId, { localDate });
            // No optimistic pass: the group this lands in may not exist yet,
            // and a failed move that had already redrawn two days is a worse
            // lie than a move that takes a moment to appear.
            if (!moved) return false;
            setGroups((prev) => {
                const childIds = new Set(
                    prev
                        .flatMap((g) => g.items)
                        .filter((i) => i.parentItemId === itemId)
                        .map((i) => i.itemId)
                );
                const children = prev
                    .flatMap((g) => g.items)
                    .filter((i) => childIds.has(i.itemId))
                    .map((i) => ({ ...i, groupId: moved.groupId }));
                const withoutMoved = prev.map((g) =>
                    recomputeGroupCompletion({
                        ...g,
                        items: g.items.filter(
                            (i) => i.itemId !== itemId && !childIds.has(i.itemId)
                        ),
                    })
                );
                const idx = withoutMoved.findIndex((g) => g.groupId === moved.groupId);
                if (idx === -1) {
                    const stub: TodoGroupProps = {
                        groupId: moved.groupId,
                        localDate,
                        isCompleted: false,
                        items: [moved, ...children],
                        tsCreatedAt: moved.tsCreatedAt,
                        tsUpdatedAt: moved.tsUpdatedAt,
                    };
                    return [stub, ...withoutMoved];
                }
                const target = withoutMoved[idx];
                const updated = recomputeGroupCompletion({
                    ...target,
                    items: [...target.items, moved, ...children],
                });
                return [...withoutMoved.slice(0, idx), updated, ...withoutMoved.slice(idx + 1)];
            });
            // Reconcile: group ordering is the server's (`-local_date`), and
            // an emptied source day may now be gone from the window.
            const read = await readGroups(accessToken);
            if (read?.commit()) setGroups(read.groups);
            return true;
        },
        [accessToken, readGroups]
    );

    // Delete a to-do with an Undo window (MIP-1300): it (and its sub-items and
    // reminders) leaves the screen now, the real DELETE is sent when the window
    // ends, and Undo sends nothing. A refused DELETE puts everything back: the raw
    // rows and reminders were never touched, so showing them again is enough.
    const removeItem = useCallback(
        (itemId: number, labels: TodoDeleteLabels): void => {
            runUndoable({
                key: todoItemKey(itemId),
                message: labels.message,
                errorMessage: labels.errorMessage,
                commit: async () => {
                    if (!(await deleteTodoItem(accessTokenRef.current, itemId))) {
                        throw new Error("to-do delete failed");
                    }
                },
                onExit: () => deleteTodoItemOnExit(accessTokenRef.current, itemId),
                onCommitted: () => {
                    // Gone for good: drop the raw row, its children and every
                    // reminder the server cascaded away with them.
                    const childIds = groupsRef.current
                        .flatMap((g) => g.items)
                        .filter((i) => i.parentItemId === itemId)
                        .map((i) => i.itemId);
                    removeItemLocally(itemId);
                    dropReminderLocally(itemId);
                    for (const childId of childIds) dropReminderLocally(childId);
                },
            });
        },
        [dropReminderLocally, removeItemLocally]
    );

    const refreshReminders = useCallback(async () => {
        const reminders = await loadTodoReminders(accessToken);
        if (!reminders) return; // read failed — keep what we have
        setReminderByItemId(new Map(reminders.map((r) => [r.itemId, r])));
    }, [accessToken]);

    /** Ask to be reminded about this to-do at `at`. Rejects when the server
     *  refuses the time, so the picker can say so. */
    const setItemReminder = useCallback(
        async (itemId: number, at: Date): Promise<TodoReminderProps> => {
            const reminder = await setTodoReminder(accessToken, itemId, at);
            setReminderByItemId((prev) => new Map(prev).set(itemId, reminder));
            return reminder;
        },
        [accessToken]
    );

    /** Cancel it. Optimistic, restoring the row if the server refuses —
     *  a reminder that silently survives its own cancellation is the worse
     *  of the two failures. */
    const cancelItemReminder = useCallback(
        async (itemId: number): Promise<void> => {
            const existing = remindersRef.current.get(itemId);
            dropReminderLocally(itemId);
            try {
                await cancelTodoReminder(accessToken, itemId);
            } catch (e) {
                if (existing) {
                    setReminderByItemId((prev) => new Map(prev).set(itemId, existing));
                }
                throw e;
            }
        },
        [accessToken, dropReminderLocally]
    );

    // Re-read once the soonest reminder's time has passed, so a row stops
    // promising a nudge that has already been delivered (or was retired as
    // moot). One timer for the whole set — see `utils/reminderSweep`.
    //
    // The same moment is also the only signal this client gets that a
    // reminder has fired: the cron files the inbox item with no acting
    // client to relay a socket event, so nothing announces it. Hence the
    // second call — see `features/inbox/inboxResyncEvent`. Asked for
    // unconditionally rather than only when a reminder actually vanished
    // from the set: the two reads race (this one may win), and a resync
    // that finds nothing new is a `?since=` request that notifies nobody.
    useEffect(() => {
        const delay = reminderSweepDelayMs(
            Array.from(reminderByItemId.values(), (r) => r.remindAt)
        );
        if (delay === null) return;
        const id = setTimeout(() => {
            void refreshReminders();
            requestInboxResync("reminder-sweep");
        }, delay);
        return () => clearTimeout(id);
    }, [reminderByItemId, refreshReminders]);

    const addCategory = useCallback(
        async (
            name: string,
            color?: { color: string; textColor: string }
        ): Promise<TodoCategoryProps | undefined> => {
            const created = await createTodoCategory(accessToken, myself, name, 0, color);
            if (created) {
                setCategories((prev) => {
                    if (prev.some((c) => c.categoryId === created.categoryId)) return prev;
                    return [...prev, created];
                });
            }
            return created;
        },
        [accessToken, myself]
    );

    // Rename and/or recolour a tag. Resolves to the saved tag, or undefined
    // when the server refused (e.g. a rename onto another tag's name).
    const updateCategory = useCallback(
        async (
            categoryId: number,
            patch: { name?: string; color?: string; textColor?: string }
        ): Promise<TodoCategoryProps | undefined> => {
            const updated = await updateTodoCategory(accessToken, categoryId, patch);
            if (updated) {
                setCategories((prev) =>
                    prev.map((c) => (c.categoryId === categoryId ? updated : c))
                );
            }
            return updated;
        },
        [accessToken]
    );

    const removeCategory = useCallback(
        async (categoryId: number) => {
            const ok = await deleteTodoCategory(accessToken, categoryId);
            if (ok) {
                setCategories((prev) => prev.filter((c) => c.categoryId !== categoryId));
                // Items previously linked to this category now have
                // category_id=null on the server (SET_NULL). Refetch
                // groups so the local view matches.
                const read = await readGroups(accessToken);
                if (read?.commit()) setGroups(read.groups);
            }
        },
        [accessToken, readGroups]
    );

    // Schedules (recurring todos) --------------------------------------

    // Schedules this session has already claimed for materialization,
    // keyed `${scheduleId}:${localDate}`. This guards two materialize passes
    // of THIS tab running concurrently (e.g. the midnight timer firing while
    // a token-refresh re-runs the load effect): the claim is taken
    // SYNCHRONOUSLY, before any await, so the second pass sees it with no gap
    // to race through. It cannot guard another tab, browser or device, whose
    // memory this is not: that is the server's claim below. Keyed by date, so
    // it self-expires across days without a midnight reset.
    const materializedClaimsRef = useRef<Set<string>>(new Set());

    // Create a todo item for every active schedule that is due today and
    // hasn't fired yet. Idempotent on four levels:
    //  1. the synchronous in-tab claim above (concurrent passes of this tab),
    //  2. the `lastMaterializedDate` cursor as loaded (skip if it already
    //     equals today),
    //  3. the SERVER'S claim of the day (MIP-3052): one conditional update
    //     that moves the cursor and says whether this call moved it. Two
    //     tabs, browsers or devices that opened the app together both passed
    //     (2) from the same stale cursor and each created the item, so the
    //     same to-do appeared twice; only one of them wins the claim,
    //  4. a title-match guard against today's group (a to-do the person
    //     already has under that title is not added again).
    // The server creates the item in the claim's own transaction. It used to
    // be a second request, and a page that stopped between the two (the
    // computer going back to sleep) left the day done with no to-do.
    // The cursor is advanced even when the item was already present so a
    // delete-then-reopen the same day doesn't resurrect it.
    const materializeDueSchedules = useCallback(
        async (
            currentGroups: TodoGroupProps[] = groupsRef.current,
            currentSchedules: TodoScheduleProps[] = schedulesRef.current
        ) => {
            const today = getLocalCurrentDate();
            const todayGroup = currentGroups.find((g) => g.localDate === today);
            const existingTitles = new Set((todayGroup?.items ?? []).map((i) => i.title));
            const adopt = (schedule: TodoScheduleProps) =>
                setSchedules((prev) =>
                    prev.map((s) => (s.scheduleId === schedule.scheduleId ? schedule : s))
                );

            for (const sched of currentSchedules) {
                if (!sched.isActive) continue;
                if (sched.lastMaterializedDate === today) continue;
                const spec = parseRecurrence([sched.rrule]);
                if (!occursOn(spec, sched.startDate, today)) continue;

                // Take this tab's claim BEFORE the awaits below. If a
                // concurrent pass already took it, skip entirely: that pass
                // owns the server claim, the create and the release.
                const claimKey = `${sched.scheduleId}:${today}`;
                if (materializedClaimsRef.current.has(claimKey)) continue;
                materializedClaimsRef.current.add(claimKey);

                // Ask the server for the day. No answer (offline, a server
                // error) means nothing was claimed: forget the tab's claim so
                // a later pass (the next open, the midnight timer) tries again.
                const claim = await claimTodoScheduleDay(accessToken, sched.scheduleId, today);
                if (!claim) {
                    materializedClaimsRef.current.delete(claimKey);
                    continue;
                }
                adopt(claim.schedule);
                // Another client has the day (or the rule was paused there):
                // it creates the item, this one does nothing.
                if (!claim.claimed) continue;

                if (claim.item !== undefined) {
                    if (claim.item) await showCreatedItem(claim.item, today);
                    existingTitles.add(sched.title);
                    continue;
                }

                // An api that does not create the item with the claim (the
                // web app deployed first): create it here. A create that
                // FAILED hands the day back for a later pass.
                if (!existingTitles.has(sched.title)) {
                    const created = await addItem({
                        localDate: today,
                        title: sched.title,
                        categoryId: sched.categoryId,
                    });
                    if (!created) {
                        // The day is ours but the item was not made: hand the
                        // day back (to the cursor this pass started from) so a
                        // later pass can create it, here or on another device.
                        materializedClaimsRef.current.delete(claimKey);
                        const back = await releaseTodoScheduleDay(
                            accessToken,
                            sched.scheduleId,
                            today,
                            sched.lastMaterializedDate ?? null
                        );
                        if (back) adopt(back);
                        continue;
                    }
                    existingTitles.add(sched.title);
                }
            }
        },
        [accessToken, addItem, showCreatedItem]
    );

    // Latest materializer in a ref so the once-mounted midnight timer can
    // call the current one without being torn down and rebuilt each time
    // the callback's identity changes.
    const materializeRef = useRef(materializeDueSchedules);
    materializeRef.current = materializeDueSchedules;

    const addSchedule = useCallback(
        async (input: CreateTodoScheduleInput): Promise<TodoScheduleProps | undefined> => {
            const created = await createTodoSchedule(accessToken, myself, input);
            if (created) {
                setSchedules((prev) => [created, ...prev]);
                // A schedule due today populates immediately rather than
                // waiting for the next app-open / midnight tick.
                void materializeDueSchedules(groupsRef.current, [created]);
            }
            return created;
        },
        [accessToken, myself, materializeDueSchedules]
    );

    const updateSchedule = useCallback(
        async (
            scheduleId: number,
            patch: UpdateTodoSchedulePatch
        ): Promise<TodoScheduleProps | undefined> => {
            const updated = await updateTodoSchedule(accessToken, scheduleId, patch);
            if (updated) {
                setSchedules((prev) =>
                    prev.map((s) => (s.scheduleId === scheduleId ? updated : s))
                );
                // Re-enabling or re-timing a rule may make it due today.
                void materializeDueSchedules(groupsRef.current, [updated]);
            }
            return updated;
        },
        [accessToken, materializeDueSchedules]
    );

    const removeSchedule = useCallback(
        async (scheduleId: number): Promise<boolean> => {
            const ok = await deleteTodoSchedule(accessToken, scheduleId);
            if (ok) {
                setSchedules((prev) => prev.filter((s) => s.scheduleId !== scheduleId));
            }
            return ok;
        },
        [accessToken]
    );

    // Re-evaluate "today" at midnight so a multi-day session keeps
    // `todayGroup` correct without manual refresh — and materialize any
    // schedules that just became due for the new day.
    useEffect(() => {
        let timerId: ReturnType<typeof setTimeout>;
        const scheduleNextMidnight = () => {
            const now = new Date();
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            timerId = setTimeout(() => {
                // Force a memo recomputation by writing a new array ref.
                setGroups((prev) => prev.slice());
                void materializeRef.current();
                scheduleNextMidnight();
            }, tomorrow.getTime() - now.getTime());
        };
        scheduleNextMidnight();
        return () => clearTimeout(timerId);
    }, []);

    const refresh = useCallback(async () => {
        // Same identity guard as the load effect above.
        if (!myself.userId || !myself.teamId) return;
        const read = await readGroups(accessToken);
        if (read?.commit()) setGroups(read.groups);
        await loadMentionExtra(accessToken);
    }, [accessToken, myself, readGroups, loadMentionExtra]);

    // Older completed to-dos (MIP-2918) ----------------------------------

    const readAndShow = useCallback(
        async (doneSince?: string) => {
            const read = await readGroups(accessTokenRef.current, doneSince);
            if (!read?.commit()) return;
            setGroups(read.groups);
            return read.groups;
        },
        [readGroups]
    );

    const loadingMoreRef = useRef(false);
    /** The next page of older completed to-dos ("Load more"). */
    const loadMore = useCallback(async () => {
        const next = windowRef.current?.nextDoneSince;
        if (!next || loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        try {
            await readAndShow(next);
        } finally {
            loadingMoreRef.current = false;
        }
    }, [readAndShow]);

    /** Have a linked to-do (or, without `itemId`, a linked day) on screen. Its day is read
     *  whole and stays so on later re-reads. A to-do that has moved is looked up by id.
     *  False when it cannot be had: deleted, someone else's, or the server is out of reach. */
    const revealTodo = useCallback(
        async (localDate: string, itemId?: number): Promise<boolean> => {
            const has = (list: TodoGroupProps[]) =>
                list.some((g) =>
                    itemId == null
                        ? g.localDate === localDate && !g.heldBack?.items
                        : g.items.some((i) => i.itemId === itemId)
                );
            if (has(groupsRef.current)) return true;
            const readDay = async (day: string) => {
                // Move to the end: the newest asked for are the ones kept.
                wholeDaysRef.current.delete(day);
                wholeDaysRef.current.add(day);
                const list = await readAndShow();
                // Not kept after a failure: a day the server refuses would fail every re-read.
                if (list === undefined) wholeDaysRef.current.delete(day);
                return list !== undefined && has(list);
            };
            if (await readDay(localDate)) return true;
            if (itemId == null) return false;
            const day = await loadTodoItemDay(accessTokenRef.current, itemId);
            return day !== undefined && day !== localDate && (await readDay(day));
        },
        [readAndShow]
    );

    /** What the `#` picker offers from: the list, plus recent completed to-dos not loaded. */
    const mentionGroups = useMemo(() => {
        if (mentionExtra.length === 0) return groups;
        const loaded = new Set(groups.flatMap((g) => (g.items ?? []).map((i) => i.itemId)));
        return [
            ...groups,
            ...mentionExtra.map((g) => ({
                ...g,
                items: g.items.filter((i) => !loaded.has(i.itemId)),
            })),
        ];
    }, [groups, mentionExtra]);

    // External invalidator: anything that mutates todos outside the
    // hook (currently the agent's to-do write tools, from Spotlight and
    // from the thread/note ask — see TODO_WRITE_TOOLS) dispatches
    // `window` event `todoChanged` so the pane catches up without a
    // manual reload.
    useEffect(() => {
        const handler = () => {
            void refresh();
        };
        window.addEventListener(TODO_CHANGED_EVENT, handler);
        return () => window.removeEventListener(TODO_CHANGED_EVENT, handler);
    }, [refresh]);

    // The server says this person's to-dos changed (`todo.changed`, MIP-1626): a to-do written over
    // MCP, by the in-app agent or from another device. Re-read the list, the tags and the reminders
    // (a new to-do can bring a tag and a reminder with it), without replacing what is being typed
    // (`todoPushSync`). Latest answer wins: an older, slower read never lands over a newer one.
    const pushSeqRef = useRef(0);
    /** Re-reads and applies. Returns false when the answer was NOT applied because the page changed
     *  under it (an edit made while the read was in flight, which the read cannot know about):
     *  the caller reads again rather than put an older snapshot over a newer edit. */
    const reloadAfterPush = useCallback(async (): Promise<boolean> => {
        if (!myself.userId || !myself.teamId) return true;
        const seq = ++pushSeqRef.current;
        const shown = groupsRef.current;
        // One loader failing must not discard the others, nor reject out of a fire-and-forget call.
        const [read, cats, reminders] = await Promise.all([
            readGroups(accessToken).catch(() => undefined),
            loadTodoCategories(accessToken, myself).catch(() => undefined),
            loadTodoReminders(accessToken).catch(() => undefined),
        ]);
        if (seq !== pushSeqRef.current) return true;
        if (groupsRef.current !== shown) return false;
        if (read?.commit()) setGroups((prev) => mergeFreshGroups(prev, read.groups));
        if (cats) setCategories((prev) => keepIfEqual(prev, cats));
        if (reminders) {
            setReminderByItemId((prev) => {
                const next = new Map(reminders.map((r) => [r.itemId, r]));
                const same =
                    next.size === prev.size &&
                    [...next].every(([id, r]) => keepIfEqual(prev.get(id), r) === prev.get(id));
                return same ? prev : next;
            });
        }
        return true;
    }, [accessToken, myself, readGroups]);
    const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const reloadAfterPushRef = useRef(reloadAfterPush);
    reloadAfterPushRef.current = reloadAfterPush;
    const teamIdRef = useRef(myself.teamId);
    teamIdRef.current = myself.teamId;
    useEffect(() => {
        const arm = () => {
            if (pushTimerRef.current !== null) clearTimeout(pushTimerRef.current);
            pushTimerRef.current = setTimeout(() => {
                pushTimerRef.current = null;
                // Still typing: wait for them to finish rather than replace the text.
                if (isTypingInTodoPane()) {
                    arm();
                    return;
                }
                void reloadAfterPushRef.current().then((applied) => {
                    if (!applied) arm();
                });
            }, PUSH_REFRESH_DELAY_MS);
        };
        const handler = (e: Event) => {
            const teamId = (e as CustomEvent<TodoChangedDetail | undefined>).detail?.teamId;
            // Another team's to-dos are not on this page.
            if (teamId && teamIdRef.current && teamId !== teamIdRef.current) return;
            arm();
        };
        window.addEventListener(V3_TODO_CHANGED_EVENT, handler);
        return () => {
            window.removeEventListener(V3_TODO_CHANGED_EVENT, handler);
            if (pushTimerRef.current !== null) clearTimeout(pushTimerRef.current);
            pushTimerRef.current = null;
        };
    }, []);

    return {
        groups,
        setGroups,
        categories,
        schedules,
        todayGroup,
        incompleteCount,
        isLoading,
        hasOlder: !!windowInfo?.nextDoneSince,
        olderItemCount: windowInfo?.older.items ?? 0,
        loadMore,
        revealTodo,
        mentionGroups,
        addItem,
        patchItem,
        moveItem,
        removeItem,
        addCategory,
        updateCategory,
        removeCategory,
        addSchedule,
        updateSchedule,
        removeSchedule,
        refresh,
        reminderByItemId: visibleReminders,
        setItemReminder,
        cancelItemReminder,
        refreshReminders,
    };
};
