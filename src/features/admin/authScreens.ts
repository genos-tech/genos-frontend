import { ScreenLoadFailed } from "../../components/ui/feedback/ScreenLoadFailed";
import { preloadWhenIdle, screenWhenLoaded } from "../../utils/preloadableLazy";

/**
 * The screens of the sign-in family that a person meets now and then. Each is fetched apart from
 * the entry chunk (MIP-3909); `/signin` and `/signup` stay in it.
 */
export const AcceptInviteHandler = screenWhenLoaded(
    () => import("./components/AcceptInviteHandler").then((m) => m.AcceptInviteHandler),
    ScreenLoadFailed
);
export const AppReturnPage = screenWhenLoaded(
    () => import("./components/AppReturnPage").then((m) => m.AppReturnPage),
    ScreenLoadFailed
);
export const JoinTeam = screenWhenLoaded(
    () => import("./components/joinTeamFrom").then((m) => m.JoinTeam),
    ScreenLoadFailed
);
export const OAuthConsentPage = screenWhenLoaded(
    () => import("./components/OAuthConsentPage").then((m) => m.OAuthConsentPage),
    ScreenLoadFailed
);
export const OAuthSuccessHandler = screenWhenLoaded(
    () => import("./components/OAuthSuccessHandler").then((m) => m.OAuthSuccessHandler),
    ScreenLoadFailed
);
export const ResetPasswordForm = screenWhenLoaded(
    () => import("./components/ResetPasswordForm").then((m) => m.ResetPasswordForm),
    ScreenLoadFailed
);
export const VerifyEmailHandler = screenWhenLoaded(
    () => import("./components/VerifyEmailHandler").then((m) => m.VerifyEmailHandler),
    ScreenLoadFailed
);

const BY_PATH: Record<string, { preload: () => Promise<void> }> = {
    "/accept-invite": AcceptInviteHandler,
    "/jointeam": JoinTeam,
    "/oauth/app": AppReturnPage,
    "/oauth/app/return": AppReturnPage,
    "/oauth/consent": OAuthConsentPage,
    "/oauth/success": OAuthSuccessHandler,
    "/reset-password": ResetPasswordForm,
    "/verify-email": VerifyEmailHandler,
};

/** The router matches a path whatever its case and with or without a last slash. */
const normalized = (pathname: string) => pathname.toLowerCase().replace(/\/+$/, "");

/** The fetch of the screen this address opens on, if it is one of these. */
export const preloadAuthScreen = (pathname: string): Promise<void> | undefined =>
    BY_PATH[normalized(pathname)]?.preload();

/**
 * `/jointeam` is moved to without loading the page again: from the forms here, and from the
 * workspace's team menu. Fetching it beforehand lets it draw at once.
 */
export const preloadJoinTeamLater = (pathname: string): void => {
    if (normalized(pathname).startsWith("/workspace")) preloadWhenIdle(JoinTeam.preload);
};
