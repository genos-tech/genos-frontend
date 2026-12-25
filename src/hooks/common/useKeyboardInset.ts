import { useEffect, useRef } from "react";

/**
 * Publishes how much of the viewport the on-screen keyboard is covering,
 * as the CSS variable `--keyboard-inset`.
 *
 * Why this is needed at all: on iOS the keyboard does NOT resize the
 * layout viewport. `window.innerHeight`, `100vh` and `100dvh` are all
 * unchanged while it's up, so a composer pinned to the bottom of a
 * full-height shell ends up *behind* the keyboard — you tap the input
 * and can't see what you're typing. iOS then tries to rescue the focused
 * field by scrolling the page itself, which is what makes the whole app
 * look like it slid out of place.
 *
 * `visualViewport` is the only API that reports the actually-visible
 * region, so the keyboard height is the gap between it and the layout
 * viewport. Layouts subtract `--mobile-bottom-inset` (see index.css),
 * which takes whichever is larger — this or the tab bar — because the
 * keyboard covers the tab bar too.
 */

const VAR_NAME = "--keyboard-inset";

/**
 * The attribute set on `<html>` while the keyboard is up (MIP-2870). The bottom tab bar hides on
 * it (`App.css`): the bar is chrome for navigating, not for typing, and with the keyboard up it
 * ate 60 of ~430 visible px. Not set for the 50-100px a collapsing browser toolbar reports, only
 * for a real keyboard, which is never shorter than this.
 */
export const KEYBOARD_OPEN_ATTR = "data-keyboard-open";
export const KEYBOARD_OPEN_MIN_PX = 120;

const NON_TYPING_INPUT_TYPES = new Set([
    "button",
    "checkbox",
    "color",
    "date",
    "datetime-local",
    "file",
    "hidden",
    "image",
    "month",
    "radio",
    "range",
    "reset",
    "submit",
    "time",
    "week",
]);

/**
 * True when focusing `el` raises the on-screen keyboard: a textarea, a typing `<input>`, or a
 * contenteditable (the note editor, the chat composer). Checkbox/radio/button/range/file and the
 * date/time pickers do not. A `<select>` is deliberately NOT here: iOS and Android open a picker
 * sheet for it, not the keyboard, and the tab bar is still useful (and the sheet covers it anyway).
 */
export const isTypingTarget = (el: Element | null): boolean => {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
    if (el instanceof HTMLInputElement) {
        return !NON_TYPING_INPUT_TYPES.has(el.type) && !el.readOnly && !el.disabled;
    }
    return el.isContentEditable || el.getAttribute("contenteditable") === "true";
};

/** A phone-width touch device: where a focused typing field hides the bottom tab bar. */
export const isPhoneTouch = (): boolean =>
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: none) and (pointer: coarse) and (max-width: 899.98px)").matches;

/**
 * `routeKey` (the pathname) clears the focus signal on navigation, so the bar can never stay
 * hidden on a screen the user moved to.
 */
export const useKeyboardInset = (routeKey?: string): void => {
    const clearFocusSignal = useRef<() => void>(() => {});

    useEffect(() => {
        if (typeof window === "undefined") return;
        const vv = window.visualViewport ?? undefined;
        const root = document.documentElement;

        // Two independent signals, the attribute is their OR:
        //  - focus: an editable element has focus (the only signal iOS gives reliably: the
        //    keyboard overlays the page and visualViewport can lag or barely move, notably in
        //    a Home Screen web app);
        //  - viewport: visualViewport is 120px+ shorter than the layout viewport (Android).
        let focusSignal = false;
        let viewportSignal = false;
        let raf = 0;

        const sync = () => {
            if (focusSignal || viewportSignal) root.setAttribute(KEYBOARD_OPEN_ATTR, "");
            else root.removeAttribute(KEYBOARD_OPEN_ATTR);
        };
        const resetFocus = () => {
            focusSignal = false;
            sync();
        };
        clearFocusSignal.current = resetFocus;

        const apply = () => {
            if (!vv) return;
            // `offsetTop` matters when the page is pinch-zoomed or iOS has
            // scrolled the visual viewport: without it, a shifted viewport
            // reads as a keyboard that isn't there.
            const covered = window.innerHeight - (vv.height + vv.offsetTop);
            // Small negative values show up from sub-pixel rounding; a few
            // stray pixels are not a keyboard.
            const inset = covered > 1 ? Math.round(covered) : 0;
            root.style.setProperty(VAR_NAME, `${inset}px`);
            const open = inset >= KEYBOARD_OPEN_MIN_PX;
            // The viewport grew back to full height after the keyboard was up (iOS "Done" can
            // leave focus in the field): the keyboard is gone whatever focus says.
            if (viewportSignal && inset === 0) focusSignal = false;
            viewportSignal = open;
            sync();
        };

        const onFocusIn = (e: FocusEvent) => {
            if (!isTypingTarget(e.target as Element | null) || !isPhoneTouch()) return;
            cancelAnimationFrame(raf);
            focusSignal = true;
            sync();
        };
        // Focus moving field to field fires focusout then focusin: decide on the next frame, by
        // where focus actually is, so the bar does not flicker back in between.
        const onFocusOut = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                if (!isTypingTarget(document.activeElement)) resetFocus();
            });
        };
        const onVisibility = () => {
            if (document.visibilityState === "hidden") resetFocus();
        };

        apply();
        vv?.addEventListener("resize", apply);
        // The visual viewport also *scrolls* under the layout viewport on
        // iOS while the keyboard animates in.
        vv?.addEventListener("scroll", apply);
        document.addEventListener("focusin", onFocusIn);
        document.addEventListener("focusout", onFocusOut);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", resetFocus);
        return () => {
            cancelAnimationFrame(raf);
            vv?.removeEventListener("resize", apply);
            vv?.removeEventListener("scroll", apply);
            document.removeEventListener("focusin", onFocusIn);
            document.removeEventListener("focusout", onFocusOut);
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", resetFocus);
            clearFocusSignal.current = () => {};
            root.style.removeProperty(VAR_NAME);
            root.removeAttribute(KEYBOARD_OPEN_ATTR);
        };
    }, []);

    useEffect(() => {
        // A field on the new screen may already hold focus (autofocus): then the keyboard is up.
        if (!isTypingTarget(document.activeElement)) clearFocusSignal.current();
    }, [routeKey]);
};
