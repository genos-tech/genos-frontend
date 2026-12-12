// The bar of both Runways (MIP-3153): one "must finish by here" line at the same place in every
// row, red past it for days over and grey before it for spare days. The rows stretch it to their
// full height, so the line reads as one line down the list. The line is quiet and the bars grow
// out of it: a square end on the line, a round end away from it. The column names top it with the
// Line map's finish flag, so it reads as that date and not as a border.

import { Box } from "@mui/joy";

import { g } from "../../../../theme/tokens";
import { FinishFlag } from "./lineMap/StatusDot";
import { spareFill } from "./spareStyle";

/** Where the line stands, in percent of the bar from its start. */
const LINE = 60;
/** A side of the line is full at this many days. */
const FULL_DAYS = 10;

type Props = {
    /** Spare working days; below zero is days over. Null draws the line alone. */
    spare: number | null;
    /** The date is worked out, not set by anyone: drawn dashed. */
    estimated?: boolean;
    /** The finish flag on top of the line: for the one place that names the column. */
    cap?: boolean;
    /** In a right-to-left language the flag flies the other way. */
    rtl?: boolean;
};

export const SpareBar = ({ spare, estimated = false, cap = false, rtl = false }: Props) => {
    const over = spare != null && spare < 0;
    const share = Math.min(Math.abs(spare ?? 0), FULL_DAYS) / FULL_DAYS;
    const width = share * (over ? 100 - LINE : LINE);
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
                    data-estimated={estimated || undefined}
                    data-spare-fill={over ? "over" : "spare"}
                    sx={{
                        position: "absolute",
                        top: "50%",
                        height: 8,
                        marginTop: "-4px",
                        boxSizing: "border-box",
                        width: `${width}%`,
                        // One day is still a bar, not a dot.
                        minWidth: 10,
                        // Days over start at the line; spare days end at it.
                        ...(over
                            ? { insetInlineStart: `${LINE}%` }
                            : { insetInlineEnd: `${100 - LINE}%` }),
                        ...spareFill(over, estimated),
                        ...(over
                            ? {
                                  borderStartEndRadius: g.radius.full,
                                  borderEndEndRadius: g.radius.full,
                              }
                            : {
                                  borderStartStartRadius: g.radius.full,
                                  borderEndStartRadius: g.radius.full,
                              }),
                    }}
                />
            )}
            <Box
                component="span"
                data-finish-line=""
                sx={{
                    position: "absolute",
                    // Under the flag where there is one.
                    top: cap ? 14 : 0,
                    bottom: 0,
                    insetInlineStart: `calc(${LINE}% - 0.5px)`,
                    width: "1px",
                    background: g.text.tertiary,
                }}
            />
            {cap && (
                <Box
                    component="span"
                    data-finish-cap=""
                    sx={{
                        display: "block",
                        position: "absolute",
                        top: 0,
                        width: 12,
                        height: 16,
                        // The pole (x=2 in the drawing, 10 when mirrored) stands on the line.
                        insetInlineStart: `calc(${LINE}% - 2px)`,
                    }}
                >
                    <svg height="16" overflow="visible" viewBox="0 0 12 16" width="12">
                        <FinishFlag dir={rtl ? -1 : 1} x={rtl ? 10 : 2} y={5} />
                    </svg>
                </Box>
            )}
        </Box>
    );
};
