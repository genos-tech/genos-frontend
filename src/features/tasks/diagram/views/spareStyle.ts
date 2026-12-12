// What the two Runways share around `SpareBar`.

import { g } from "../../../../theme/tokens";

/** A reference line across a bar: the Runways' due date and the Workload's even share. */
export const QUIET_LINE = { width: "1px", background: g.text.tertiary } as const;

/** The bar and its figure: the figure has one width, so the line is at one place in every row. */
export const SPARE_GRID = "minmax(0,1fr) 112px";

export const spareColor = (spare: number | null): string =>
    spare == null || spare > 0 ? g.text.secondary : spare < 0 ? g.danger.text : g.text.primary;

/** A bar's paint, shared with the key so the two cannot differ. */
export const spareFill = (over: boolean, estimated: boolean) => {
    const color = over ? g.danger.solid : g.text.tertiary;
    return estimated ? { border: `1.5px dashed ${color}` } : { background: color };
};
