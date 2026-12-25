/**
 * Browser storage that outlives a sign-out unless it is cleared (MIP-2255).
 *
 * Shared by a sign-out made on the page (`clearSignedOutSession`) and the forced one
 * (`AuthContext.forceSignOut`) so the two cannot drift: a shared or stolen
 * laptop must not show the last person's AI questions.
 *
 * `signInEmail` is NOT here: it is only ever written when the person ticked
 * "remember my email" on the sign-in form, so keeping it is their opt-in.
 */
import { closeLocalCache } from "../db/localCacheGate";
import { DatabaseUtils } from "../db/utils/database";
import { UNSAVED_NOTE_BODY_PREFIX } from "../features/notes/common/services/unsavedNoteBody";
import { TASK_DRAFT_KEY } from "../features/tasks/services/taskDraftKey";
import {
    stopKeepingUnsavedBodies,
    UNSAVED_TASK_BODY_PREFIX,
} from "../features/tasks/services/unsavedTaskBody";
import { unsubscribeFromPush } from "../services/notifications/pushSubscription";

// Exact keys: the chat thread memory (which thread the person had open), the
// per-browser device id that ties a push subscription to this device, and the
// new-task form's draft (MIP-3673).
const EXACT_KEYS = ["chatThreadMemory", "genos.deviceId", TASK_DRAFT_KEY];

// Prefixes: per-team history buckets, and the Spotlight conversation
// ("spotlight:session:v1:<teamId>", up to 10 AI turns per team).
const KEY_PREFIXES = [
    "genos.history.v1.",
    "spotlight:session:v1:",
    UNSAVED_TASK_BODY_PREFIX,
    UNSAVED_NOTE_BODY_PREFIX,
];

const isBrowserSignedIn = (): boolean => localStorage.getItem("isSigningIn") === "yes";

export const clearSignOutLocalStorage = (): void => {
    stopKeepingUnsavedBodies();
    try {
        const doomed: string[] = [...EXACT_KEYS];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && KEY_PREFIXES.some((p) => k.startsWith(p))) doomed.push(k);
        }
        doomed.forEach((k) => localStorage.removeItem(k));
    } catch {
        // Storage may be unavailable in some embedded contexts.
    }
};

/**
 * Local storage plus the IndexedDB cache (team stores and every per-document
 * Yjs database), and the browser's push subscription: a push shows message text
 * and comes without a session. Never throws: a wipe that cannot finish must not keep
 * someone signed in on a screen that says they are not.
 *
 * Every caller has emptied `isSigningIn` first. Once it says "yes" again the storage belongs to
 * a new session, possibly of another tab, and is left alone (MIP-3664).
 */
export const clearSignOutLeftovers = async (): Promise<void> => {
    if (isBrowserSignedIn()) return;
    closeLocalCache();
    clearSignOutLocalStorage();
    const unsubscribed = unsubscribeFromPush();
    try {
        await DatabaseUtils.wipeLocalCache(isBrowserSignedIn);
    } catch (error) {
        console.error("Could not clear the local cache on sign-out:", error);
    }
    await unsubscribed;
};
