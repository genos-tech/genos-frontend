/**
 * Scrolls the line being written into sight above the keyboard and the toolbar (MIP-4030): after a
 * tap on it, and when the keyboard takes more room (Japanese suggestions, emoji). A browser follows
 * the caret while the person types, not when the box around it gets shorter.
 */
const CLEAR_PX = 8;
/**
 * When to look: once the keyboard has started, when it is up and the toolbar is in place, and once
 * more for a slow phone. A look that finds the line in sight does nothing.
 */
const LOOKS_MS = [150, 450, 900];

const scrolls = (box: Element): boolean =>
    box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY);

export const revealCaret = (): void => {
    const selection = window.getSelection();
    const node = selection?.rangeCount ? selection.focusNode : null;
    const line = node instanceof Element ? node : node?.parentElement;
    if (!selection || !line?.closest('[contenteditable="true"]')) return;
    const caret = selection.getRangeAt(0).cloneRange();
    caret.setStart(node!, selection.focusOffset);
    caret.collapse(true);
    // An empty line has no box for the caret itself.
    const at = caret.getClientRects()[0] ?? line.getBoundingClientRect();
    for (let box: Element | null = line; box; box = box.parentElement) {
        if (!scrolls(box)) continue;
        const under = at.bottom + CLEAR_PX - box.getBoundingClientRect().bottom;
        if (under > 0) box.scrollTop += under;
        return;
    }
};

export const keepCaretInSight = (): (() => void) => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const stopLooking = () => timers.forEach(clearTimeout);
    const later = () => {
        stopLooking();
        timers = LOOKS_MS.map((ms) => setTimeout(revealCaret, ms));
    };
    // A tap on a line, a move of the caret, and a keyboard that takes more room.
    const events: [EventTarget | null | undefined, string][] = [
        [window.visualViewport, "resize"],
        [document, "focusin"],
        [document, "selectionchange"],
    ];
    events.forEach(([of, type]) => of?.addEventListener(type, later));
    return () => {
        stopLooking();
        events.forEach(([of, type]) => of?.removeEventListener(type, later));
    };
};
