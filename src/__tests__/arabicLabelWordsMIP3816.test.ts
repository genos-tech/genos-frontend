/** Arabic labels and buttons carry the meaning they have on screen (MIP-3816). */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";

const at = (path: string): unknown =>
    path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], ar);

const LABELS: Array<[string, string]> = [
    ["tasks.mobile.back", "رجوع"],
    ["admin.connectedTeams.decline", "رفض"],
    ["tasks.customFields.clearValue", "مسح"],
    ["tasks.linkedPr.connectButton", "ربط GitHub"],
    ["calendar.connectButton", "ربط Google"],
    ["admin.auth.signIn.continueWithGoogle", "المتابعة باستخدام Google"],
    ["admin.auth.signIn.continueWithGithub", "المتابعة باستخدام GitHub"],
    ["agentApproval.due", "الاستحقاق"],
    ["agentApproval.fieldLabels.due_date", "الاستحقاق"],
    ["agentApproval.start", "البدء"],
    ["calendar.event.startLabel", "البدء"],
    ["calendar.repeat.label", "التكرار"],
];

describe("Arabic label words", () => {
    it.each(LABELS)("%s reads %s", (path, word) => {
        expect(at(path)).toBe(word);
    });
});
