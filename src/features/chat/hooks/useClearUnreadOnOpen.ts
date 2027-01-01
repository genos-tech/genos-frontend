import { useEffect } from "react";

import { channelService } from "../../../services/channel/channelService";

/**
 * A pane showing a chat takes the person's own "unread" mark off it. Keyed on the chat alone, so
 * a mark made while the chat stays open remains until it is opened again.
 */
export const useClearUnreadOnOpen = (channelId: string | null | undefined): void => {
    useEffect(() => {
        if (!channelId) return;
        return channelService.clearUnreadOnOpen(String(channelId));
    }, [channelId]);
};
