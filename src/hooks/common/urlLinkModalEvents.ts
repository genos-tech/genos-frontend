// "The link modal has closed" (MIP-3180), for a view under it that shows what may have been
// edited in it: the task graph reads itself again.
const listeners = new Set<() => void>();

export const emitUrlLinkModalClosed = (): void => listeners.forEach((listener) => listener());

export const onUrlLinkModalClosed = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};

/** Runs `then` once, at the next press or key anywhere; returns a way to take it back. */
export const onNextInput = (then: () => void): (() => void) => {
    const stop = () => {
        window.removeEventListener("pointerdown", heard, true);
        window.removeEventListener("keydown", heard, true);
    };
    const heard = () => {
        stop();
        then();
    };
    window.addEventListener("pointerdown", heard, true);
    window.addEventListener("keydown", heard, true);
    return stop;
};
