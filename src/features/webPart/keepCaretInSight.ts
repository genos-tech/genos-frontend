/**
 * Scrolls the line being written back into sight when the keyboard takes more room (MIP-4030): it
 * comes up, the Japanese suggestions or the emoji make it taller. A browser follows the caret while
 * the person types, not when the box around it gets shorter.
 */
const CLEAR_PX = 8;
/** The page has taken its new height, and the editor's toolbar is in place. */
const SETTLE_MS = 150;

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
    const viewport = window.visualViewport;
    if (!viewport) return () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
        clearTimeout(timer);
        timer = setTimeout(revealCaret, SETTLE_MS);
    };
    viewport.addEventListener("resize", later);
    return () => {
        clearTimeout(timer);
        viewport.removeEventListener("resize", later);
    };
};
