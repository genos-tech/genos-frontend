import { createContext, useContext } from "react";

// The drag library's id for the surrounding row's handle; null outside a draggable row.
export const DragContextIdContext = createContext<string | null>(null);

// Spread on the box that holds a row's sub-notes. They are drawn inside the parent's handle, so a
// drag starting there would move the parent. The library takes the CLOSEST element carrying its
// context id as the handle; this box carries the id but no draggable id, so nothing is lifted.
export const useSubNoteNoDragProps = () => {
    const contextId = useContext(DragContextIdContext);
    return contextId === null ? undefined : { "data-rfd-drag-handle-context-id": contextId };
};
