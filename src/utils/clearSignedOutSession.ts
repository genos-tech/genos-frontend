import { AUTH_LOCAL_STORAGE_KEYS } from "../context/authState";
import { analytics } from "../services/analytics";
import { clearPrivateProfile } from "../services/privateProfileStore";
import { clearAllEditorDrafts } from "./editorDraftStorage";
import { forgetPersonsRows } from "./forgetPersonsRows";
import { clearSignOutLeftovers } from "./signOutLeftovers";

/**
 * What a sign-out made on this page clears in the browser, shared by the menu (`useSignOut`), the
 * team page and the invite page so that they cannot drift. The caller ends the session on the
 * server first, and moves on only once this is done: a full reload would cut the wipe off.
 *
 * `userId`, `signInEmail`, device preferences and a pending invite stay. IndexedDB is wiped too
 * (MIP-809): a signed-out device keeps no team cache (the roster with its emails, inbox, tasks,
 * messages, to-dos and note text), at the price of a cold load at the next sign-in.
 */
export const clearSignedOutSession = async (): Promise<void> => {
    // First: `clearSignOutLeftovers` leaves a signed-in browser alone.
    AUTH_LOCAL_STORAGE_KEYS.forEach((key) => localStorage.setItem(key, ""));
    localStorage.setItem("isOfflineForced", "false");
    clearPrivateProfile();
    clearAllEditorDrafts();
    analytics.reset();
    // Never throws: a wipe that cannot finish must not strand someone signed in on a screen
    // that says they are not.
    await clearSignOutLeftovers();
    forgetPersonsRows();
};
