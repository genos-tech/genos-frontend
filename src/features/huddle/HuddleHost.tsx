import { useEffect } from "react";

import { rememberPeople } from "../../components/ui/avatars/userDirectory";
import type { UserProps } from "../../types/admin";
import { useCallState } from "./callStore";
import { callScreens } from "./huddle";

/** Draws the call that runs, over every page and across teams (MIP-3532). Nothing without one. */
export const HuddleHost = ({ members }: { members: Record<string, UserProps> }) => {
    const channelId = useCallState((s) => s.call?.channelId);
    // The next team's list does not have these people; their names must stay in the call.
    useEffect(() => {
        if (channelId) rememberPeople(Object.values(members));
    }, [channelId, members]);
    const Screens = channelId ? callScreens() : null;
    return Screens ? <Screens /> : null;
};
