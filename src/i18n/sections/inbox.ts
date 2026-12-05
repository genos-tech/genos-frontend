import { inbox } from "../locales/en/inbox";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withInbox = createSection("inbox", inbox);

/** For a parameter that takes the catalog with this section in it. */
export type InboxMessages = Messages & { inbox: typeof inbox };
