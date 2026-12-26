/// <reference types="vite/client" />
/**
 * The switch of the Mac download page, `/download` (MIP-3503). Off unless the build has
 * `VITE_DESKTOP_DOWNLOAD=true`: no route, no footer link, no sitemap entry, and the address
 * answers 404.
 *
 * Read by the app (Vite puts the value in) and by the build's own Node steps, where
 * `import.meta.env` is not there and the variable is in the process environment.
 */
const node = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;

export const DESKTOP_DOWNLOAD_ON: boolean =
    (typeof import.meta.env === "undefined"
        ? node?.env?.VITE_DESKTOP_DOWNLOAD
        : import.meta.env.VITE_DESKTOP_DOWNLOAD) === "true";
