import { clearUserScopedLocalStorage } from "../../../context/authState";
import { DatabaseUtils } from "../../../db/utils";
import {
    noteAccountMark,
    privateProfileFromWire,
    setPrivateProfile,
} from "../../../services/privateProfileStore";
import type { SignInResponse } from "../../../types/admin";
import { takeReturn } from "../../../utils/pendingReturn";
import { markJustSignedIn } from "./firstWorkspace";

/**
 * Everything after the server has made a session: from the password, the code step, a passkey or
 * the sign-up email's link. Returns the page to open next, or null when the answer names nobody.
 */
export const startSession = async (
    signInRes: SignInResponse,
    setAccessToken: (token: string) => void
): Promise<string | null> => {
    // Capture the previously signed-in user before we touch
    // localStorage below, so we can decide whether to wipe the
    // previous user's caches. `userId` is intentionally preserved
    // across logout to support this comparison.
    const previousUserId = localStorage.getItem("userId");
    const isDifferentUser = previousUserId !== signInRes.user_id;

    if (isDifferentUser) {
        // Different user on this device — wipe the previous user's
        // localStorage (device-level UI prefs are preserved) so
        // their drafts / last-opened state / Spotlight history
        // don't leak into the new session.
        clearUserScopedLocalStorage();
        // Before the session shows: GuestGuard redirects as soon as it does, which
        // would open the next screen over the previous user's caches (MIP-2795).
        if (signInRes.user_id) await DatabaseUtils.clearTeamScopedStores();
    }

    setAccessToken(signInRes.access);
    localStorage.setItem("isSigningIn", "yes");
    localStorage.setItem("userName", signInRes.username || "");
    localStorage.setItem("userId", signInRes.user_id || "");
    localStorage.setItem("tsJoined", signInRes.ts_joined_at || "");
    localStorage.setItem("isOfflineForced", signInRes.is_offline_forced || "");
    localStorage.setItem("role", signInRes.role || "");
    // Store the string "false" only on an explicit opt-out; a missing
    // field (older server) leaves it shared, matching useAuth's read.
    localStorage.setItem("locationShared", signInRes.location_shared === false ? "false" : "true");
    localStorage.setItem("customStatus", signInRes.custom_status || "");
    localStorage.setItem("avatarImgPath", signInRes.profile_image_file_name || "");
    // Email, phone, country, location and bio: memory only (MIP-619).
    setPrivateProfile(privateProfileFromWire(signInRes));
    noteAccountMark(signInRes);

    if (!signInRes.user_id) {
        console.error("Failed to get userId from sign-in response:", signInRes);
        return null;
    }
    // Someone sent here to approve an AI app goes back to that request.
    const back = takeReturn();
    // One workspace only: the team page opens it without asking (MIP-4255).
    if (!back) markJustSignedIn();
    return back ?? "/jointeam";
};
