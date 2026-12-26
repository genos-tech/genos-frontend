/**
 * The panel beside the call window's pictures: which tab shows, and whether something came that I
 * have not seen. The choice is kept with the call, so it is there again after "Minimize".
 */
import { useEffect, useSyncExternalStore } from "react";

import { channelService } from "../../services/channel/channelService";
import { patchCall } from "./callStore";
import type { HuddleApp } from "./huddleApp";
import { huddleSession } from "./liveHuddles";
import { thingKey } from "./together/togetherApi";
import { useShared } from "./together/useShared";
import type { Call, PanelTab } from "./types";

const useUnread = (channelId: string): boolean =>
    useSyncExternalStore(
        channelService.subscribe,
        () => (channelService.getSnapshot().channels.get(channelId)?.unreadCount ?? 0) > 0
    );

export const useCallPanel = (call: Call, app: HuddleApp | null, isMobile: boolean) => {
    const shared = useShared(call);
    const unread = useUnread(call.channelId);
    const tabs: PanelTab[] = app ? ["chat", "people"] : ["people"];
    // The tab I chose stays while its list is on its way, so the chat is not read in its place.
    if (app && (shared.items !== null || call.panel === "together")) tabs.push("together");
    const wanted = call.panel !== undefined ? call.panel : isMobile || !app ? null : "chat";
    const open = wanted === null ? null : tabs.includes(wanted) ? wanted : tabs[0];

    // Put on the call by somebody else, and not looked at yet.
    const me = huddleSession()?.userId;
    const theirs = (shared.items ?? []).filter((item) => item.sharedBy !== me).map(thingKey);
    const hasNewThing = theirs.some((key) => !call.seenShared?.includes(key));
    const list = theirs.join();
    const isLooking = open === "together";
    useEffect(() => {
        if (isLooking && hasNewThing) patchCall({ seenShared: list.split(",") });
    }, [isLooking, hasNewThing, list]);

    return {
        shared,
        unread,
        newThing: hasNewThing && !isLooking,
        control: {
            open,
            tabs,
            hasNew: (unread && app !== null) || hasNewThing,
            show: (tab: PanelTab | null) => patchCall({ panel: tab }),
        },
    };
};
