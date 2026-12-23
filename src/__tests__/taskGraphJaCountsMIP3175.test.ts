/**
 * MIP-3175: the Japanese counts of the task graph read as counts ("label N 件"), not as a
 * number followed by a particle and a past-tense sentence, and past due is one word.
 */
import { describe, expect, it } from "vitest";

import { fmt } from "../i18n";
import { ja } from "../i18n/locales/ja";

const diagram = ja.tasks!.diagram!;

describe("task graph counts in Japanese (MIP-3175)", () => {
    it("says the three header counts as a short label and a number", () => {
        expect(fmt(diagram.overdueCount!, { count: 1 })).toBe("締切超過 1 件");
        expect(fmt(diagram.dueSoonCount!, { count: 2 })).toBe("まもなく締切 2 件");
        expect(fmt(diagram.blockedCount!, { count: 3 })).toBe("ブロック中 3 件");
    });

    it("counts late tasks with the row's word in the schedule headline (MIP-3227)", () => {
        expect(fmt(diagram.headline!.late!, { count: 2 })).toBe("2 件が遅れ");
    });
});
