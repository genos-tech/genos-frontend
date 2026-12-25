import { FormattingToolbar } from "@blocknote/react";

import { genosToolbarItems } from "./genosToolbarItems";

/** The floating toolbar of an editor that keeps BlockNote's own set of buttons. */
export const GenosSelectionToolbar = () => (
    <FormattingToolbar>{genosToolbarItems()}</FormattingToolbar>
);
