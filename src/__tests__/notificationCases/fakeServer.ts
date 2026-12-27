/** What the page gets when it asks the server. In a file of its own: the mocks of the test read it
 *  while the app's modules are still loading. */
import type { LiveList } from "../../features/huddle/types";
import type { Team } from "../../types/admin";
import type { InboxItemProps } from "../../types/common";

export const server = {
    huddles: {
        huddles: [],
        missed: [],
        dismissed: [],
        quiet: [],
        rings: [],
    } as unknown as LiveList,
    /** Mika's teams. */
    teams: [] as Team[],
    openTeam: "",
    /** What is new in the Inbox of each team. */
    inbox: {} as Record<string, InboxItemProps[]>,
    /** What the page has of the open team's Inbox. */
    stored: [] as InboxItemProps[],
};
