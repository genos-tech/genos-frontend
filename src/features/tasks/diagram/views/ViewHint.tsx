import { useEffect, useRef, useState, type ReactNode } from "react";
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
 * A word, number or mark with its explanation: on mouse hover, on keyboard focus, and on a tap.
 * A finger that only scrolls past opens nothing: a tap is a click, a scroll is not.
 */
export const ViewHint = ({ hint, children, underline = false, label, sx }: Props) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLSpanElement>(null);

    // A tap elsewhere closes it, also where the browser leaves the focus behind.
    useEffect(() => {
        if (!open) return;
        const away = (event: Event) => {
            if (!ref.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", away);
        return () => document.removeEventListener("pointerdown", away);
    }, [open]);

    return (
        <AppTooltip maxWidth={280} open={open} title={hint} viewportPadding={8} describeChild>
            <Box
                ref={ref}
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
                onBlur={() => setOpen(false)}
                onClick={() => setOpen(true)}
                onFocus={(event) => {
                    // Only a focus the keyboard made: a touch also focuses, and clicks.
                    if (event.target.matches(":focus-visible")) setOpen(true);
                }}
                onKeyDown={(event) => {
                    if (event.key !== "Escape" || !open) return;
                    // Close the explanation only, not the dialog around it.
                    event.stopPropagation();
                    setOpen(false);
                }}
                onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setOpen(true);
                }}
                onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") setOpen(false);
                }}
            >
                {children}
            </Box>
        </AppTooltip>
    );
};
