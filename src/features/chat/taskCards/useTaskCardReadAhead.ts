import { useCallback, useEffect, useRef } from "react";

import { useAuth } from "../../../context/authState";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import type { MessageProps } from "../../../types/chat";
import { isRealTaskId } from "../../tasks/utils/taskPreviewPaneVisibility";
import type { VisibleRange } from "../hooks/useScrollManagement";
import {
    MAX_CARDS_PER_REQUEST,
    prefetchTaskCards,
    updateTaskCardViewer,
    type TaskCardMessage,
} from "./taskCardStore";

type Row = Pick<MessageProps, "taskId" | "tsUpdated">;

/** How many rows before a block of cards is reached it is asked for: half a second of a hard
 *  fling, longer than a slow answer takes at a normal scroll. */
const ROWS_AHEAD = 25;

/**
 * The messages whose cards `range` is about to need. Whole blocks of one request's size, so a
 * long scroll sends a request per block and not one per row.
 */
export const cardsToReadAhead = (messages: Row[], range: VisibleRange): TaskCardMessage[] => {
    const size = MAX_CARDS_PER_REQUEST;
    const first = Math.max(0, range.startIndex - ROWS_AHEAD);
    const last = Math.min(messages.length - 1, range.endIndex + ROWS_AHEAD);
    if (last < first) return [];
    return messages
        .slice(Math.floor(first / size) * size, (Math.floor(last / size) + 1) * size)
        .filter((m): m is TaskCardMessage => isRealTaskId(m.taskId));
};

/**
 * Reads a project chat's cards before their rows mount (MIP-3184), around where the chat opens
 * and then around what is on screen. A card that mounts unread is drawn short, grows when its
 * answer arrives, and moves everything under it.
 *
 * Returns the sink for the list's `rangeChanged`; it keeps one identity and renders nothing.
 */
export const useTaskCardReadAhead = ({
    enabled,
    chatKey,
    messages,
    landingIndex,
    viewerId,
}: {
    /** A project chat's main list. */
    enabled: boolean;
    /** Which chat the rows are of. */
    chatKey: string;
    messages: Row[];
    /** The row the list opens at. */
    landingIndex: number;
    viewerId: string;
}): ((range: VisibleRange) => void) => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        updateTaskCardViewer({ accessToken, userId: viewerId });
    }, [accessToken, viewerId]);

    const latest = useLatestRef({ enabled, messages, viewerId });
    const read = useCallback(
        (range: VisibleRange) => {
            const { enabled, messages, viewerId } = latest.current;
            if (!enabled) return;
            prefetchTaskCards(cardsToReadAhead(messages, range), {
                accessToken: getToken(),
                userId: viewerId,
            });
        },
        [getToken, latest]
    );
    // Where the reader is in this chat; nothing until its list has reported once.
    const at = useRef<{ chatKey: string; range: VisibleRange } | null>(null);
    const chatKeyRef = useLatestRef(chatKey);
    useEffect(() => {
        if (!enabled) return;
        const range = at.current?.chatKey === chatKey ? at.current.range : null;
        read(range ?? { startIndex: landingIndex, endIndex: landingIndex });
    }, [enabled, chatKey, landingIndex, messages, read, sessionKey, viewerId]);
    return useCallback(
        (range: VisibleRange) => {
            at.current = { chatKey: chatKeyRef.current, range };
            read(range);
        },
        [chatKeyRef, read]
    );
};
