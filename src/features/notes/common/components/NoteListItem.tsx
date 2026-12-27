import { useContext } from "react";
import { ListItem, ListItemProps } from "@mui/joy";

import { InNoteItemContext } from "../context/noteItemContext";

/**
 * A row, or a folder with its rows, in one of the Notes sidebar's lists. Those lists are
 * `div role="list"` (their wrappers may not sit in a `ul`, MIP-1955) inside the section's `<li>`,
 * so a row is a `div` too: an `<li>` here is an `<li>` in an `<li>` (MIP-4111).
 */
export function NoteListItem(props: Pick<ListItemProps, "children" | "nested" | "sx">) {
    const inItem = useContext(InNoteItemContext);
    return (
        // What is listed inside this row is a list item of its own again.
        <InNoteItemContext.Provider value={false}>
            <ListItem {...props} component="div" role={inItem ? undefined : "listitem"} />
        </InNoteItemContext.Provider>
    );
}
