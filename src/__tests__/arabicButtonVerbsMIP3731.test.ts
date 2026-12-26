/**
 * Arabic buttons name the action (a verbal noun, or "تم" on a Done button), not a sentence about
 * somebody doing it (MIP-3731).
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";

const at = (path: string): unknown =>
    path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], ar);

const BUTTONS: Array<[string, string]> = [
    ["common.profileEdit.save", "حفظ"],
    ["chat.gmTags.saveButton", "حفظ"],
    ["tasks.savedFilters.saveConfirm", "حفظ"],
    ["notes.folders.save", "حفظ"],
    ["admin.projectProfile.save", "حفظ"],
    ["tasks.dependencies.modal.doneButton", "تم"],
    ["admin.inviteMembers.done", "تم"],
    ["common.actions.leave", "مغادرة"],
    ["common.leaveConfirm.leave", "مغادرة"],
    ["common.externalShares.offerCeilingEditor", "تعديل"],
    ["chat.channel.messageActions.edit", "تعديل"],
    ["chat.channel.attachments.remove", "إزالة"],
    ["chat.sidebar.chipMention", "إشارة"],
    ["notes.folders.create", "إنشاء"],
    ["notes.folders.move", "نقل"],
    ["common.editor.alertBlock", "تنبيه"],
];

describe("Arabic button words", () => {
    it.each(BUTTONS)("%s reads %s", (path, word) => {
        expect(at(path)).toBe(word);
    });
});
