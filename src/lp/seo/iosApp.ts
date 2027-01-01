/**
 * The switch of everything that sends people to the iPhone app (MIP-4066). Off unless the build
 * has `VITE_IOS_APP_ID`, the app's number in the App Store: no Smart App Banner, no link. It is
 * set only once the app is public, or the links lead to a page that is not there.
 *
 * Read by the app (Vite puts the value in) and by the build's own Node steps, as in
 * `desktopDownload.ts`.
 */
import { appStoreUrl } from "./iosAppId";

const node = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;

export const IOS_APP_URL: string | null = appStoreUrl(
    typeof import.meta.env === "undefined"
        ? node?.env?.VITE_IOS_APP_ID
        : import.meta.env.VITE_IOS_APP_ID
);
