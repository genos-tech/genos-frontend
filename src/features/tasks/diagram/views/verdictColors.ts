import { g } from "../../../../theme/tokens";
import type { MilestoneVerdict } from "../utils/milestoneVerdict";

/** A verdict's colour as a mark (`EDGE`) and as text (`WORD`), the same in every project view. */
export const EDGE: Record<MilestoneVerdict, string> = {
    late: g.danger.solid,
    miss: g.danger.solid,
    wait: g.warning.solid,
    ok: g.success.solid,
    noDate: g.border.strong,
    empty: g.border.default,
};

export const WORD: Record<MilestoneVerdict, string> = {
    late: g.danger.text,
    miss: g.danger.text,
    wait: g.warning.text,
    ok: g.success.text,
    noDate: g.text.secondary,
    empty: g.text.secondary,
};
