/**
 * What is on the call, kept up to date (MIP-3966): read on joining, after a reconnect, and whenever
 * the server says that the chat's huddle changed, which it also says for a change of this list.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { useLiveHuddle } from "../liveHuddles";
import type { Call } from "../types";
import { fetchShared, putOnCall, SharedItem, SharedThing, takeOffCall } from "./togetherApi";

export type Shared = {
    /** Null until the server answered for this huddle, and on a server without the list. */
    items: readonly SharedItem[] | null;
    put: (thing: SharedThing) => Promise<boolean>;
    takeOff: (thing: SharedThing) => Promise<boolean>;
};

export const useShared = ({ huddleId, channelId, phase }: Call): Shared => {
    const [read, setRead] = useState<{ huddleId: string; items: SharedItem[] } | null>(null);
    // A new object with every word about this chat's huddle.
    const live = useLiveHuddle(channelId);
    // An answer to an older request must not undo a newer one.
    const asked = useRef(0);

    const run = useCallback(
        async (request: () => Promise<SharedItem[]>) => {
            const mine = ++asked.current;
            try {
                const items = await request();
                if (mine === asked.current) setRead({ huddleId, items });
                return true;
            } catch {
                return false;
            }
        },
        [huddleId]
    );

    useEffect(() => {
        if (phase === "connected") void run(() => fetchShared(huddleId));
    }, [huddleId, phase, live, run]);

    return {
        items: read?.huddleId === huddleId ? read.items : null,
        put: (thing) => run(() => putOnCall(huddleId, thing)),
        takeOff: (thing) => run(() => takeOffCall(huddleId, thing)),
    };
};
