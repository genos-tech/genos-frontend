import * as React from "react";
import { Box, ListItem } from "@mui/joy";

import { TogglerWantedContext } from "./togglerWanted";
import { useSidebarOpen } from "./useSidebarOpen";

/** A component where a Fragment would do: Joy's `ListItem` clones its direct child with
 *  `data-first-child`, which a Fragment may not take (MIP-1056). This takes it and drops it,
 *  so the `<li>` holds the same elements with no box around them. */
function TogglerRows({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}

export function Toggler({
    defaultExpanded,
    storageKey,
    renderToggle,
    children,
    asListItem = false,
}: {
    defaultExpanded: boolean;
    /** The Toggler is a direct child of a `<List>`: wrap it in a nested `<li>` so the `ul`
     *  holds only list items (MIP-1955). Its toggle row must then render `as="div"`. */
    asListItem?: boolean;
    /** Remembers the folder's open / closed state on this device (MIP-1055). */
    storageKey?: string;
    children: React.ReactNode;
    renderToggle: (params: {
        open: boolean;
        setOpen: React.Dispatch<React.SetStateAction<boolean>>;
    }) => React.ReactNode;
}) {
    const [open, setOpen] = useSidebarOpen(storageKey, defaultExpanded);
    // Pointing at the row comes before the click, so what the list needs is on its way by then.
    const [pointedAt, setPointedAt] = React.useState(false);
    const point = () => setPointedAt(true);
    const body = (
        <React.Fragment>
            {renderToggle({ open, setOpen })}
            <Box
                sx={[
                    {
                        display: "grid",
                        transition: "0.2s ease",
                        "& > *": {
                            overflow: "hidden",
                        },
                    },
                    open ? { gridTemplateRows: "1fr" } : { gridTemplateRows: "0fr" },
                ]}
            >
                <TogglerWantedContext.Provider value={open || pointedAt}>
                    {children}
                </TogglerWantedContext.Provider>
            </Box>
        </React.Fragment>
    );
    return asListItem ? (
        <ListItem sx={{ p: 0 }} nested onFocus={point} onPointerEnter={point}>
            <TogglerRows>{body}</TogglerRows>
        </ListItem>
    ) : (
        body
    );
}
