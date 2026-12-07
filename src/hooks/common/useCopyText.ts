import { useCallback, useEffect, useRef, useState } from "react";

export const COPIED_MS = 1500;

/** Select a node's text, the fallback when the clipboard is unavailable or refuses. */
export const selectText = (node: HTMLElement | null) => {
    if (!node) return;
    try {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(node);
        selection?.removeAllRanges();
        selection?.addRange(range);
    } catch {
        // Nothing more to do: the text is still on screen and selectable by hand.
    }
};

export type CopyState = "idle" | "copied" | "failed";

/**
 * Copy `text`, or (clipboard missing, blocked in an iframe or a plain-http page, or
 * refused) select it in `ref` and report "failed", so the person can press the keys
 * themselves. `state` is "copied" for COPIED_MS after a successful copy.
 */
export const useCopyText = (text: string) => {
    const ref = useRef<HTMLElement | null>(null);
    const [state, setState] = useState<CopyState>("idle");
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const copy = useCallback(async () => {
        window.clearTimeout(timer.current);
        try {
            if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
            await navigator.clipboard.writeText(text);
            setState("copied");
            timer.current = window.setTimeout(() => setState("idle"), COPIED_MS);
        } catch {
            selectText(ref.current);
            setState("failed");
        }
    }, [text]);

    return { ref, state, copy };
};
