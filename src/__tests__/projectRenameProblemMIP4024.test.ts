/** What the project page says when a rename is refused (MIP-4024). */
import { describe, expect, it } from "vitest";

import { renameProblem } from "../features/admin/services/renameProblem";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { ChannelServiceError } from "../services/channel/channelService";

const words = en.common.profileEdit;
const refused = (said: string) => new ChannelServiceError("BACKEND_ERROR", said);

describe("a refused rename", () => {
    it("says that the name is taken", () => {
        const said = "409: Another project in this team already uses that name.";
        expect(renameProblem(refused(said), words)).toBe(words.projectNameTaken);
    });

    it.each([
        "409: This is archived and read-only. Restore it to make changes.",
        "403: Only the project owner or an editor can edit the project.",
        "Server ack timeout on channel.update (10000ms).",
    ])("says no more than that it failed for: %s", (said) => {
        expect(renameProblem(refused(said), words)).toBe(words.renameError);
    });

    it("has its sentence in every language", () => {
        const all = [en, ar, es, fr, hi, ja, zh].map(
            (one) => one.common?.profileEdit?.projectNameTaken
        );
        expect(all.every(Boolean)).toBe(true);
        expect(new Set(all).size).toBe(7);
    });
});
