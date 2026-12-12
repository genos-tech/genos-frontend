import { useCallback, useEffect } from "react";

import { useAuth } from "../../../context/authState";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import type { MessageProps } from "../../../types/chat";
import { isRealTaskId } from "../../tasks/utils/taskPreviewPaneVisibility";
import type { VisibleRange } from "../hooks/useScrollManagement";
import { MAX_CARDS_PER_REQUEST, prefetchTaskCards, updateTaskCardViewer } from "./taskCardStore";

/** How many rows before a block of cards is reached it is asked for: half a second of a hard
 *  fling, longer than a slow answer takes at a normal scroll. */
const ROWS_AHEAD = 25;

/**
 * The tasks whose cards `range` is about to need. Whole blocks of one request's size, so a
 * long scroll sends a request per block and not one per row.
 */
export const taskIdsToReadAhead = (
    messages: Pick<MessageProps, "taskId">[],
    range: VisibleRange
): number[] => {
    const size = MAX_CARDS_PER_REQUEST;
    const first = Math.max(0, range.startIndex - ROWS_AHEAD);
    const last = Math.min(messages.length - 1, range.endIndex + ROWS_AHEAD);
    if (last < first) return [];
    return messages
        .slice(Math.floor(first / size) * size, (Math.floor(last / size) + 1) * size)
        .map((m) => m.taskId)
        .filter((id): id is number => isRealTaskId(id));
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
    messages,
    landingIndex,
    viewerId,
}: {
    /** A project chat's main list. */
    enabled: boolean;
    messages: Pick<MessageProps, "taskId">[];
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
    const readAhead = useCallback(
        (range: VisibleRange) => {
            const { enabled, messages, viewerId } = latest.current;
            if (!enabled) return;
            prefetchTaskCards(taskIdsToReadAhead(messages, range), {
                accessToken: getToken(),
                userId: viewerId,
            });
        },
        [getToken, latest]
    );
    useEffect(() => {
        if (enabled) readAhead({ startIndex: landingIndex, endIndex: landingIndex });
    }, [enabled, landingIndex, messages, readAhead, sessionKey, viewerId]);
    return readAhead;
};
