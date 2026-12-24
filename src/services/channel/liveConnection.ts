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

/** A silence longer than this between two words of the server: the page may have missed things. */
const SILENCE_MS = 60_000;
let heardAt = 0;
let silentFrom = 0;
let silentTo = 0;

/** The server was just heard: it connected, or it pinged. */
export const noteHeard = (): void => {
    const now = Date.now();
    if (heardAt && now - heardAt > SILENCE_MS) {
        silentFrom = heardAt;
        silentTo = now;
    }
    heardAt = now;
};

/** From when on this page may not have heard everything. A computer that wakes can be handed a ping
 *  from before it slept, so the last silence counts for a while. 0: nothing was heard yet. */
export const heardUntil = (): number =>
    silentFrom && Date.now() - silentTo < SILENCE_MS ? silentFrom : heardAt;

/** Test seam. */
export const resetHeardForTests = (): void => {
    heardAt = silentFrom = silentTo = 0;
};
