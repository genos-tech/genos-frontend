import { ActivityMessageProps } from "../../../../../types/chat";
import { isClosedByGenos } from "./isClosedByGenos";

// The rows whose avatar `ActivityAvatar` may draw as a button of its own: every chat's, a task's
// or task note's (the project's), and a person's close (the person). A shared personal note's
// mention (6) has an icon, and a close no person made has the Genos mark.
export const hasButtonAvatar = (activity: ActivityMessageProps): boolean =>
    activity.chatType !== 6 && !isClosedByGenos(activity);
