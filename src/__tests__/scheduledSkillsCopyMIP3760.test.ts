/**
 * The public pages say what is in the product: a saved skill can run on a schedule (MIP-3760).
 */
import { describe, expect, it } from "vitest";

import { FEATURES_MORE_COPY } from "../lp/copy/featuresMore";
import { SEGMENTS } from "../lp/segments";

const LINE = {
    en: "Skills: save an instruction and run it on a schedule",
    ja: "スキル：よく使う指示を保存して、スケジュールで実行する",
};

describe("scheduled skills on the public pages", () => {
    it.each(Object.keys(SEGMENTS) as Array<keyof typeof SEGMENTS>)(
        "%s lists it under what works now, with the plan it needs",
        (key) => {
            for (const lang of ["en", "ja"] as const) {
                const copy = SEGMENTS[key][lang];
                const plan = lang === "en" ? " (Core and up)" : "（Core以上）";
                expect(copy.now).toContain(LINE[lang] + plan);
                expect(copy.coming.join("\n")).not.toMatch(/Routines|ルーティン/);
            }
        }
    );

    it("the catch-up block (Features since MIP-4208) shows it as available on Core and up", () => {
        expect(FEATURES_MORE_COPY.en.secretary.points).toContainEqual({
            text: LINE.en,
            plan: "Core and up",
        });
        expect(FEATURES_MORE_COPY.ja.secretary.points).toContainEqual({
            text: "スキル：よく使う指示を保存して、スケジュールで実行",
            plan: "Core以上",
        });
    });
});
