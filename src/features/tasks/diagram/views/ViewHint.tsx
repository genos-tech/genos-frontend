import type { ReactNode } from "react";
import { Box } from "@mui/joy";
import type { SxProps } from "@mui/joy/styles/types";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { g } from "../../../../theme/tokens";

type Props = {
    /** What the thing is and where it comes from. */
    hint: string;
    children?: ReactNode;
    /** A dotted line under words, so they read as "there is more here". */
    underline?: boolean;
    /** For a thing that has no words of its own (a bar, a square). */
    label?: string;
    sx?: SxProps;
};

/**
 * A word, number or mark with its explanation: on hover, on keyboard focus, and on a tap.
 */
export const ViewHint = ({ hint, children, underline = false, label, sx }: Props) => (
    <AppTooltip
        enterTouchDelay={0}
        leaveTouchDelay={6000}
        maxWidth={280}
        title={hint}
        viewportPadding={8}
        describeChild
    >
        <Box
            aria-label={label}
            component="span"
            data-hint={hint}
            role={label ? "img" : undefined}
            tabIndex={0}
            sx={[
                {
                    cursor: "help",
                    borderRadius: g.radius.sm,
                    "&:focus-visible": { outline: `2px solid ${g.focus}`, outlineOffset: 1 },
                },
                underline && {
                    textDecorationLine: "underline",
                    textDecorationStyle: "dotted",
                    textDecorationColor: g.border.strong,
                    textUnderlineOffset: "3px",
                },
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {children}
        </Box>
    </AppTooltip>
);
