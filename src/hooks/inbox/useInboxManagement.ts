import { useEffect, useMemo, useState } from "react";

import {
    useOpenAgentQuestions,
    type AgentQuestionsState,
} from "../../features/inbox/hooks/useOpenAgentQuestions";
import { popInboxItems } from "../../features/inbox/services/popInboxItems";
import { isActivityItemType, isUnreadItem } from "../../features/inbox/utils/inboxItemTypes";
import {
    useSupportReports,
    type SupportReportsState,
} from "../../features/safety/answer/useSupportReports";
import { inWebPart } from "../../features/webPart/webPart";
import { InboxItemProps } from "../../types/common";

export interface InboxManagementState {
    inboxItems: InboxItemProps[];
    setInboxItems: (items: InboxItemProps[]) => void;
    /** Every item still waiting (`isUnreadItem`), requests and activities: what the sidebar, the
     *  bottom bar and the app icon show (MIP-1627; they used to count requests only). */
    unReadInboxItemCount: number;
    setUnReadInboxItemCount: (count: number) => void;
    /** Requests not answered yet: the Requests tab's count. Includes the reports waiting for Genos
     *  support that are not Inbox rows (MIP-4300), as `unReadInboxItemCount` does. */
    unReadRequestCount: number;
    /** Unread activities: the Activities tab's count. */
    unReadActivityCount: number;
    funcSetInboxItems: () => Promise<void>;
    /** The open agent questions (MIP-3311), read once for the whole app so the Inbox icon, the
     *  Requests tab and the card share one request.  */
    questions?: AgentQuestionsState;
    /** Open questions waiting on the person: counted next to the unread items, never inside
     *  `unReadInboxItemCount` (that one counts rows). */
    openQuestionCount?: number;
    /** The reports waiting for Genos support: nothing for everybody else. */
    support?: SupportReportsState;
}

/** The inbox rows that arrived or changed since the app started: what makes the agent questions
 *  worth reading again. The rows already there are covered by the read at start, however late the
 *  local store or the server hands them over, and a list replaced by an equal one is no news. So a
 *  start reads the questions once, not once per list (MIP-3845). */
export const arrivedSince = (items: InboxItemProps[], since: number): string =>
    items
        .filter((item) => Date.parse(item.tsSent) > since)
        .map((item) => `${item.itemId}:${item.tsSent}`)
        .sort()
        .join();

export const useInboxManagement = (teamId: string = ""): InboxManagementState => {
    const [inboxItems, setInboxItems] = useState<InboxItemProps[]>([]);
    const [unReadInboxItemCount, setUnReadInboxItemCount] = useState<number>(0);
    const [unReadRequestCount, setUnReadRequestCount] = useState<number>(0);
    const [unReadActivityCount, setUnReadActivityCount] = useState<number>(0);
    // One shared read of the open agent questions (MIP-3311): the Inbox icon, the Requests tab
    // and the cards all use it, so the app asks the server once.
    const [startedAt] = useState(() => Date.now());
    const questions = useOpenAgentQuestions(teamId, arrivedSince(inboxItems, startedAt));

    // One shared read of the reports waiting for Genos support (MIP-4300), for the same reason.
    const reportsInInbox = useMemo(
        () =>
            new Set(
                inboxItems
                    .filter((item) => !isActivityItemType(item.itemType))
                    .map((item) => String(item.itemOptionals?.report_id ?? ""))
            ),
        [inboxItems]
    );
    const support = useSupportReports(reportsInInbox);

    const countUnReadInboxItem = (inboxItems: InboxItemProps[]): number =>
        inboxItems.filter(isUnreadItem).length;

    const funcSetInboxItems = async () => {
        // No screen of the phone app shows them, and reading them starts a worker (MIP-3743).
        if (inWebPart()) return;
        const inboxItems: InboxItemProps[] = await popInboxItems();
        if (inboxItems) {
            setInboxItems(inboxItems);
        }
    };

    useEffect(() => {
        funcSetInboxItems();
    }, []);

    useEffect(() => {
        // Each tab counts its own half, split by the same rule that put the item
        // there (`isActivityItemType`) rather than by a second list that can
        // fall behind; the sidebar, bottom bar and app icon show the sum.
        // Activities used to be left out because nothing ever marked them read,
        // so the number could only grow; since MIP-1627 looking at one does,
        // and so does "Mark all as read".
        const requests = countUnReadInboxItem(
            inboxItems.filter((item) => !isActivityItemType(item.itemType))
        );
        const activities = countUnReadInboxItem(
            inboxItems.filter((item) => isActivityItemType(item.itemType))
        );
        setUnReadRequestCount(requests + support.waiting);
        setUnReadActivityCount(activities);
        setUnReadInboxItemCount(requests + support.waiting + activities);
    }, [inboxItems, support.waiting]);

    return {
        inboxItems,
        setInboxItems,
        unReadInboxItemCount,
        setUnReadInboxItemCount,
        unReadRequestCount,
        unReadActivityCount,
        funcSetInboxItems,
        questions,
        openQuestionCount: questions.openCount,
        support,
    };
};
