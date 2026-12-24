import { isGenosAuthor } from "../../components/ui/avatars/isGenosAuthor";
import type { UserProps } from "../../types/admin";
import { isV3Uuid } from "../../utils/legacyId";
import { useReportMenuItems, type ReportMenuItem } from "./useReportMenuItem";

type Message = { sender: UserProps; tsSent: string; content: readonly unknown[] };

/** "Report message…" for a chat message or a thread reply. Not for the reader's own, for one the
 *  app wrote (a task's card, "closed" lines, an automatic comment), or for one the server has not stored yet. */
export const useMessageReportItems = (
    message: Message,
    messageId: string | undefined,
    isOwn: boolean
): ReportMenuItem[] =>
    useReportMenuItems(
        isOwn ||
            message.sender.isSystemUser === true ||
            isGenosAuthor(message.sender.userId) ||
            !messageId ||
            !isV3Uuid(messageId)
            ? null
            : {
                  subject: "message",
                  item: { kind: "message", messageId },
                  person: { userId: message.sender.userId, userName: message.sender.userName },
                  quote: { tsSent: message.tsSent, body: message.content },
              }
    );
