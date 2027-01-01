import { afterEach, describe, expect, it, vi } from "vitest";

import { iosSmartBanner } from "../../scripts/iosSmartBanner";
import { appStoreUrl } from "../lp/seo/iosAppId";

/** The tags the build adds to `index.html` for this value of the switch. */
function tags(value: string | undefined) {
    const plugin = iosSmartBanner();
    (plugin.configResolved as (config: unknown) => void)({ env: { VITE_IOS_APP_ID: value } });
    return (plugin.transformIndexHtml as () => unknown[])();
}

describe("the switch of the iPhone app (MIP-4066)", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it("is off without the app's number, and for anything that is not one", () => {
        for (const value of [undefined, "", "true", "123", '1234567"><script>']) {
            expect(tags(value)).toEqual([]);
            expect(appStoreUrl(value)).toBeNull();
        }
    });

    it("offers the app in Safari and links to its page", async () => {
        expect(tags("6852608261")).toEqual([
            {
                tag: "meta",
                attrs: { name: "apple-itunes-app", content: "app-id=6852608261" },
                injectTo: "head",
            },
        ]);
        vi.stubEnv("VITE_IOS_APP_ID", "6852608261");
        const { IOS_APP_URL } = await import("../lp/seo/iosApp");
        expect(IOS_APP_URL).toBe("https://apps.apple.com/app/id6852608261");
    });
});
