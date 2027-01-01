/**
 * Which cards this browser has shown, so the page raises its own only when none came (MIP-3654).
 *
 * A page's card and a service worker's card never replace each other, not even with the same tag:
 * the browser keeps two kinds (tested in Chrome 159). So the two sides may not both show an event
 * and rely on the tag. The rule: the push shows the card, and the page waits for word that it did.
 * The word is the `push-received` message the worker sends to every open tab. If none comes (push
 * is broken, expired, or the server had a reason not to send), the page raises the card.
 */

/** Longer than a push takes; short enough that a late card is still news. */
export const PUSH_WAIT_MS = 6_000;
/** The activity that says "this person is in the thread" follows its message at once. */
export const ACTIVITY_WAIT_MS = 1_000;
/** For the messages of a page that was asleep to arrive. */
const AWAKE_MS = 1_000;
/** The tag of a chat's push names the chat, not the message: only a fresh one counts. */
const FRESH_MS = 10_000;
const KEEP_MS = 60 * 60 * 1000;
const KEEP_MAX = 300;

/** What tells the push of an event apart. */
export interface CardKey {
    /** The tag, where page and server build the same one. */
    tag: string;
    /** The id the push's tag ends with, where only that is shared (`mention_chat:<id>`). */
    pushKey?: string;
    /** The chat message the event is about, if one is. */
    messageId?: string;
}

interface Receipt {
    tag: string;
    at: number;
}

let receipts: Receipt[] = [];
const waiting = new Set<() => void>();

/** The activity the server filed for this person about a message: its push is named after it. */
const activityOfMessage = new Map<string, string>();

export const linkMessageToActivity = (messageId: string, activityId: string): void => {
    activityOfMessage.set(messageId, activityId);
    if (activityOfMessage.size > KEEP_MAX) {
        activityOfMessage.delete(activityOfMessage.keys().next().value!);
    }
    for (const check of [...waiting]) check();
};

/** Did the server tell this person about the message? It does for the people in a thread. */
export const hasActivity = (messageId: string): boolean => activityOfMessage.has(messageId);

const matches = (receipt: Receipt, key: CardKey): boolean => {
    if (receipt.tag === key.tag) return true;
    if (Date.now() - receipt.at >= FRESH_MS) return false;
    const linked = key.messageId && activityOfMessage.get(key.messageId);
    return [key.pushKey, linked].some((id) => !!id && receipt.tag.endsWith(`:${id}`));
};

const add = (tag: string): void => {
    if (!tag) return;
    const now = Date.now();
    receipts = [...receipts.filter((r) => now - r.at < KEEP_MS), { tag, at: now }].slice(
        -KEEP_MAX
    );
    for (const check of [...waiting]) check();
};

// Two hidden Genos tabs wait for the same push. The first to give up tells the other.
const CHANNEL = "genos.cards";
let channel: BroadcastChannel | null = null;
/** Listen from the start: what another tab says before that is lost. */
export const listenForCards = (): BroadcastChannel | null => {
    if (!channel && typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(CHANNEL);
        channel.onmessage = (event: MessageEvent) => {
            if (typeof event.data === "string") add(event.data);
        };
    }
    return channel;
};

/** The service worker showed the card of a push with this tag. */
export const pushCardShown = (tag: string): void => add(tag);

/** This page raised the card itself. */
export const pageCardShown = (tag: string): void => {
    add(tag);
    listenForCards()?.postMessage(tag);
};

export const wasCardShown = (key: CardKey): boolean => receipts.some((r) => matches(r, key));

/** Did another tab raise this very card a moment ago? */
export const wasCardJustShown = (tag: string): boolean =>
    receipts.some((r) => r.tag === tag && Date.now() - r.at < FRESH_MS);

/** True once the card was shown; false if none came in time. */
export const waitForCard = (key: CardKey, ms = PUSH_WAIT_MS): Promise<boolean> => {
    if (wasCardShown(key)) return Promise.resolve(true);
    const until = Date.now() + ms;
    return new Promise((resolve) => {
        const end = (shown: boolean) => {
            waiting.delete(check);
            clearTimeout(timer);
            resolve(shown);
        };
        const check = () => {
            if (wasCardShown(key)) end(true);
        };
        const giveUp = () => {
            // A page that was asleep (a phone in the pocket, a closed laptop) wakes up with this
            // timer due before the word that waited for it. Listen a moment first.
            if (Date.now() - until > AWAKE_MS) timer = setTimeout(() => end(false), AWAKE_MS);
            else end(false);
        };
        let timer = setTimeout(giveUp, ms);
        waiting.add(check);
    });
};

/** Test seam. */
export const resetCardReceiptsForTests = (): void => {
    receipts = [];
    activityOfMessage.clear();
    waiting.clear();
    channel?.close();
    channel = null;
};
