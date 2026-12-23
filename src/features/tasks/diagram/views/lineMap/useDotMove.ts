// Moving a task's dot to change its due date (MIP-3147), or its start handle to change the start
// date (MIP-3227): a mouse drag, a long press then drag on
// touch, or Shift with an arrow on the keyboard. The place is kept here while it moves and only
// a drop (or Enter) saves; nothing is sent on the way.
//
// Two places are kept (MIP-3158). `day` is the whole day the dot will land on: it is state, and
// the chain is worked out again when it changes. `at` is where the dot is drawn, with a fraction,
// so it stays under the pointer: it changes with every pixel, so only what draws it listens.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { toast } from "../../../../../components/ui/feedback/toastStore";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import type { EditableFields } from "../../types";
import { edgePush, isoOfDay } from "../../utils/lineMapGeometry";

/** The arrows that move a date from the keyboard, as assistive tech is told them. */
export const DATE_ARROWS = "Shift+ArrowLeft Shift+ArrowRight";
/** A finger rests this long on a dot before it moves; a swipe scrolls the map. */
export const LONG_PRESS_MS = 400;
/** A mouse must travel this far before a press is a drag, a finger may wobble this much. */
const DRAG_PX = 4;
const WOBBLE_PX = 8;
/** The fastest the map scrolls under a dot held at its edge. */
const EDGE_PX_PER_S = 300;
/** A dropped dot slides onto its day. */
const SETTLE_MS = 140;

export type DotMove = {
    taskId: number;
    /** The day it started on, and the day it is on now (days since 1970-01-01). */
    from: number;
    day: number;
    /** `saving`: dropped, waiting for the server; the dot stays where it was put. */
    by: "pointer" | "keys" | "saving";
};

/** Which of a task's two dates a mover writes. */
export type DateField = "dueDate" | "startDate";

type Options = {
    /** The due date unless said otherwise. */
    field?: DateField;
    /** The days the other date allows: a start stops at the due date, and the reverse. */
    boundsOf?: (taskId: number) => { min?: number | null; max?: number | null };
    /** The day the task's dot or handle is on now. */
    dayOf: (taskId: number) => number | null;
    /** The saved value of the date, null when none is set. */
    savedOf: (taskId: number) => string | null;
    canMove: (taskId: number) => boolean;
    onChange: (taskId: number, patch: EditableFields) => Promise<boolean>;
    /** The first day the map draws: a dot goes no further back. */
    minDay: number;
    /** A keyboard move was saved: the stop may be drawn anew and needs the focus back. */
    onKeysSaved?: (taskId: number) => void;
};

/** What a dot is dragged along: the map, or the ruler over a row of the phone list. */
export type DragTrack = {
    /** The day under the pointer now, with its fraction; null once the track is gone. */
    dayAt: (clientX: number) => number | null;
    /** The part of the screen the track shows in. */
    view: () => { left: number; right: number };
    /** Moves the view this far to the right (negative: left). */
    scrollBy: (px: number) => void;
};

const reducedMotion = (): boolean =>
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)")?.matches === true;

