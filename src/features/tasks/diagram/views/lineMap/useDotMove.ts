// Moving a task's dot to change its due date (MIP-3147): a mouse drag, a long press then drag on
// touch, or Shift with an arrow on the keyboard. The place is kept here while it moves and only
// a drop (or Enter) saves; nothing is sent on the way.
import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "../../../../../components/ui/feedback/toastStore";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import type { EditableFields } from "../../types";
import { isoOfDay } from "../../utils/lineMapGeometry";

/** A finger rests this long on a dot before it moves; a swipe scrolls the map. */
export const LONG_PRESS_MS = 400;
/** A mouse must travel this far before a press is a drag, a finger may wobble this much. */
const DRAG_PX = 4;
const WOBBLE_PX = 8;
/** Near the edge of the scrolled map, it scrolls on by this much. */
const EDGE_PX = 40;
const EDGE_STEP_PX = 12;
const EDGE_EVERY_MS = 50;

export type DotMove = {
    taskId: number;
    /** The day it started on, and the day it is on now (days since 1970-01-01). */
    from: number;
    day: number;
    /** `saving`: dropped, waiting for the server; the dot stays where it was put. */
    by: "pointer" | "keys" | "saving";
};

type Options = {
    /** The day the task's dot is on now. */
    dayOf: (taskId: number) => number | null;
    dueOf: (taskId: number) => string | null;
    canMove: (taskId: number) => boolean;
    onChange: (taskId: number, patch: EditableFields) => Promise<boolean>;
    /** The first day the map draws: a dot goes no further back. */
    minDay: number;
    /** A keyboard move was saved: the stop may be drawn anew and needs the focus back. */
    onKeysSaved?: (taskId: number) => void;
};

export type PressOptions = {
    /** What the pointer is measured against; it may grow or scroll while dragging. */
    surface: Element;
    pxPerDay: number;
    rtl: boolean;
};

