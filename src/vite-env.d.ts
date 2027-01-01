/// <reference types="vite/client" />

declare module "*.md" {
    const content: string;
    export default content;
}

interface ImportMetaEnv {
    readonly VITE_API_BASE_URL: string;
    /** Hours of inactivity (or of a sleeping laptop) before the page reloads
     *  itself. Optional; default 8. See `useIdleAutoReload`. */
    readonly VITE_IDLE_RELOAD_HOURS?: string;
    readonly VITE_WS_BASE_URL: string;
    readonly VITE_API_DJANGO_BASE_URL: string;
    readonly VITE_DJANGO_URL: string;
    readonly VITE_MEDIA_ROOT_DJANGO: string;
    readonly VITE_COLLAB_URL: string;
    /**
     * v3 messaging surface gate.
     *
     * When `"true"` (string), v3-only UI surfaces (`MessagesPaneV3`,
     * `ChannelListV3`) render alongside the legacy chat code. When
     * unset / any other value, only the legacy paths render — the
     * v3 service is still bootstrapped (so it can build up its
     * cache in the background) but its components are dormant.
     *
     * Production stays off until the v3 rewrite is fully wired.
     */
    readonly VITE_USE_V3_CHAT?: string;
    /** "true" shows the Mac app's download page, `/download` (MIP-3503). Unset = the page does
     *  not exist (`lp/seo/desktopDownload.ts`). */
    readonly VITE_DESKTOP_DOWNLOAD?: string;
    /** The iPhone app's number in the App Store: shows Safari's Smart App Banner and the App
     *  Store links. Set only once the app is public (`lp/seo/iosApp.ts`). */
    readonly VITE_IOS_APP_ID?: string;
    /** "off" = every project load asks for all task statuses (MIP-2000 kill switch). */
    readonly VITE_TASK_STATUS_SCOPE?: string;
    /**
     * VAPID public key (base64url) for Web Push. Same value as the
     * backend's `WEBPUSH_VAPID_PUBLIC_KEY`. When unset, the push subscribe
     * flow no-ops (in-app notifications are unaffected).
     */
    readonly VITE_VAPID_PUBLIC_KEY?: string;
    /** Cloudflare Turnstile site key (public). Unset = no human check on the sign-up,
     *  sign-in and password-reset forms (MIP-2294). */
    readonly VITE_TURNSTILE_SITE_KEY?: string;
    /** LiveKit's address, the media server of huddles: the same value as genos-api's
     *  `LIVEKIT_URL`. Read by `scripts/generate-serve-config.mjs`, which lets the browser
     *  connect to it; the app gets the address from the API. Unset = not allowed. */
    readonly VITE_LIVEKIT_URL?: string;
    /**
     * PostHog product analytics (see `services/analytics.ts`). Both are
     * PUBLIC client-side values — the project API key ships in the served
     * bundle by design. When either is unset, every analytics call
     * silently no-ops (local dev default). Same key on every deploy
     * domain → one PostHog project; events are distinguished by their
     * URL/host properties.
     */
    readonly VITE_POSTHOG_KEY?: string;
    readonly VITE_POSTHOG_HOST?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
