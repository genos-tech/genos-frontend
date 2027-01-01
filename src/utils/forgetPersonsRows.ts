import { forgetAppDrafts } from "../features/chat/appDrafts/appDraftStore";
import { forgetTeamChats } from "../features/chat/services/readTeamChat";
import { forgetTaskCards } from "../features/chat/taskCards/taskCardStore";
import { resetDecisions } from "../features/notes/decisions/decisionsStore";
import { forgetFilterLines } from "../features/safety/filterLine/filterLineStore";
import { resetProjectScopes } from "../features/tasks/state/projectStatusScopeStore";
import { forgetToday } from "../features/today/todayMemory";
import { forgetApiWaiting } from "../services/api";

/**
 * What this page still holds in memory after a sign-out that does not reload it: the one made
 * here (`clearSignedOutSession`) and the one heard from another tab (`AuthContext`).
 */
export const forgetPersonsRows = (): void => {
    // The statuses the next person's rows hold are not this person's (MIP-2000).
    resetProjectScopes();
    // Nor are the task cards they could read (MIP-2484).
    forgetTaskCards();
    // Nor the drafts apps left for them (MIP-3521).
    forgetAppDrafts();
    // Nor a request of theirs still waiting to be sent again (MIP-3660).
    forgetApiWaiting();
    // Nor the words the filter found in what they wrote (MIP-3694).
    forgetFilterLines();
    // Nor the last "Today" they were shown (MIP-3884).
    forgetToday();
    // Nor the names of chats in their other teams (MIP-4154).
    forgetTeamChats();
    // Nor how many decisions they could see (MIP-4235).
    resetDecisions();
};
