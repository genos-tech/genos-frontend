/** What the page gets when it asks the server. In a file of its own: the mocks of the test read it
 *  while the app's modules are still loading. */
import type { LiveList } from "../../features/huddle/types";
import type { InboxItemProps } from "../../types/common";

export const server = {
    huddles: {
        huddles: [],
        missed: [],
        dismissed: [],
        quiet: [],
        rings: [],
    } as unknown as LiveList,
    /** What the next sync of the Inbox brings. */
    inbox: [] as InboxItemProps[],
    /** What the page has of the Inbox. */
    stored: [] as InboxItemProps[],
};
