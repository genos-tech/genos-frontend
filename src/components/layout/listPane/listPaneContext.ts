import { createContext, useContext } from "react";

/**
 * Set by a desktop layout around its list and panes. A list drawn anywhere else (the phone
 * drawers) has no value here and shows no hide button.
 */
export const ListPaneContext = createContext<{
    hidden: boolean;
    takeFocus: boolean;
    hide: () => void;
} | null>(null);

/**
 * A pane's `maxSize`: its usual one, or the whole width while the list is hidden, so the
 * space the list gave up is never left empty.
 */
export const usePaneMaxSize = (maxSize: number) =>
    useContext(ListPaneContext)?.hidden ? 100 : maxSize;
