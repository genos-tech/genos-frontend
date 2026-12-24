/**
 * The mention switches of Settings > Notifications are stored under these keys and read by
 * genos-api, which pins the same names (`origin/tests/test_mention_switches.py`). A key renamed
 * on one side leaves its switch with no effect on pushes or emails. Change both together.
 */
import { describe, expect, it } from "vitest";

import { NOTIFICATION_CATEGORIES } from "../services/notifications/categories";
import { EMAIL_CATEGORIES } from "../services/notifications/emailCategories";

describe("mention switch names", () => {
    it("are the ones the API reads for a push", () => {
        const keys = NOTIFICATION_CATEGORIES.filter((c) => c.group === "mentions").map(
            (c) => c.key
        );
        expect([...keys].sort()).toEqual([
            "mention_chat",
            "mention_note_chat",
            "mention_note_my",
            "mention_note_task",
            "mention_task_body",
            "mention_task_comment",
            "mention_thread",
        ]);
    });

    it("are the ones the API reads for an email", () => {
        const keys = EMAIL_CATEGORIES.map((c) => c.serverKey).filter((k) =>
            k.startsWith("mention_")
        );
        expect([...keys].sort()).toEqual([
            "mention_chat",
            "mention_note",
            "mention_task",
            "mention_thread",
        ]);
    });
});
