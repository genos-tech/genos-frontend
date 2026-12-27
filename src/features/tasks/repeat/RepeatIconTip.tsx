import type { ReactNode } from "react";
import { Box } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useLongPress } from "../../../hooks/common/useLongPress";

/** Joy opens a tooltip after this long under a finger. */
const HOLD_MS = 700;

/**
 * The tooltip of an icon-only repeat button (MIP-4142). The mouse and the keyboard get it as
 * usual; a finger gets it by holding, and that hold does not also press the button. The button
 * carries its own `aria-label`; the span around it lets a disabled one explain itself too.
 */
export const RepeatIconTip = ({ label, children }: { label: string; children: ReactNode }) => {
    const { consumedTap, ...touch } = useLongPress(() => {}, { threshold: HOLD_MS });
    return (
        // A node, not a string: Joy would also name the span by a string.
        <AppTooltip title={<>{label}</>}>
            <Box
                component="span"
                sx={{
                    display: "inline-flex",
                    touchAction: "manipulation",
                    userSelect: "none",
                    WebkitTouchCallout: "none",
                }}
                {...touch}
                onClickCapture={(event) => {
                    // `detail` 0 is the keyboard: a hold that sent no click must not eat it.
                    if (!consumedTap() || event.detail === 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                }}
            >
                {children}
            </Box>
        </AppTooltip>
    );
};
