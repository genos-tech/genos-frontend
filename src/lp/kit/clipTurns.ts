/**
 * Whose turn it is to play: one clip at a time on a page, and only one the visitor can see
 * (MIP-3219). The clip that shows most has the turn. The one that has it keeps it until another
 * shows clearly more, so two clips on one tall screen do not swap back and forth. A clip the visitor
 * started goes before all others until it is paused or has left the window, and nothing plays while
 * a clip is open in the large view.
 */
type Entry = { shown: number; wants: boolean; onTurn: (mine: boolean) => void };

/** The part of a clip that must be in the window for it to start by itself. */
const ENOUGH = 0.5;

/** How much more of another clip must show for it to take the turn from the one that has it. */
const CLEARLY = 0.25;

const entries = new Map<Element, Entry>();
let current: Element | null = null;
/** The clip the visitor pressed play on. */
let chosen: Element | null = null;
/** How many large views are open. */
let holds = 0;
let observer: IntersectionObserver | null = null;

/** How much of a clip shows, or 0 when it may not play. */
const part = (el: Element | null): number => {
    const entry = el && entries.get(el);
    return entry && entry.wants && entry.shown >= ENOUGH ? entry.shown : 0;
};

const pick = (): Element | null => {
    if (holds > 0) return null;
    const started = chosen && entries.get(chosen);
    if (started && started.wants && started.shown > 0) return chosen;
    chosen = null;
    let best = part(current) ? current : null;
    let toBeat = part(best) + (best ? CLEARLY : 0);
    for (const el of entries.keys()) {
        if (el !== best && part(el) > 0 && part(el) >= toBeat) {
            best = el;
            // Of two that show the same, the first on the page.
            toBeat = part(el) + 0.01;
        }
    }
    return best;
};

const settle = () => {
    const next = pick();
    if (next === current) return;
    const previous = current;
    current = next;
    if (previous) entries.get(previous)?.onTurn(false);
    if (next) entries.get(next)?.onTurn(true);
};

const watch = () =>
    new IntersectionObserver(
        (changes) => {
            for (const change of changes) {
                const entry = entries.get(change.target);
                if (entry) entry.shown = change.intersectionRatio;
            }
            settle();
        },
        { threshold: [0, 0.25, ENOUGH, 0.75, 1] }
    );

/** Takes part in the turns until the returned function is called. `onTurn` says when to play. */
export const joinTurns = (el: Element, onTurn: (mine: boolean) => void): (() => void) => {
    observer ??= watch();
    entries.set(el, { shown: 0, wants: false, onTurn });
    observer.observe(el);
    return () => {
        observer?.unobserve(el);
        entries.delete(el);
        settle();
    };
};

/** The clip wants to play, or no longer does. `pressed`: the visitor said so, with its button. */
export const wantTurn = (el: Element, wants: boolean, pressed = false) => {
    const entry = entries.get(el);
    if (!entry) return;
    entry.wants = wants;
    if (wants && pressed) chosen = el;
    settle();
};

/** Nothing on the page plays until the returned function is called. */
export const holdTurns = (): (() => void) => {
    holds += 1;
    settle();
    return () => {
        holds -= 1;
        settle();
    };
};
