import type { Plugin } from "vite";

import { appId } from "../src/lp/seo/iosAppId";

/**
 * Safari on iPhone offers the app above the page (Apple's Smart App Banner). The tag goes into
 * `index.html`, which every page is made from. Only with `VITE_IOS_APP_ID` (`lp/seo/iosApp.ts`).
 */
export function iosSmartBanner(): Plugin {
    let id: string | null = null;
    return {
        name: "ios-smart-banner",
        configResolved(config) {
            id = appId(config.env.VITE_IOS_APP_ID);
        },
        transformIndexHtml() {
            if (!id) return [];
            return [
                {
                    tag: "meta",
                    attrs: { name: "apple-itunes-app", content: `app-id=${id}` },
                    injectTo: "head",
                },
            ];
        },
    };
}
