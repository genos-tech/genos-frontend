import { toast } from "../../../components/ui/feedback/toastStore";
import { fmt, getMessages } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { shownFound } from "./filterLineText";
import { refusalOf } from "./textRefusal";

/**
 * A new task's or milestone's card goes into the thread it was made from as an ordinary message,
 * so the content filter can refuse it for its title. The create form is closed by then and there
 * is no box to put the filter's line under: a toast that stays until closed says why there is no
 * card (MIP-3756). Any other failure is silent, as before: that card is sent again.
 */
export const reportCardRefused = (error: unknown, made: "task" | "milestone"): void => {
    const refusal = refusalOf(error);
    if (!refusal) return;
    const copy = withSafety(getMessages()).safety.filterLine;
    const found = refusal.found
        ? ` ${fmt(copy.quoted, { found: shownFound(refusal.found) })}`
        : "";
    toast.error(
        fmt(made === "task" ? copy.taskCard : copy.milestoneCard, {
            reason: `${copy[refusal.kind]}${found}`,
        }),
        { id: "thread-card-refused", duration: null }
    );
};
