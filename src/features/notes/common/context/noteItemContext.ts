import { createContext } from "react";

/** True where a list item already stands around the row (a draggable row's wrapper). */
export const InNoteItemContext = createContext(false);

/** A `NavItem` row in one of those `div role="list"` lists: a list item that is no `<li>`
 *  (the lists sit in the section's `<li>`, MIP-4111). */
export const NOTE_ROW = { as: "div", rootProps: { role: "listitem" } } as const;
