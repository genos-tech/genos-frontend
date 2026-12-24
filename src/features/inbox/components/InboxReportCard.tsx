import type { InboxItemProps } from "../../../types/common";
import { addInboxItem } from "../../admin/services/addInboxItem";
import { deriveBodyText } from "../../channel/components/messageComposerV3Helpers";
import { ReportCard } from "../../safety/answer/ReportCard";
import { requestInboxResync } from "../inboxResyncEvent";
import { isUnreadItem } from "../utils/inboxItemTypes";
import { InboxItemMeta } from "./InboxItemMeta";

type Props = {
    inboxItem: InboxItemProps;
    myself: { userId: string; teamId: string };
    allChats: readonly { chatId: string; chatName: string }[];
    selected?: boolean;
    onItemChanged?: () => void;
};

/** An Inbox row that asks an owner or editor to answer a report. The row itself names nobody and
 *  quotes nothing; the card reads the rest and shows only its stored title when it may not. */
export const InboxReportCard = (props: Props) => {
    const { inboxItem, myself, allChats, selected, onItemChanged } = props;
    const titleBlock = Array.isArray(inboxItem.itemBody) ? inboxItem.itemBody.slice(0, 1) : [];
    return (
        <ReportCard
            chatName={(chatId) => allChats.find((c) => String(c.chatId) === chatId)?.chatName}
            closed={inboxItem.requestStatus !== "pending"}
            fallback={deriveBodyText(titleBlock)}
            reportId={String(inboxItem.itemOptionals?.report_id ?? "")}
            selected={selected}
            meta={
                <InboxItemMeta
                    inboxItem={inboxItem}
                    isActivity={false}
                    teamId={myself.teamId}
                    unread={isUnreadItem(inboxItem)}
                    userId={myself.userId}
                />
            }
            onGone={() => void requestInboxResync("server")}
            onAnswered={() => {
                // As every request answered over HTTP: keep it, the row may scroll away.
                void addInboxItem({ ...inboxItem, requestStatus: "approved", isRead: true }).then(
                    () => onItemChanged?.()
                );
            }}
        />
    );
};
