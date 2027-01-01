/**
 * The phone app keeps the web app's code across its starts (MIP-3847): here the view it keeps says
 * which code files it has. The app fetches and checks them itself; this is only the list of names.
 * `public/app/code-boot.js` takes them back at the next start.
 */
import { keptVisit, tellApp } from "./webPart";

/** `public/sw.js`'s cache of code files. */
const ASSET_CACHE = "genos-assets-v1";
/** The worker stores a file after it has answered with it. */
const STORED_AFTER_MS = 2_000;

export const tellCodeFiles = (): void => {
    if (keptVisit() === null || !("caches" in window)) return;
    setTimeout(async () => {
        try {
            const cache = await caches.open(ASSET_CACHE);
            const paths = (await cache.keys())
                .map((request) => new URL(request.url).pathname)
                .filter((path) => /\.(js|css)$/.test(path));
            // With nothing to tell there is no worker here, and the app is to keep what it has.
            if (paths.length > 0) tellApp({ type: "code-list", paths });
        } catch {
            // A view that may not store anything.
        }
    }, STORED_AFTER_MS);
};
