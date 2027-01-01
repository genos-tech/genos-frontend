import { ComponentType, useEffect, useState } from "react";

import { rememberPeople } from "../../components/ui/avatars/userDirectory";
import type { UserProps } from "../../types/admin";
import { useCallState } from "./callStore";
import { callScreens } from "./huddle";
import { HuddleApp, HuddleAppContext } from "./huddleApp";
import { huddleSession } from "./liveHuddles";
import { planDialog } from "./needsPlan";
import { IN_CALL_LOCK, useRings } from "./ringing";

type Rings = ComponentType<{ accessToken: string | null }>;

/** The ringing cards and their sound, fetched the first time there is one to show. */
const useRingCards = (): Rings | null => {
    const { rings, join } = useRings();
    const wanted = rings.length > 0 || join !== null;
    const [cards, setCards] = useState<Rings | null>(null);
    useEffect(() => {
        if (!wanted || cards) return;
        // Not fetched (the app was updated under this tab): the chat still shows "Join".
        void import("./HuddleRings")
            .then((loaded) => setCards(() => loaded.HuddleRings))
            .catch(() => {});
    }, [wanted, cards]);
    return wanted ? cards : null;
};

/** Says to the browser's other tabs that this one is in a call (`IN_CALL_LOCK`). */
const useInCallLock = (inCall: boolean) => {
    useEffect(() => {
        if (!inCall) return undefined;
        let isOver = false;
        let release = () => {};
        const hold = () =>
            new Promise<void>((done) => {
                if (isOver) done();
                else release = done;
            });
        void navigator.locks?.request(IN_CALL_LOCK, { mode: "shared" }, hold).catch(() => {});
        return () => {
            isOver = true;
            release();
        };
    }, [inCall]);
};

/**
 * Draws the call that runs, and the huddles that ring, over every page and across teams (MIP-3532,
 * MIP-3895). Nothing without one of them.
 */
export const HuddleHost = ({
    members,
    app = null,
}: {
    members: Record<string, UserProps>;
    /** What the full view's side panel borrows from the app; without it there is no panel. */
    app?: HuddleApp | null;
}) => {
    const channelId = useCallState((s) => s.call?.channelId);
    // The next team's list does not have these people; their names must stay in the call.
    useEffect(() => {
        if (channelId) rememberPeople(Object.values(members));
    }, [channelId, members]);
    useInCallLock(!!channelId);
    // The check before joining is one of the call's screens, and comes before there is a call.
    const previews = useCallState((s) => s.preview !== null);
    const Screens = channelId || previews ? callScreens() : null;
    const Cards = useRingCards();
    const PlanDialog = useCallState((s) => s.needsPlan) ? planDialog() : null;
    return (
        <>
            {Screens && (
                <HuddleAppContext.Provider value={app}>
                    <Screens />
                </HuddleAppContext.Provider>
            )}
            {Cards && <Cards accessToken={huddleSession()?.accessToken ?? null} />}
            {PlanDialog && <PlanDialog />}
        </>
    );
};
