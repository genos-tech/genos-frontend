import type React from "react";

import { g } from "../../../../theme/tokens";

export const getTableCellStyles = (
    width: number,
    align: string | undefined
): React.CSSProperties => ({
    minWidth: width,
    width: width,
    // Vertical rhythm comes from the row height, not from padding.
    padding: "0 8px",
    display: "flex",
    alignItems: "center",
    justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
    color: g.text.primary,
    fontSize: "var(--g-type-body-sm-size)",
});
