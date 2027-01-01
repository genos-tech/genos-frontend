import type { ComponentPropsWithRef } from "react";
import { Box } from "@mui/joy";

import { g } from "../../../../theme/tokens";
import { toneCss } from "../../meta/taskTone";
import { weightBand } from "../../utils/taskWeight";

/**
 * A Task Weight: the number in the colour of its heat band, on a light tint of it. One component,
 * so the table, the dashboard and the schedule views cannot drift. A plain span: the table draws
 * one per row.
 */
export const WeightChip = ({
    weight,
    size = "md",
    label,
    ...rest
}: Omit<ComponentPropsWithRef<"span">, "color" | "children"> & {
    weight: number;
    /** "sm" is for a block one text line high. */
    size?: "sm" | "md";
    /** What a screen reader says where no column name says what the number is. */
    label?: string;
}) => {
    const tone = toneCss(weightBand(weight).tone);
    const small = size === "sm";
    return (
        <Box
            {...rest}
            aria-label={label ?? rest["aria-label"]}
            component="span"
            data-weight-chip={weight}
            role={label ? "img" : undefined}
            sx={{
                display: "inline-flex",
                flexShrink: 0,
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
                height: small ? "1rem" : "1.5rem",
                minWidth: small ? "1.375rem" : "1.875rem",
                px: small ? "4px" : "8px",
                borderRadius: small ? "4px" : "6px",
                fontSize: small
                    ? "var(--g-type-body-xs-size, 0.75rem)"
                    : "var(--g-type-body-sm-size, 0.8125rem)",
                fontWeight: 600,
                lineHeight: 1,
                whiteSpace: "nowrap",
                verticalAlign: "middle",
                color: tone.text,
                border: `1px solid ${tone.border}`,
                // The tint lies on the chip's own surface, so a hovered or selected row cannot
                // lower the number's contrast.
                backgroundColor: g.surface.default,
                boxShadow: `inset 0 0 0 100px ${tone.subtle}`,
            }}
        >
            {weight}
        </Box>
    );
};
