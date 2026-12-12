// "The link modal has closed" (MIP-3180), for a view under it that shows what may have been
// edited in it: the task graph reads itself again.
const listeners = new Set<() => void>();

export const emitUrlLinkModalClosed = (): void => listeners.forEach((listener) => listener());

export const onUrlLinkModalClosed = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};
