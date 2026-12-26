/**
 * Which text boxes show the filter's line (MIP-3694). A line belongs to a place (a chat's box, a
 * thread's, a task's comment box, one comment being edited), not to a component: the composers are
 * reused from one chat to the next, and the server can answer after the writer has moved on.
 *
 * In memory only, and emptied at sign-out: `found` is the writer's own text.
 */
import { useSyncExternalStore } from "react";

import type { TextRefusal } from "./textRefusal";

/** `send`: a new text. `save`: a change to one. `add`: a file. */
export type RefusedAction = "send" | "save" | "add";

export interface FilterLineState {
    refusal: TextRefusal;
    action: RefusedAction;
}

let lines = new Map<string, FilterLineState>();
const listeners = new Set<() => void>();

const publish = (next: Map<string, FilterLineState>) => {
    lines = next;
    listeners.forEach((listener) => listener());
};

export const showFilterLine = (place: string, refusal: TextRefusal, action: RefusedAction) =>
    publish(new Map(lines).set(place, { refusal, action }));

export const clearFilterLine = (...places: string[]) => {
    if (!places.some((place) => lines.has(place))) return;
    const next = new Map(lines);
    places.forEach((place) => next.delete(place));
    publish(next);
};

export const forgetFilterLines = () => {
    if (lines.size > 0) publish(new Map());
};

export const hasFilterLines = (): boolean => lines.size > 0;

export const getFilterLine = (place: string): FilterLineState | undefined => lines.get(place);

export const subscribeFilterLines = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const useFilterLine = (place: string | null): FilterLineState | undefined =>
    useSyncExternalStore(subscribeFilterLines, () => (place ? lines.get(place) : undefined));
