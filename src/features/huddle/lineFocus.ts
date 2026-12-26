/**
 * The keyboard after the call window closes: the line's "Open call window" takes it, unless
 * something else did.
 */
let wanted = false;

export const giveLineTheFocus = (): void => {
    wanted = true;
};

/** Called by the line once its button is in the page. */
export const takeLineFocus = (button: HTMLElement | null): void => {
    if (!wanted || !button) return;
    wanted = false;
    const now = document.activeElement;
    if (!now || now === document.body) button.focus({ preventScroll: true });
};