export const useDotMove = (options: Options) => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const [move, setMove] = useState<DotMove | null>(null);
    const moveRef = useRef<DotMove | null>(null);
    const commitMove = useCallback((next: DotMove | null) => {
        moveRef.current = next;
        setMove(next);
    }, []);
    // Where the dot is drawn. Null: on its day.
    const atRef = useRef<number | null>(null);
    const atListeners = useRef(new Set<(at: number | null) => void>());
    const setAt = useCallback((at: number | null) => {
        if (at === atRef.current) return;
        atRef.current = at;
        atListeners.current.forEach((tell) => tell(at));
    }, []);
    const at = useMemo(
        () => ({
            get: () => atRef.current,
            listen: (tell: (at: number | null) => void) => {
                atListeners.current.add(tell);
                return () => void atListeners.current.delete(tell);
            },
        }),
        []
    );
    const settling = useRef(0);
    /** Slides the dot from under the pointer onto `day`. */
    const settle = useCallback(
        (day: number, then?: () => void) => {
            cancelAnimationFrame(settling.current);
            const start = atRef.current;
            let t0: number | null = null;
            const step = (now: number) => {
                t0 ??= now;
                const p = Math.min(1, (now - t0) / SETTLE_MS);
                if (p < 1 && start != null) {
                    setAt(day + (start - day) * (1 - p) ** 3);
                    settling.current = requestAnimationFrame(step);
                    return;
                }
                setAt(null);
                then?.();
            };
            if (start == null || reducedMotion()) {
                setAt(null);
                then?.();
            } else settling.current = requestAnimationFrame(step);
        },
        [setAt]
    );
    /** The move is over: the dot is where the schedule says. */
    const endMove = useCallback(() => {
        cancelAnimationFrame(settling.current);
        setAt(null);
        commitMove(null);
    }, [commitMove, setAt]);
    /** Puts the dot back under the pointer after the map was drawn anew. */
    const followNow = useRef<() => void>(() => {});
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
        const { field = "dueDate", savedOf, onChange } = latest.current;
        const next = isoOfDay(m.day);
        const before = savedOf(m.taskId) || null;
        commitMove({ ...m, by: "saving" });
        // Dropped on the day it has: nothing to send.
        if (m.day === m.from || next === before?.slice(0, 10)) return settle(m.day, endMove);
        settle(m.day);
        const ok = await onChange(m.taskId, { [field]: next });
        endMove();
        if (m.by === "keys") latest.current.onKeysSaved?.(m.taskId);
        // A refused save: the dot is back and the dialog's banner says why.
        if (!ok) return;
        const words =
            field === "startDate"
                ? { set: text.startSet, moved: text.startMoved }
                : { set: text.dueSet, moved: text.dueMoved };
        toast.undoable(
            fmt(before ? words.moved : words.set, { date: dateText(next) }),
            () => void latest.current.onChange(m.taskId, { [field]: before }),
            { id: `line-map-${field}-${m.taskId}` }
        );
    }, [commitMove, dateText, endMove, settle, text]);

    /** A day, or a place between days, held inside what the other date allows. A date already
     *  on the wrong side of it may still move towards the right one. */
    const clamp = useCallback((m: DotMove, day: number): number => {
        const { minDay, boundsOf } = latest.current;
        const { min, max } = boundsOf?.(m.taskId) ?? {};
        let low = Math.min(m.from, minDay);
        if (min != null) low = Math.max(low, Math.min(min, m.from));
        const high = max == null ? Infinity : Math.max(max, m.from);
        return Math.min(Math.max(day, low), high);
    }, []);

    const cancel = useCallback(() => {
        release.current();
        if (moveRef.current && moveRef.current.by !== "saving") endMove();
    }, [endMove]);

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

    /**
     * A pointer goes down on a dot (or, upright, on a row). `onHold` hears a finger that was held
     * long enough to drag and lifted without moving (MIP-3180: a tap opens the task, so this is
     * how a phone gets the card).
     */
    const press = useCallback(
        (e: React.PointerEvent, taskId: number, track: DragTrack, onHold?: () => void) => {
            release.current();
            swallow.current = false;
            const touch = e.pointerType === "touch";
            // A held finger is heard on every dot, also one whose date cannot move.
            const movable = latest.current.canMove(taskId);
            if (e.button !== 0 || (!movable && !(touch && onHold))) return;
            let held = false;
            const x0 = e.clientX;
            const y0 = e.clientY;
            let started = false;
            let lastX = x0;
            let timer: number | undefined;
            let edge = 0;
            // How far into the dot it was picked up, in days: kept for the whole drag.
            let grab = 0;

            const follow = () => {
                const m = moveRef.current;
                if (!m || m.by !== "pointer") return;
                // Past the edge the dot waits at it, in view, while the map scrolls.
                const { left, right } = track.view();
                const under = track.dayAt(Math.max(left, Math.min(lastX, right)));
                // The map was swapped under the pointer (a phone turned): nothing to measure.
                if (under == null) return cancel();
                const held = under - grab;
                // The handle stops at the other date.
                const { min, max } = latest.current.boundsOf?.(m.taskId) ?? {};
                setAt(min != null || max != null ? clamp(m, held) : held);
                const day = clamp(m, Math.round(held));
                if (day !== m.day) commitMove({ ...m, day });
            };
            const start = () => {
                held = !movable;
                if (held) return;
                const day = latest.current.dayOf(taskId);
                const under = track.dayAt(x0);
                started = day != null && under != null && begin(taskId, "pointer") != null;
                if (!started) return;
                grab = under! - day!;
                followNow.current = follow;
                window.addEventListener("scroll", follow, true);
                let before = performance.now();
                const tick = (now: number) => {
                    const seconds = Math.min(0.05, Math.max(0, now - before) / 1000);
                    before = now;
                    const push = edgePush(lastX, x0, track.view());
                    if (push) {
                        track.scrollBy(push * EDGE_PX_PER_S * seconds);
                        follow();
                    }
                    edge = requestAnimationFrame(tick);
                };
                edge = requestAnimationFrame(tick);
                follow();
            };
            let farthest = 0;
            const onMove = (ev: PointerEvent) => {
                lastX = ev.clientX;
                const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
                farthest = Math.max(farthest, far);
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
                // Held and lifted where it was (a finger wobbles): the card, not a date change
                // and not a tap.
                if (onHold && touch && (held || (started && farthest <= WOBBLE_PX))) {
                    swallowNextClick();
                    if (started) cancel();
                    return onHold();
                }
                if (!started) return;
                if (track.dayAt(lastX) == null) return cancel();
                // A click that slipped a few pixels stays a click.
                const m = moveRef.current;
                if (m && (m.day !== m.from || farthest > WOBBLE_PX)) swallowNextClick();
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
                cancelAnimationFrame(edge);
                followNow.current = () => {};
                window.removeEventListener("scroll", follow, true);
                window.removeEventListener("pointermove", onMove, true);
                window.removeEventListener("pointerup", onUp, true);
                window.removeEventListener("pointercancel", onCancel, true);
                window.removeEventListener("blur", onCancel);
                window.removeEventListener("keydown", onKey, true);
                window.removeEventListener("contextmenu", hold, true);
                release.current = () => {};
            };
            // Captured: the dialog around the map keeps its pointer events from reaching the
            // window, and a release that is never heard leaves the dot stuck to the pointer.
            window.addEventListener("pointermove", onMove, true);
            window.addEventListener("pointerup", onUp, true);
            window.addEventListener("pointercancel", onCancel, true);
            window.addEventListener("blur", onCancel);
            window.addEventListener("keydown", onKey, true);
            window.addEventListener("contextmenu", hold, true);
            release.current = done;
            if (touch) timer = window.setTimeout(start, LONG_PRESS_MS);
        },
        [begin, cancel, clamp, commitMove, save, setAt, swallowNextClick]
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
                commitMove({ ...m!, day: clamp(m!, m!.day + (later ? 1 : -1)) });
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
        [begin, cancel, clamp, commitMove, save]
    );

    /** Leaving the stop ends a keyboard move without saving. */
    const onBlur = useCallback(() => {
        if (moveRef.current?.by === "keys") endMove();
    }, [endMove]);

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

    useEffect(
        () => () => {
            release.current();
            cancelAnimationFrame(settling.current);
        },
        []
    );
    const refollow = useCallback(() => followNow.current(), []);

    return { move, at, refollow, press, onKey, onBlur, cancel, swallowed, dateText, keepStill };
};

export type DotMoveApi = ReturnType<typeof useDotMove>;

/** Where the moving dot is drawn (a day, with its fraction); null when it is on its day. */
export const useDotAt = ({ at }: DotMoveApi): number | null => {
    const [value, setValue] = useState(at.get);
    useEffect(() => {
        // It may have moved between this render and now.
        setValue(at.get());
        return at.listen(setValue);
    }, [at]);
    return value;
};
