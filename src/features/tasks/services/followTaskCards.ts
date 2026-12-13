/**
 * Re-read the open project's tasks when one of its task cards is posted or rewritten
 * (MIP-3231).
 *
 * The card is pushed over the socket the moment a task is made or changed, also when an AI
 * app or a teammate did it. Without this the list waits for the 60 s change check.
 */

import { channelService } from "../../../services/channel/channelService";
import { onTaskCardPushed } from "./taskEvents";

/** The cards of one plan arrive together: one read for the burst. */
export const CARD_SETTLE_MS = 500;

export const followTaskCards = ({
    openProjectId,
    refresh,
}: {
    openProjectId: () => number | undefined;
    refresh: (projectId: number) => Promise<unknown>;
}): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let due = false;
    // One read at a time, and at most one waiting behind it: it covers every card until it starts.
    let queued = false;
    let running: Promise<unknown> = Promise.resolve();

    const flush = () => {
        // A hidden tab reads once, when it is shown again.
        if (!due || queued || document.visibilityState !== "visible") return;
        queued = true;
        running = running.then(() => {
            queued = false;
            due = false;
            const projectId = openProjectId();
            // A failed read is reported by the loader, and the 60 s check tries again.
            return projectId ? refresh(projectId).catch(() => {}) : undefined;
        });
    };

    const off = onTaskCardPushed((channelId) => {
        const open = openProjectId();
        if (!open) return;
        const channel = channelService.getSnapshot().channels.get(channelId);
        const project = channel?.projectId ?? channel?.legacyChatId;
        // Another project's card. A chat not in the store yet counts as the open one's.
        if (project != null && project !== open) return;
        due = true;
        if (timer === null) {
            timer = setTimeout(() => {
                timer = null;
                flush();
            }, CARD_SETTLE_MS);
        }
    });
    document.addEventListener("visibilitychange", flush);

    return () => {
        off();
        document.removeEventListener("visibilitychange", flush);
        if (timer !== null) clearTimeout(timer);
        due = false;
    };
};
