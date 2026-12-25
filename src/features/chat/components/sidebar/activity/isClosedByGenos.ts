import { isGenosAuthor } from "../../../../../components/ui/avatars/isGenosAuthor";
import { ActivityMessageProps } from "../../../../../types/chat";

// A task that no person closed (a merged pull request, or another automation): the row is
// Genos's, with its name and mark (MIP-3901).
export const isClosedByGenos = (activity: ActivityMessageProps): boolean =>
    activity.isTaskClosed === true && isGenosAuthor(activity.senderId);
