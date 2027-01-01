import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { NavItem } from "../../../../components/ui/nav/NavItem";
import { g } from "../../../../theme/tokens";
import { NOTE_ROW } from "../context/noteItemContext";

interface Props {
    /** Finished (Closed or Rejected) milestone folders: the number the row shows. */
    count: number;
    /** Are they listed now? */
    shown: boolean;
    label: string;
    showLabel: string;
    hideLabel: string;
    onToggle: () => void;
}

/**
 * The one quiet row at the foot of Task Notes (MIP-3422): an eye (closed when the finished
 * milestone folders are hidden) and how many there are. The tooltip says what a press does, on
 * touch too (long press), and `aria-pressed` says whether they are shown. The caller leaves it out
 * when there is nothing to hide.
 */
export function ClosedMilestonesToggle({
    count,
    shown,
    label,
    showLabel,
    hideLabel,
    onToggle,
}: Props) {
    const action = shown ? hideLabel : showLabel;
    return (
        <AppTooltip title={action}>
            <NavItem
                {...NOTE_ROW}
                aria-label={`${label}: ${action}`}
                aria-pressed={shown}
                count={count}
                data-testid="closed-milestones-toggle"
                label={label}
                labelSx={{ color: shown ? g.text.primary : g.text.tertiary }}
                icon={
                    shown ? (
                        <VisibilityRoundedIcon sx={{ color: g.accent.text }} />
                    ) : (
                        <VisibilityOffRoundedIcon />
                    )
                }
                onClick={onToggle}
            />
        </AppTooltip>
    );
}
