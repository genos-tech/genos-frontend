/** Is the live connection up? What happens while it is not, this page does not hear. */
let live = false;
const listeners = new Set<() => void>();

export const isLive = (): boolean => live;

export const setLive = (value: boolean): void => {
    if (live === value) return;
    live = value;
    for (const listener of [...listeners]) listener();
};

export const onLiveChange = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};
