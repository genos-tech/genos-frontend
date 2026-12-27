import { fmt, getMessages } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { canBuyHere } from "../../webPart/webPart";

/** What a person reads at the monthly task limit, for a task and for a milestone. */
export const taskLimitMessage = (refusal: {
    used?: number;
    limit?: number;
    /** The server's own sentence, for an answer without numbers. */
    message?: string;
}): string => {
    if (!canBuyHere()) return getMessages().app.snackbar.limitReachedInApp;
    const errMsgs = withTasks(getMessages()).tasks.errors;
    return refusal.limit != null
        ? fmt(errMsgs.taskLimitReached, {
              used: String(refusal.used ?? refusal.limit),
              limit: String(refusal.limit),
          })
        : refusal.message || errMsgs.createTaskFailed;
};