export const useDotMove = (options: Options) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const [move, setMove] = useState<DotMove | null>(null);
    const moveRef = useRef<DotMove | null>(null);
    const commitMove = useCallback((next: DotMove | null) => {
        moveRef.current = next;
        setMove(next);
    }, []);
    /** Removes the listeners of the pointer now down. */
    const release = useRef<() => void>(() => {});
    /** True just after a drag or cancel: the click that follows the same press is not a pick. */
    const swallow = useRef(false);
    const swallowNextClick = useCallback(() => {
        swallow.current = true;
        // The click of this press arrives before any timer.
        window.setTimeout(() => (swallow.current = false), 0);
    }, []);
    // The latest props for the handlers on `window`.
    const latest = useRef(options);
    latest.current = options;

    const dateText = useCallback((iso: string) => formatMonthDay(iso, locale) ?? iso, [locale]);

    const save = useCallback(async () => {
        const m = moveRef.current;
        if (!m || m.by === "saving") return;
        const { dueOf, onChange } = latest.current;
        const next = isoOfDay(m.day);
        const before = dueOf(m.taskId) || null;
        if (m.day === m.from || next === before?.slice(0, 10)) return commitMove(null);
        commitMove({ ...m, by: "saving" });
        const ok = await onChange(m.taskId, { dueDate: next });
        commitMove(null);
        if (m.by === "keys") latest.current.onKeysSaved?.(m.taskId);
        // A refused save: the dot is back and the dialog's banner says why.
        if (!ok) return;
        toast.undoable(
            fmt(before ? text.dueMoved : text.dueSet, { date: dateText(next) }),
            () => void latest.current.onChange(m.taskId, { dueDate: before }),
            { id: `line-map-due-${m.taskId}` }
        );
    }, [commitMove, dateText, text.dueMoved, text.dueSet]);

    const cancel = useCallback(() => {
        release.current();
        if (moveRef.current && moveRef.current.by !== "saving") commitMove(null);
    }, [commitMove]);

    const begin = useCallback(
        (taskId: number, by: DotMove["by"]): DotMove | null => {
            const { dayOf, canMove } = latest.current;
            if (moveRef.current?.by === "saving" || !canMove(taskId)) return null;
            const day = dayOf(taskId);
            if (day == null) return null;
            const next: DotMove = { taskId, from: day, day, by };
            commitMove(next);
            return next;
        },
        [commitMove]
    );

    /** A pointer goes down on a dot (or, upright, on a row). */
    const press = useCallback(
        (e: React.PointerEvent, taskId: number, { surface, pxPerDay, rtl }: PressOptions) => {
            release.current();
            swallow.current = false;
            if (e.button !== 0 || !latest.current.canMove(taskId)) return;
            const touch = e.pointerType === "touch";
            const x0 = e.clientX;
            const y0 = e.clientY;
            // Measured from the side time starts on, so a map that grows or scrolls does not
            // move the day under the pointer.
            const along = (clientX: number) => {
                const box = surface.getBoundingClientRect();
                return rtl ? box.right - clientX : clientX - box.left;
            };
            const origin = along(x0);
            let started = false;
            let lastX = x0;
            let timer: number | undefined;
            let edge: number | undefined;

            const follow = () => {
                const m = moveRef.current;
                if (!m || m.by !== "pointer") return;
                // The map was swapped under the pointer (a phone turned): nothing to measure.
                if (!surface.isConnected) return cancel();
                const day = Math.max(
                    Math.min(m.from, latest.current.minDay),
                    m.from + Math.round((along(lastX) - origin) / pxPerDay)
                );
                if (day !== m.day) commitMove({ ...m, day });
            };
            const scroller = surface.closest<HTMLElement>("[data-linemap-scroll]");
            const nearEdge = () => {
                if (!scroller) return 0;
                const box = scroller.getBoundingClientRect();
                if (box.width === 0) return 0;
                if (lastX > box.right - EDGE_PX) return EDGE_STEP_PX;
                return lastX < box.left + EDGE_PX ? -EDGE_STEP_PX : 0;
            };
            const start = () => {
                started = begin(taskId, "pointer") != null;
                if (!started) return;
                edge = window.setInterval(() => {
                    const by = nearEdge();
                    if (!by || !scroller) return;
                    scroller.scrollLeft += by;
                    follow();
                }, EDGE_EVERY_MS);
            };
            const onMove = (ev: PointerEvent) => {
                lastX = ev.clientX;
                const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
                if (!started) {
                    // A finger that travels before the long press is a swipe.
                    if (touch) {
                        if (far > WOBBLE_PX) done();
                        return;
                    }
                    if (far <= DRAG_PX) return;
                    start();
                }
                follow();
            };
            const onUp = () => {
                done();
                if (!started) return;
                if (!surface.isConnected) return cancel();
                // A click that slipped a few pixels stays a click.
                const m = moveRef.current;
                if (m && m.day !== m.from) swallowNextClick();
                void save();
            };
            const onCancel = () => {
                done();
                if (started) cancel();
            };
            const onKey = (ev: KeyboardEvent) => {
                if (ev.key !== "Escape" || !started) return;
                // The dialog around the map stays open.
                ev.preventDefault();
                ev.stopPropagation();
                // The button is still down: its release must not pick the task either.
                window.addEventListener("pointerup", swallowNextClick, {
                    capture: true,
                    once: true,
                });
                onCancel();
            };
            // Once a finger drags, no menu opens under it (`keepStill` holds the scroll).
            const hold = (ev: Event) => {
                if (started) ev.preventDefault();
            };
            const done = () => {
                window.clearTimeout(timer);
                window.clearInterval(edge);
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp, true);
                window.removeEventListener("pointercancel", onCancel);
                window.removeEventListener("blur", onCancel);
                window.removeEventListener("keydown", onKey, true);
                window.removeEventListener("contextmenu", hold, true);
                release.current = () => {};
            };
            window.addEventListener("pointermove", onMove);
            // Capture: the dialog stops pointerup at its root (ModalFrame), so a bubbling
            // listener on the window never hears the release.
            window.addEventListener("pointerup", onUp, true);
            window.addEventListener("pointercancel", onCancel);
            window.addEventListener("blur", onCancel);
            window.addEventListener("keydown", onKey, true);
            window.addEventListener("contextmenu", hold, true);
            release.current = done;
            if (touch) timer = window.setTimeout(start, LONG_PRESS_MS);
        },
        [begin, cancel, commitMove, save, swallowNextClick]
    );

    /**
     * The keys of a focused stop. Shift with an arrow starts a move; arrows then move a day,
     * Enter saves and Escape cancels. True when the key was used here.
     */
    const onKey = useCallback(
        (e: React.KeyboardEvent, taskId: number, rtl: boolean): boolean => {
            const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
            let m = moveRef.current;
            const moving = m?.by === "keys" && m.taskId === taskId;
            if (!moving) {
                if (!arrow || !e.shiftKey) return false;
                e.preventDefault();
                m = begin(taskId, "keys");
                if (!m) return true;
            }
            if (arrow) {
                e.preventDefault();
                const later = (e.key === "ArrowRight") !== rtl;
                const day = m!.day + (later ? 1 : -1);
                commitMove({
                    ...m!,
                    day: Math.max(Math.min(m!.from, latest.current.minDay), day),
                });
            } else if (e.key === "Enter") {
                e.preventDefault();
                void save();
            } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                cancel();
            } else if (e.key === " " || e.key === "ArrowUp" || e.key === "ArrowDown") {
                // Mid-move these would pick or walk away.
                e.preventDefault();
            } else {
                return false;
            }
            return true;
        },
        [begin, cancel, commitMove, save]
    );

    /** Leaving the stop ends a keyboard move without saving. */
    const onBlur = useCallback(() => {
        if (moveRef.current?.by === "keys") commitMove(null);
    }, [commitMove]);

    /** For a click handler: true when this click ends a drag. */
    const swallowed = useCallback(() => {
        const was = swallow.current;
        swallow.current = false;
        return was;
    }, []);

    /**
     * For the box the dots are in. The browser decides when a finger lands whether its moves can
     * be stopped, so this listener is there beforehand: a drag then does not scroll the page.
     */
    const keepStill = useCallback((el: Element | null) => {
        if (!el) return;
        const hold = (ev: Event) => {
            if (moveRef.current?.by === "pointer") ev.preventDefault();
        };
        el.addEventListener("touchmove", hold, { passive: false });
        return () => el.removeEventListener("touchmove", hold);
    }, []);

    useEffect(() => () => release.current(), []);

    return { move, press, onKey, onBlur, cancel, swallowed, dateText, keepStill };
};

export type DotMoveApi = ReturnType<typeof useDotMove>;
