import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

// The raw catalogs: the loader would fill a missing key with English and hide the gap.
const OTHERS = { ar, es, fr, hi, ja, zh } as const;

describe("the group profile dialog title (MIP-3885)", () => {
    it("keeps its English wording", () => {
        expect(en.chat.modals.gmProfile.title).toBe("Group Message Profile - {name}");
    });

    it.each(Object.entries(OTHERS))("is translated in %s", (_, catalog) => {
        const title = catalog.chat?.modals?.gmProfile?.title;
        expect(title).toContain("{name}");
        expect(title).not.toContain("Group Message Profile");
    });
});
