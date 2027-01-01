// What the two kinds of line share once a fix was pressed (MIP-4100): the words of a press that
// did not go through, and the look of the buttons.

import type { FullMessages } from "../../../i18n/types";
import { focusRing } from "../../../theme/tokens";
import type { TidyPhase } from "./tidyFix";

/** The words of a press that did not go through; "" for any other phase. */
export const fixProblem = (
    phase: TidyPhase | undefined,
    c: FullMessages["inbox"]["report"]
): string => {
    if (phase === "changed") return c.tidyFixChanged;
    if (phase === "undo-changed") return c.tidyFixUndoChanged;
    if (phase === "archived") return c.tidyFixArchived;
    if (phase === "members") return c.tidyFixMembers;
    if (phase === "view-only") return c.tidyFixViewOnly;
    if (phase === "gone") return c.answerGone;
    if (phase === "failed") return c.answerFailed;
    if (phase === "undo-failed") return c.answerUndoFailed;
    return "";
};

export const barButtonSx = {
    minHeight: { xs: 40, sm: 32 },
    minWidth: 0,
    maxWidth: "100%",
    px: 1,
    "&:focus-visible": focusRing,
} as const;
