import { isIOSDevice, isStandaloneDisplay, useInstallPrompt } from "./useInstallPrompt";
import { useIsMobile } from "./useIsMobile";

// localStorage, not sessionStorage (contrast PermissionBanner): "no" to installing sticks
// across visits, for 30 days (re-asking every session is how install banners get hated).
// The stored value is the time of the dismissal. The old value "1" (dismissed for good) is
// read as "dismissed now" and rewritten, so nobody who already said no is asked again today.
const DISMISSED_KEY = "pwa:installBannerDismissed";
export const DISMISS_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const isDismissed = (now: number = Date.now()): boolean => {
    try {
        const raw = localStorage.getItem(DISMISSED_KEY);
        if (!raw) return false;
        let at = Number(raw);
        if (raw === "1" || !Number.isFinite(at)) {
            at = now;
            localStorage.setItem(DISMISSED_KEY, String(at));
        }
        return now - at < DISMISS_DAYS * DAY_MS;
    } catch {
        return false;
    }
};

export const markDismissed = (now: number = Date.now()) => {
    try {
        localStorage.setItem(DISMISSED_KEY, String(now));
    } catch {
        // Storage is blocked: the banner may show again next visit.
    }
};

/**
 * Pages where the install banner stays away: an open chat or thread (it sat on the last
 * messages and the composer) and a note open for reading or editing (it sat on the text).
 * The chat list, the task pages and the other lists keep it.
 */
export const isInstallBannerQuietRoute = (pathname: string): boolean =>
    /^\/workspace\/chat\/[^/]+\/[^/]+/.test(pathname) ||
    /^\/workspace\/notes\/.*\/note\/[^/]+/.test(pathname) ||
    /^\/workspace\/notes\/(?!folder\/)[^/]+\/[^/]+/.test(pathname);

/**
 * Whether the install banner would show on this device right now (the same conditions as
 * `InstallBanner` below). The first-screen prompt uses it to show one prompt, not both (MIP-1866).
 */
export const useInstallBannerEligible = (): boolean => {
    const isMobile = useIsMobile();
    const { canPrompt } = useInstallPrompt();
    if (!isMobile || isDismissed() || isStandaloneDisplay()) return false;
    return canPrompt || isIOSDevice();
};
