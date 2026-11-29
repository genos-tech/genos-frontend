/** The colours of the two kinds of arrow, shared by the canvas, the legend and the card. */
import { g } from "../../../theme/tokens";
import type { StatusFlowEdge } from "./buildStatusFlow";

export const ACTION_COLOR = g.accent.text;
/** Colour-blind-safe against the accent, in light and dark. */
export const RULE_COLOR = g.chart.series2;
export const FIX_COLOR = g.danger.text;
export const RULE_DASH = "6 4";

export const arrowColor = (kind: StatusFlowEdge["kind"], needsFix = false): string =>
    needsFix ? FIX_COLOR : kind === "rule" ? RULE_COLOR : ACTION_COLOR;

/** How a box or arrow that is not what was asked about, or is off, is drawn. */
export const DIMMED = 0.22;
export const FADED = 0.5;
