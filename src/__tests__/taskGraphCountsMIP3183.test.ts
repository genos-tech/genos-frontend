/**
 * MIP-3183: the header counts of the task graph agree with the number (es, fr), with each
 * other (ar, feminine like "tasks") and read as "label N 项" in Chinese.
 */
import { describe, expect, it } from "vitest";

import { fmt } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { zh } from "../i18n/locales/zh";

const counts = (locale: typeof es, count: number) => {
    const d = locale.tasks!.diagram!;
    return [d.overdueCount!, d.dueSoonCount!, d.blockedCount!].map((s) => fmt(s, { count }));
};

describe("task graph header counts (MIP-3183)", () => {
    it.each([
        ["es, one", es, 1, ["1 vencida", "1 vence pronto", "1 bloqueada"]],
        ["es, three", es, 3, ["3 vencidas", "3 vencen pronto", "3 bloqueadas"]],
        ["fr, one", fr, 1, ["1 en retard", "1 bientôt à échéance", "1 bloquée"]],
        ["fr, three", fr, 3, ["3 en retard", "3 bientôt à échéance", "3 bloquées"]],
        ["ar", ar, 3, ["3 متأخرة", "3 مستحقة قريبا", "3 محظورة"]],
        ["zh", zh, 3, ["逾期 3 项", "即将到期 3 项", "已阻塞 3 项"]],
    ])("%s", (_, locale, count, expected) => {
        expect(counts(locale, count)).toEqual(expected);
    });
});
