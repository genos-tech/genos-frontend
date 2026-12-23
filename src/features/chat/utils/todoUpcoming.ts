import { TodoGroupProps } from "../../../types/chat";

/**
 * The To-do pane folds every day after today behind one "Upcoming" row (MIP-3412), so a long
 * list of planned days never pushes today's list out of view.
 *
 * Two things live here: the pure split of the day list into rows, and the one way for other
 * code to open the fold and bring a day into view.
 */

const STORAGE_KEY = "genos-todo-upcoming-open:v1";

/** Name of the window event the pane listens to. Use `requestTodoDayReveal`, not this. */
export const TODO_REVEAL_DAY_EVENT = "todoRevealDay";

export type TodoRevealDayDetail = { localDate: string };

/**
 * Open "Upcoming" if the day is folded in it, scroll the pane to that day and flash it, in every
 * To-do pane that is mounted (the page and the dialog alike). Safe to call before the day exists:
 * the pane waits a few seconds for the day to arrive (a to-do just created or moved into it).
 *
 * This is the one way in for everything that puts a to-do on a future day: "Start tomorrow",
 * "Move to tomorrow", "Move to a day...", the toast's "Show". A day that is not folded (today, a
 * past day) is just scrolled to. Links, Spotlight and Inbox need none of this: they already
 * reach the pane through the `openTodoPane` event (or the `focusTarget` prop) and the pane opens
 * Upcoming for a future target on its own.
 */
export const requestTodoDayReveal = (localDate: string): void => {
    window.dispatchEvent(
        new CustomEvent<TodoRevealDayDetail>(TODO_REVEAL_DAY_EVENT, {
            detail: { localDate },
        })
    );
};

/** The choice kept on this device: open (true) or folded (false, the default). */
export const readUpcomingOpen = (): boolean => {
    try {
        return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return false;
    }
};

export const writeUpcomingOpen = (open: boolean): void => {
    try {
        window.localStorage.setItem(STORAGE_KEY, open ? "1" : "0");
    } catch {
        // Private mode / quota: the fold still works until the page reloads.
    }
};

/** True for a day after `today` (both `YYYY-MM-DD`, so text order is date order). */
export const isFutureDay = (localDate: string, today: string): boolean => localDate > today;

export type TodoListRow =
    | { kind: "day"; key: string; group: TodoGroupProps }
    | { kind: "upcoming"; key: "upcoming"; days: number; todos: number };

/**
 * The rows the list draws. Every future day with something in it is taken out of its place and
 * stands behind one "upcoming" row put where the first of them was, so today stays the first day
 * card in view. Open, the days follow that row in their own order. A future day with nothing in it
 * (a tag filter that matches none of its to-dos) is left out: it would only add rows to open.
 */
export const buildTodoRows = (
    groups: readonly TodoGroupProps[],
    today: string,
    open: boolean
): TodoListRow[] => {
    const upcoming = groups.filter((g) => isFutureDay(g.localDate, today) && g.items.length > 0);
    const rows: TodoListRow[] = [];
    let placed = false;
    for (const group of groups) {
        if (!isFutureDay(group.localDate, today)) {
            rows.push({ kind: "day", key: `todo-group-${group.groupId}`, group });
            continue;
        }
        if (group.items.length === 0 || placed) continue;
        placed = true;
        rows.push({
            kind: "upcoming",
            key: "upcoming",
            days: upcoming.length,
            todos: upcoming.reduce((sum, g) => sum + g.items.length, 0),
        });
        if (open) {
            for (const g of upcoming) {
                rows.push({ kind: "day", key: `todo-group-${g.groupId}`, group: g });
            }
        }
    }
    return rows;
};
