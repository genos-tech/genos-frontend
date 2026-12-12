// The bar of both Runways (MIP-3153): one "must finish by here" line at the same place in every
// row, red past it for days over and grey before it for spare days. The rows stretch it to their
// full height, so the line reads as one line down the list.

import { Box } from "@mui/joy";

import { g } from "../../../../theme/tokens";

/** Where the line stands, in percent of the bar from its start. */
const LINE = 60;
/** A side of the line is full at this many days. */
const FULL_DAYS = 10;

/** The bar and its figure: the figure has one width, so the line is at one place in every row. */
export const SPARE_GRID = "minmax(0,1fr) 112px";

export const spareColor = (spare: number | null): string =>
    spare == null || spare > 0 ? g.text.secondary : spare < 0 ? g.danger.text : g.warning.text;

type Props = {
    /** Spare working days; below zero is days over. Null draws the line alone. */
    spare: number | null;
    /** The date is worked out, not set by anyone: drawn dashed. */
    estimated?: boolean;
};

export const SpareBar = ({ spare, estimated = false }: Props) => {
    const over = spare != null && spare < 0;
    const share = Math.min(Math.abs(spare ?? 0), FULL_DAYS) / FULL_DAYS;
    const width = share * (over ? 100 - LINE : LINE);
    const color = over ? g.danger.solid : g.text.tertiary;
    return (
        <Box
            aria-hidden="true"
            component="span"
            data-spare-bar=""
            sx={{
                display: "block",
                position: "relative",
                alignSelf: "stretch",
                minWidth: 40,
                minHeight: 20,
            }}
        >
            {share > 0 && (
                <Box
                    component="span"
                    data-spare-fill={over ? "over" : "spare"}
                    sx={{
                        position: "absolute",
                        top: "50%",
                        height: 8,
                        marginTop: "-4px",
                        boxSizing: "border-box",
                        borderRadius: g.radius.xs,
                        width: `${width}%`,
                        minWidth: 4,
                        // Days over start past the line; spare days end at it.
                        ...(over
                            ? { insetInlineStart: `calc(${LINE}% + 1px)` }
                            : { insetInlineEnd: `calc(${100 - LINE}% + 1px)` }),
                        ...(estimated
                            ? { border: `1.5px dashed ${color}` }
                            : { background: color }),
                    }}
                />
            )}
            <Box
                component="span"
                data-finish-line=""
                sx={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    insetInlineStart: `calc(${LINE}% - 1px)`,
                    width: 2,
                    background: g.text.primary,
                }}
            />
        </Box>
    );
};
