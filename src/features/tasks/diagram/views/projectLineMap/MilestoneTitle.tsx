import { Box } from "@mui/joy";

import { fmt } from "../../../../../i18n";
import { focusRing, g, type } from "../../../../../theme/tokens";
import type { MilestoneRow } from "../../utils/milestoneVerdict";
import { StopCard } from "../lineMap/StopCard";
import type { ProjectMapShared } from "./projectMapText";

/**
 * A milestone's title as a control: its `#` mention card under the mouse or the keyboard focus,
 * and its own task graph on a press.
 */
export const MilestoneTitle = ({
    row,
    shared,
    oneLine = false,
}: {
    row: MilestoneRow;
    shared: ProjectMapShared;
    /** Cut with "…" instead of wrapping (a row of fixed height). */
    oneLine?: boolean;
}) => {
    const { card, words } = shared;
    return (
        <Box component="span" sx={{ position: "relative", display: "inline-block", minWidth: 0 }}>
            <Box
                aria-label={fmt(words.runway.openGraph, { title: words.title(row) })}
                component="button"
                data-row={row.taskId}
                type="button"
                sx={{
                    all: "unset",
                    cursor: "pointer",
                    touchAction: "manipulation",
                    ...type("body-sm"),
                    fontWeight: 500,
                    color: g.text.primary,
                    display: "block",
                    maxWidth: "100%",
                    borderRadius: g.radius.xs,
                    ...(oneLine
                        ? { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }
                        : { overflowWrap: "anywhere" }),
                    "&:hover": { textDecoration: "underline" },
                    "&:focus-visible": focusRing,
                }}
                onBlur={card.hide}
                onClick={() => shared.open(row.taskId)}
                onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) card.show(row.taskId);
                }}
                onKeyDown={(e) => {
                    if (e.key !== "Escape" || card.cardId == null) return;
                    // Closes the card only: the dialog around the view stays open.
                    e.preventDefault();
                    e.stopPropagation();
                    card.hide();
                }}
                onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") card.hover(row.taskId);
                }}
                onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") card.leave();
                }}
            >
                {words.title(row)}
            </Box>
            {card.cardId === row.taskId && (
                <StopCard
                    box={{ left: 0, top: 0, width: "100%", height: "100%" }}
                    task={shared.cardOf(row)}
                    onEnter={card.keep}
                    onLeave={card.leave}
                />
            )}
        </Box>
    );
};
