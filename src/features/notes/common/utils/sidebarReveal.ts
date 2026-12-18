import { createContext, useContext, useSyncExternalStore } from "react";

import { smoothScrollBehavior } from "../../../../utils/motion";

/**
 * "Show this in the sidebar" (MIP-3296): the note header's folder crumbs and its "..." menu ask the
 * sidebar to show a container (a task-note project or task folder, a chat-note channel). It only
 * reveals: no note opens, no tab changes, the address stays.
 *
 * My and team folders keep using `useNM.revealFolder`; this store serves the grouped sections of
 * the task and chat spaces, which keep their open state locally. A module store (not `useNM`) so a
 * reveal re-renders only the rows it concerns.
 */

/** Sidebar space: 1 my, 2 task, 3 chat, 8 team. */
export type SidebarSpace = 1 | 2 | 3 | 8;

export interface SidebarRevealTarget {
    space: SidebarSpace;
    /** Group keys to open, outermost first (`project-3`, `project-3-task-9`, `chat-2-7`). The
     *  last one is flashed and scrolled to. */
    groupKeys: string[];
}

export const REVEAL_FLASH_MS = 2500;
const SCROLL_DELAY_MS = 200;

interface RevealState {
    nonce: number;
    target: SidebarRevealTarget | null;
    highlightKey: string | null;
}

let state: RevealState = { nonce: 0, target: null, highlightKey: null };
const listeners = new Set<() => void>();
let flashTimer: ReturnType<typeof setTimeout> | null = null;

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};

const findGroupElement = (keys: string[]): Element | null => {
    for (let i = keys.length - 1; i >= 0; i--) {
        const el = document.querySelector(`[data-note-group-key="${keys[i]}"]`);
        if (el) return el;
    }
    return null;
};

export function requestSidebarReveal(target: SidebarRevealTarget): void {
    const last = target.groupKeys[target.groupKeys.length - 1] ?? null;
    state = { nonce: state.nonce + 1, target, highlightKey: last };
    emit();
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
        state = { ...state, highlightKey: null };
        emit();
    }, REVEAL_FLASH_MS);
    if (target.groupKeys.length === 0) return;
    // After the section and its parents have rendered open (rows of a folder nobody opened are
    // mounted lazily, MIP-1676); one retry on the next frame if the row is not there yet.
    const scroll = (retry: boolean) => {
        const el = findGroupElement(target.groupKeys);
        if (el) el.scrollIntoView({ block: "center", behavior: smoothScrollBehavior() });
        else if (retry) requestAnimationFrame(() => scroll(false));
    };
    setTimeout(() => scroll(true), SCROLL_DELAY_MS);
}

export const useRevealNonce = (): number =>
    useSyncExternalStore(
        subscribe,
        () => state.nonce,
        () => 0
    );

/** Whether the latest reveal asked this group to be open (its key is in the target). */
export const useIsRevealOpen = (groupKey: string): boolean =>
    useSyncExternalStore(
        subscribe,
        () => state.target?.groupKeys.includes(groupKey) ?? false,
        () => false
    );

export const useIsRevealHighlighted = (groupKey: string): boolean =>
    useSyncExternalStore(
        subscribe,
        () => state.highlightKey === groupKey,
        () => false
    );

/** The space the latest reveal asked for, or null. */
export const useRevealSpace = (): SidebarSpace | null =>
    useSyncExternalStore(
        subscribe,
        () => state.target?.space ?? null,
        () => null
    );

/** Test hook: back to the initial state. */
export function resetSidebarRevealForTests(): void {
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = null;
    state = { nonce: 0, target: null, highlightKey: null };
    emit();
}

/** True only inside the notes page's desktop layout, where a note sidebar exists. The same
 *  headers also render on the task page, the chat page and in note modals: there a reveal has
 *  nowhere to go, so the crumbs stay plain labels. */
export const SidebarRevealContext = createContext(false);
export const useCanRevealInSidebar = (): boolean => useContext(SidebarRevealContext);
