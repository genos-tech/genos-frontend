/**
 * Which layers have a loading frame (`ModalLoadingFallback`) on screen right now. A dialog that
 * mounts on such a layer is taking the frame's place, so it must not play its enter animation:
 * that starts from transparent, and the dialog would blink at the hand-over (MIP-2815).
 */
const shown = new Map<number, number>();

export const addStandIn = (layer: number) => {
    shown.set(layer, (shown.get(layer) ?? 0) + 1);
    return () => {
        const left = (shown.get(layer) ?? 1) - 1;
        if (left > 0) shown.set(layer, left);
        else shown.delete(layer);
    };
};

export const hasStandIn = (layer: number) => shown.has(layer);
