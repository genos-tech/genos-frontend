import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

import { useAuth } from "../../../context/authState";
import { useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import type { InboxItemProps } from "../../../types/common";
import { addInboxItem } from "../../admin/services/addInboxItem";
import { respondToOwnershipClaim } from "../../admin/services/ownershipClaim";
import {
    respondToExternalShare,
    respondToTeamConnection,
} from "../../admin/services/teamConnections";
import { announceShareAccepted } from "../shareAcceptedEvent";
import {
    EXTERNAL_SHARE,
    HTTP_ANSWERED,
    OWNERSHIP_CLAIM,
    TEAM_CONNECTION,
    type InboxItemConfig,
} from "./inboxItemConfig";
import { useBusyAction } from "../../../hooks/common/useBusyAction";

export type InboxResponse = {
    /** The request's status: the stored answer, else what this card just sent. */
    status: InboxItemProps["requestStatus"] | "approved" | "rejected";
    isHandled: boolean;
    /** Only the HTTP paths can report a refusal; a socket emit is fire-and-forget. */
    error: string | null;
    approve: () => void;
    reject: () => void;
    /** The HTTP answer still on its way. */
    busy: "approve" | "reject" | null;
};

/**
 * Answering one request from its card: Approve and Reject, over the socket for types 1-4 and over
 * HTTP for the ownership claim and the two cross-team types (their rules live in a locked Django
 * transaction). Moved out of `InboxBubble` unchanged; only the file it lives in is new.
 */
export const useInboxResponse = (
    inboxItem: InboxItemProps,
    config: InboxItemConfig | undefined,
    socket: Socket | null,
    onItemChanged?: () => void
): InboxResponse => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withInbox);
    const [localStatus, setLocalStatus] = useState<"approved" | "rejected" | null>(null);
    // Answering something you no longer have standing to answer (a claim after ownership moved,
    // a share the host withdrew) has to say so, not no-op.
    const [error, setError] = useState<string | null>(null);
    // Which answer is on its way over HTTP: its button spins and the other waits (MIP-4239).
    const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
    const sending = useBusyAction();

    // A request is answered once, so a stored answer outranks the one this card sent.
    const stored = inboxItem.requestStatus;
    const status =
        stored === "approved" || stored === "rejected" ? stored : (localStatus ?? stored);
    const isHandled = status === "approved" || status === "rejected";

    // A socket answer shows before the server has stored it. genos-sockets says when it was not
    // stored (`request_error` names the card, `auth_error` comes before anything is written), and
    // the card then shows the stored state again.
    useEffect(() => {
        if (!socket || localStatus === null || HTTP_ANSWERED.includes(inboxItem.itemType)) return;
        const drop = () => setLocalStatus(null);
        const onRequestError = (data?: { itemId?: number }) => {
            if (data?.itemId === inboxItem.itemId) drop();
        };
        socket.on("request_error", onRequestError);
        socket.on("auth_error", drop);
        return () => {
            socket.off("request_error", onRequestError);
            socket.off("auth_error", drop);
        };
    }, [socket, localStatus, inboxItem.itemId, inboxItem.itemType]);

    // Three request types are answered over HTTP rather than the socket events types 1-4 use.
    // Which endpoint is decided by the type; what they have in common is everything after.
    const answerOverHttp = async (accept: boolean): Promise<boolean> => {
        const optionals = inboxItem.itemOptionals ?? {};
        if (inboxItem.itemType === OWNERSHIP_CLAIM) {
            return respondToOwnershipClaim(
                accessToken,
                inboxItem.itemId,
                accept ? "approve" : "reject",
                setError
            );
        }
        if (inboxItem.itemType === TEAM_CONNECTION) {
            const connectionId = optionals.connection_id as string | undefined;
            if (!connectionId) {
                setError(t.inbox.crossTeam.failed);
                return false;
            }
            return respondToTeamConnection(accessToken, connectionId, accept, setError);
        }
        const grantId = optionals.grant_id as string | undefined;
        if (!grantId) {
            setError(t.inbox.crossTeam.failed);
            return false;
        }
        return respondToExternalShare(accessToken, grantId, accept, setError);
    };

    // The optimistic `setLocalStatus` only moves once the call resolves: unlike a socket emit,
    // these can be refused, and showing "Approved" on a request the server rejected would be a
    // lie about what access exists.
    const respondOverHttp = async (accept: boolean) => {
        setError(null);
        if (!(await answerOverHttp(accept))) return;
        const next = accept ? "approved" : "rejected";
        setLocalStatus(next);
        // The card says the thing is in their list now, so read that list.
        if (accept && inboxItem.itemType === EXTERNAL_SHARE) {
            announceShareAccepted(inboxItem.itemOptionals?.object_type);
        }
        // PERSIST IT, don't just flip local state. These rows render inside a Virtuoso list, so
        // component state dies whenever a row is recycled, and the stored item still said
        // "pending": the card came back with Approve/Reject live on an answered request. Types
        // 1-4 avoid this for free (the service pushes the updated card back); these answer over
        // HTTP, so they write it and re-read the list themselves.
        await addInboxItem({ ...inboxItem, requestStatus: next, isRead: true });
        onItemChanged?.();
    };

    const approve = () => {
        if (HTTP_ANSWERED.includes(inboxItem.itemType)) {
            setBusy("approve");
            void sending.run(() => respondOverHttp(true)).finally(() => setBusy(null));
        } else if (socket && config?.approveEvent) {
            socket.emit(config.approveEvent, { item_id: inboxItem.itemId });
            setLocalStatus("approved");
        }
    };

    const reject = () => {
        if (HTTP_ANSWERED.includes(inboxItem.itemType)) {
            setBusy("reject");
            void sending.run(() => respondOverHttp(false)).finally(() => setBusy(null));
        } else if (socket && config?.rejectEvent) {
            socket.emit(config.rejectEvent, { item_id: inboxItem.itemId });
            setLocalStatus("rejected");
        }
    };

    return { status, isHandled, error, approve, reject, busy };
};
