import { ReactNode } from "react";
import Box from "@mui/joy/Box";

import { ShowListRail } from "./ListPaneButtons";
import { ListPaneContext } from "./listPaneContext";
import { useListPane } from "./useListPane";

/** Around a desktop section's `PanelGroup`: the strip with the button that brings the list back. */
export const ListPaneFrame = ({
    pane,
    children,
}: {
    pane: ReturnType<typeof useListPane>;
    children: ReactNode;
}) => (
    <ListPaneContext.Provider value={pane.control}>
        <Box sx={{ flex: 1, display: "flex", minWidth: 0, minHeight: 0 }}>
            {pane.hidden && <ShowListRail takeFocus={pane.toggled} onShow={pane.show} />}
            {children}
        </Box>
    </ListPaneContext.Provider>
);
