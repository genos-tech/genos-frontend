/**
 * The page's categories and the pushes of genos-api, pinned to one list. `PUSHED` is the same as in
 * genos-api (`origin/tests/test_push_categories_contract.py`), which compares it with the server's
 * own table. A category missing here is a card shown twice, or never.
 */
import { describe, expect, it } from "vitest";

import { CATEGORY_BY_KEY } from "../services/notifications/categories";
import { SERVER_PUSH_CATEGORY } from "../services/notifications/pushCategories";

const PUSHED = [
    "agent_run_done",
    "ai_app",
    "ai_app_app_connected",
    "ai_app_comment_deleted",
    "ai_app_milestone_created",
    "ai_app_milestone_deleted",
    "ai_app_milestone_status",
    "ai_app_note_commented",
    "ai_app_note_created",
    "ai_app_note_deleted",
    "ai_app_note_edited",
    "ai_app_note_sharing",
    "ai_app_project_members",
    "ai_app_refusal_burst",
    "ai_app_task_commented",
    "ai_app_task_created",
    "ai_app_task_status",
    "ai_app_todo_created",
    "ai_app_todo_deleted",
    "chats",
    "comments",
    "huddle_ring",
    "huddle_start",
    "inbox",
    "mention_chat",
    "mention_note",
    "mention_task",
    "mention_thread",
    "message_reminder",
    "reactions",
    "task_closed",
    "task_comments",
    "task_reminder",
    "thread_replies",
    "todo_reminder",
];

/** Pushed, but no event of the open page: `reactions` has no notice in the page, and the API sends
 *  a thread mention as `mention_chat`. */
const PUSH_ONLY = ["mention_thread", "reactions"];

describe("push categories", () => {
    it("every category of the page names its push", () => {
        expect(Object.keys(SERVER_PUSH_CATEGORY).sort()).toEqual(
            Object.keys(CATEGORY_BY_KEY).sort()
        );
    });

    it("every push is known to the page, and none is made up", () => {
        const named = new Set(Object.values(SERVER_PUSH_CATEGORY).filter((c) => c !== null));
        expect([...named, ...PUSH_ONLY].sort()).toEqual(PUSHED);
    });
});
