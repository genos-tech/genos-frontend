/**
 * Where a text that was not sent goes back to (MIP-3694, MIP-3755), and where a dropped file goes
 * once uploaded (MIP-3773).
 *
 * A message box is reused from one chat, thread or task to the next, and can be closed and opened
 * again, while a send is still in flight. So the answer does not go to "the box that sent it" but
 * to whichever box shows that draft by then, or to the stored draft when none does.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- the editor's raw block array, as everywhere */

/** `atEnd`: not a text coming back but a file arriving, which goes after what is there. */
type Box = (blocks: any[], atEnd?: boolean) => void;

/** Usually one box per draft; more when two show the same chat, and the newest answers. */
const openBoxes = new Map<string, Set<Box>>();

/** A box on screen for a draft. Returns its removal. */
export const openBox = (draftKey: string, box: Box) => {
    const boxes = openBoxes.get(draftKey) ?? new Set<Box>();
    openBoxes.set(draftKey, boxes.add(box));
    return () => {
        boxes.delete(box);
        if (boxes.size === 0) openBoxes.delete(draftKey);
    };
};

export const boxShowing = (draftKey: string): Box | undefined =>
    [...(openBoxes.get(draftKey) ?? [])].pop();

let sends = 0;
/** Numbers the sends of every composer, oldest first. */
export const nextSend = () => (sends += 1);

/** Which send each block that came back was from, so two of them keep the order they had. */
const sendOfBlock = new Map<string, number>();

/** A copy of a sent body, as plain data (live editor blocks cannot be inserted again), known as
 *  coming from send number `send`. */
export const unsentCopy = (blocks: any[], send: number): any[] => {
    const copy: any[] = JSON.parse(JSON.stringify(blocks));
    copy.forEach((block) => sendOfBlock.set(block.id, send));
    return copy;
};

/** Where `unsent` goes in what has been written since: after anything from an earlier send, in
 *  front of the rest. */
export const placeOfUnsent = (unsent: any[], since: any[]): number => {
    const send = sendOfBlock.get(unsent[0]?.id) ?? Infinity;
    let at = 0;
    while (at < since.length && (sendOfBlock.get(since[at].id) ?? Infinity) < send) at += 1;
    return at;
};

export const withUnsent = (unsent: any[], since: any[]): any[] => {
    const at = placeOfUnsent(unsent, since);
    return [...since.slice(0, at), ...unsent, ...since.slice(at)];
};
