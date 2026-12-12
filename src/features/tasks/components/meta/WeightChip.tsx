import type { ComponentPropsWithRef } from "react";
import { Box } from "@mui/joy";

import { weightBand } from "../../utils/taskWeight";

/**
 * A Task Weight as the task table draws it: the number on the colour of its heat band. One
 * component, so the table and the schedule views cannot drift. A plain span: the table draws one
 * per row.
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
    const { color } = weightBand(weight);
    const fill = (percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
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
                height: small ? 16 : 24,
                minWidth: small ? 22 : 30,
                px: small ? "4px" : "8px",
                borderRadius: small ? "4px" : "6px",
                fontSize: small
                    ? "var(--g-type-body-xs-size, 0.75rem)"
                    : "var(--g-type-body-sm-size, 0.8125rem)",
                fontWeight: "bold",
                lineHeight: 1,
                whiteSpace: "nowrap",
                verticalAlign: "middle",
                color: "white",
                backgroundColor: fill(75),
                '[data-joy-color-scheme="dark"] &': { backgroundColor: fill(50) },
            }}
        >
            {weight}
        </Box>
    );
};
