import { useEffect, useRef } from "react";
import { VirtuosoHandle } from "react-virtuoso";

import { TaskCommentProps } from "../../../types/tasks";
import { smoothScrollBehavior } from "../../../utils/motion";
import { taskCommentKey } from "../services/deleteTaskComment";

export const useScrollToBottomOnNewTaskComment = (
    virtuosoRef: React.RefObject<VirtuosoHandle>,
    taskComments: TaskCommentProps[],
    scrollToBottom: boolean
) => {
    // Read at effect time: the effect is keyed on the comment list alone, so a
    // flag flip must not re-run it (and scroll) by itself.
    const scrollToBottomRef = useRef(scrollToBottom);
    scrollToBottomRef.current = scrollToBottom;
    useEffect(() => {
        const virtuoso = virtuosoRef.current;
        if (virtuoso === null || scrollToBottomRef.current === false) {
            return;
        } else {
            setTimeout(() => {
                virtuoso.scrollToIndex({
                    index: "LAST",
                    behavior: "auto",
                });
            }, 300); // wait 300ms
        }
    }, [taskComments, virtuosoRef]);
};

/**
 * Deep-link helper: when `focusedCommentId` is set (from the URL's
 * `comment/:commentId` segment), scroll the Virtuoso list so that
 * comment is visible and centered. The 300 ms delay matches the
 * sibling hook above and gives Virtuoso time to mount its rows after
 * the comment list reloads. No-ops when the id is missing or not in
 * the current `taskComments` slice (deep link aimed at a comment we
 * haven't loaded yet). Scrolls once per id: a new comment, a reaction or
 * an edit must not pull a reader back to the linked one (MIP-2543).
 */
export const useScrollToTaskCommentByCommentId = (
    virtuosoRef: React.RefObject<VirtuosoHandle>,
    taskComments: TaskCommentProps[],
    focusedCommentId: number | undefined
) => {
    const scrolledToRef = useRef<number | undefined>(undefined);
    useEffect(() => {
        if (focusedCommentId === undefined) {
            scrolledToRef.current = undefined;
            return;
        }
        if (scrolledToRef.current === focusedCommentId) return;
        const index = taskComments.findIndex((c) => c.commentId === focusedCommentId);
        if (index === -1) return;
        const timer = setTimeout(() => {
            scrolledToRef.current = focusedCommentId;
            virtuosoRef.current?.scrollToIndex({
                index,
                align: "center",
                behavior: smoothScrollBehavior(),
            });
        }, 300);
        return () => clearTimeout(timer);
        // `taskComments` is included so a deep link that lands before
        // the list has loaded still scrolls once the comments arrive.
    }, [focusedCommentId, taskComments, virtuosoRef]);
};

/** Time for the list to have scrolled itself to the comment (the hook above) and drawn its row. */
const REVEAL_DELAY_MS = 900;
const REVEAL_TRIES = 4;
const POINTER_SCROLLS = ["wheel", "touchmove", "pointerdown"] as const;
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

/**
 * Bring the focused comment into view of every scroller AROUND the list, up to the dialog or the
 * page. The list hook above only scrolls the list itself, which on a task page (MIP-4148) and in a
 * preview modal (MIP-1755) can sit below the fold. Not `scrollIntoView`: that also scrolls
 * `overflow: hidden` boxes and would shift the dialog. Once per id, like the list scroll, and not
 * at all for a row already in view or once the person has started to use those boxes themselves.
 *
 * `revealedRef` is what was already brought into view (or was clicked, which is not a link being
 * followed). It belongs to the caller that outlives the list: a tab panel unmounts the list, and
 * coming back to it must not move the page again.
 */
export const useRevealFocusedComment = (
    scrollerRef: React.RefObject<HTMLElement | null>,
    taskComments: TaskCommentProps[],
    focusedCommentId: number | undefined,
    revealedRef: React.MutableRefObject<string | undefined>
) => {
    useEffect(() => {
        if (focusedCommentId === undefined) {
            revealedRef.current = undefined;
            return;
        }
        const target = taskComments.find((c) => c.commentId === focusedCommentId);
        if (!target) return;
        // Comment numbers start again on every task, and one list serves task after task.
        const key = taskCommentKey(target.taskId, focusedCommentId);
        if (revealedRef.current === key) return;
        const around = () => {
            const boxes: HTMLElement[] = [];
            for (
                let box = scrollerRef.current?.parentElement;
                box && box.getAttribute("role") !== "dialog";
                box = box.parentElement
            ) {
                const { overflowY } = getComputedStyle(box);
                if (/auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight)
                    boxes.push(box);
            }
            return boxes;
        };
        let tries = REVEAL_TRIES;
        let timer: ReturnType<typeof setTimeout>;
        const listening = { capture: true, passive: true };
        const giveUp = (event: Event) => {
            if (!around().some((box) => box.contains(event.target as Node))) return;
            revealedRef.current = key;
            stop();
        };
        // A scroll key moves whatever has the focus, often the page itself.
        const giveUpOnKey = (event: KeyboardEvent) => {
            if (!SCROLL_KEYS.has(event.key)) return;
            revealedRef.current = key;
            stop();
        };
        // Listened for only while the move is still to come. `pointerdown` is a scrollbar drag.
        const stop = () => {
            clearTimeout(timer);
            for (const type of POINTER_SCROLLS)
                window.removeEventListener(type, giveUp, listening);
            window.removeEventListener("keydown", giveUpOnKey, listening);
        };
        const reveal = () => {
            const row = scrollerRef.current?.querySelector<HTMLElement>("[data-comment-focused]");
            // A slow device may still be scrolling the list: the row is not drawn yet.
            if (!row) {
                if (--tries > 0) timer = setTimeout(reveal, REVEAL_DELAY_MS);
                else stop();
                return;
            }
            revealedRef.current = key;
            stop();
            for (const box of around()) {
                const rowBox = row.getBoundingClientRect();
                const view = box.getBoundingClientRect();
                if (rowBox.top >= view.top && rowBox.bottom <= view.bottom) continue;
                // A row taller than the view shows its top; a shorter one sits in the middle.
                const space = Math.max(0, (view.height - rowBox.height) / 2);
                box.scrollBy({
                    top: rowBox.top - view.top - space,
                    behavior: smoothScrollBehavior(),
                });
            }
        };
        for (const type of POINTER_SCROLLS) window.addEventListener(type, giveUp, listening);
        window.addEventListener("keydown", giveUpOnKey, listening);
        timer = setTimeout(reveal, REVEAL_DELAY_MS);
        return stop;
    }, [focusedCommentId, taskComments, scrollerRef, revealedRef]);
};
