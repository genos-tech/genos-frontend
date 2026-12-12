// The Workload view's due colours (MIP-3160). Red means overdue and nothing else: blue is "in
// progress" and amber "waiting" on the Line map, so the other due windows are greys, the darkest
// the soonest. "No date" is drawn hollow, so it is told apart by shape too.
import { g } from "../../../../theme/tokens";
import type { DueBucket } from "../../utils/taskWeight";

// A share of the text colour: strongest to faintest in light and in dark. The faintest filled
// step still keeps 3:1 on the light surface.
const grey = (percent: number) => `color-mix(in srgb, ${g.text.primary} ${percent}%, transparent)`;

export const DUE_COLOR: Record<DueBucket, string> = {
    overdue: g.danger.solid,
    today: grey(90),
    week: grey(68),
    later: grey(47),
    none: grey(55),
};

/** A filled mark (a dot, a part of a bar) of a due window. */
export const dueFill = (bucket: DueBucket) =>
    bucket === "none"
        ? {
              boxSizing: "border-box" as const,
              border: `1.5px solid ${DUE_COLOR.none}`,
          }
        : { background: DUE_COLOR[bucket] };

/** The leading edge of a block on the board. */
export const dueStripe = (bucket: DueBucket) =>
    `4px ${bucket === "none" ? "dotted" : "solid"} ${DUE_COLOR[bucket]}`;
