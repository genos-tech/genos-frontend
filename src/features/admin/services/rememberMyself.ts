import {
    noteAccountMark,
    privateProfileFromWire,
    setPrivateProfile,
} from "../../../services/privateProfileStore";

/** `GET /user/me/`. */
export interface MeResponse {
    id: string;
    username: string;
    email: string;
    profile_image_file_name: string | null;
    is_offline_forced: boolean;
    custom_status: string | null;
    role: string | null;
    current_location: string | null;
    // Opt-out for showing location to others; optional so an older server
    // that omits it doesn't break parsing (treated as shared).
    location_shared?: boolean;
    about_me: string | null;
    ts_created_at: string;
    // No analytics for a marked account (MIP-2653); an older api omits it.
    is_internal?: boolean;
}

/**
 * Writes down who is signed in, where the workspace reads it at its start: the same keys as the
 * email and password sign-in. Email, country, location and bio stay in memory only (MIP-619).
 */
export const rememberMyself = (me: MeResponse): void => {
    localStorage.setItem("isSigningIn", "yes");
    localStorage.setItem("userName", me.username || "");
    localStorage.setItem("userId", me.id || "");
    localStorage.setItem("tsJoined", me.ts_created_at || "");
    localStorage.setItem("isOfflineForced", me.is_offline_forced ? "true" : "false");
    localStorage.setItem("role", me.role || "");
    localStorage.setItem("locationShared", me.location_shared === false ? "false" : "true");
    localStorage.setItem("customStatus", me.custom_status || "");
    localStorage.setItem("avatarImgPath", me.profile_image_file_name || "");
    setPrivateProfile(privateProfileFromWire(me));
    noteAccountMark(me);
};
