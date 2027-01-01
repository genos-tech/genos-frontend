import { useSyncExternalStore } from "react";

import type { ReportItemV2 } from "../utils/genosReportV2";
import { fixKey, getFix, subscribeFix } from "./tidyFix";

/** The task of a pair that "Mark as the same" rejected from this line (MIP-4100), so its row reads
 *  Rejected; null when nothing was, or the two were only linked. */
export const useMarkedId = (userId: string, item: ReportItemV2): number | null => {
    const key = fixKey(userId, item.taskId!, item.fix?.seen ?? "");
    const read = () => {
        const entry = getFix(key);
        return entry?.phase === "done" && entry.done?.kind === "same" && entry.done.mode === "mark"
            ? entry.done.dropId
            : null;
    };
    return useSyncExternalStore(subscribeFix, read, read);
};
