import type { ReactNode } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { Chip } from "@mui/joy";

import { focusRing, g } from "../../../../theme/tokens";

/**
 * One choice in a "pick any of these" group: the toggle every chip group of the filter panel
 * uses, so a status, a priority, a tag and a role are chosen the same way.
 *
 * It is the multi-select twin of `SegmentedChips` (the Task Stats page's switch): the same chip,
 * 28 px high, the same focus ring and keyboard behaviour. What a chip CONTAINS keeps its own
 * colors (a status icon, a priority's bars, a tag's dot), so the selected state is a soft primary
 * fill and a check, not a solid fill that would swallow them.
 */
export const ChoiceChip = ({
    selected,
    onClick,
    children,
}: {
    selected: boolean;
    onClick: () => void;
    children: ReactNode;
}) => (
    <Chip
        color={selected ? "primary" : "neutral"}
        size="sm"
        slotProps={{ action: { "aria-pressed": selected } }}
        startDecorator={selected ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : undefined}
        variant={selected ? "outlined" : "soft"}
        sx={{
            bgcolor: selected ? "primary.softBg" : undefined,
            minHeight: g.control.sm,
            "&:has(:focus-visible)": focusRing,
            "& .MuiChip-action:focus-visible": { outline: "none" },
        }}
        // On the Chip itself: Joy overrides an onClick set on the action slot.
        onClick={onClick}
    >
        {children}
    </Chip>
);
