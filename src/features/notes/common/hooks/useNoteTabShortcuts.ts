import type { RefObject } from "react";

import { isEditableTarget, useShortcut } from "../../../../shortcuts";

type Options = {
    rootRef: RefObject<HTMLElement | null>;
    tabs: ReadonlyArray<{ noteId: number | string }>;
    selectedIndex: number;
    onSelect: (index: number) => void;
    onCloseTab: (index: number, noteId: number) => void | Promise<void>;
};

/** Hidden (itself or by an ancestor)? A kept-alive page (chat, tasks, notes) stays mounted behind another. */
const isOnScreen = (element: HTMLElement | null): boolean => {
    if (!element || element.closest("[inert]")) return false;
    // Inherited, so the element itself answers: a closed dialog that stays mounted.
    if (getComputedStyle(element).visibility === "hidden") return false;
    for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        if (getComputedStyle(node).display === "none") return false;
    }
    return true;
};

/** A dialog on top owns the keyboard: nothing behind it may close or switch. */
const isDialogOpen = (): boolean =>
    Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).some(isOnScreen);

/** What a click on the strip does first: leave the field, so its blur handler runs. */
const leaveField = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && isEditableTarget(active)) active.blur();
};

/**
 * The note-tab shortcuts (MIP-2708), mounted by the tab strip: they act only where a strip is
 * on screen, and they call the strip's own `onCloseTab` / `onSelect`, so a key press does
 * exactly what the click does. No wrap-around at either end.
 */
export const useNoteTabShortcuts = ({
    rootRef,
    tabs,
    selectedIndex,
    onSelect,
    onCloseTab,
}: Options): void => {
    const canAct = () => isOnScreen(rootRef.current) && !isDialogOpen();

    useShortcut("notes.closeTab", (event) => {
        if (!canAct()) return;
        event.preventDefault();
        const tab = tabs[selectedIndex];
        // A held key must not run through every open tab.
        if (!tab || event.repeat) return;
        leaveField();
        void onCloseTab(selectedIndex, Number(tab.noteId));
    });

    useShortcut("notes.switchTab", (event) => {
        const root = rootRef.current;
        if (!root || !canAct()) return;
        event.preventDefault();
        // The arrows follow what is seen: a right-to-left strip runs the other way.
        const rtl = getComputedStyle(root).direction === "rtl";
        const step = (event.key === "ArrowRight") !== rtl ? 1 : -1;
        const next = selectedIndex + step;
        if (selectedIndex < 0 || next < 0 || next >= tabs.length) return;
        leaveField();
        onSelect(next);
    });
};
