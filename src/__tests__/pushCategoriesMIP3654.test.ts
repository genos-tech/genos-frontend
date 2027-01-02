/**
 * The page's categories and the pushes of genos-api, pinned to one list. `PUSHED` is the same as in
 * genos-api (`origin/tests/test_push_categories_contract.py`), which compares it with the server's
 * own table. A category missing here is a card shown twice, or never.
 */
import { describe, expect, it, vi } from "vitest";

import {
    CATEGORY_BY_KEY,
    CATEGORY_GROUPS,
    type NotificationCategory,
} from "../services/notifications/categories";
import { NotificationManager } from "../services/notifications/notificationManager";
import { SERVER_PUSH_CATEGORY } from "../services/notifications/pushCategories";
import { DEFAULT_NOTIFICATION_PREFERENCE } from "../services/notifications/types";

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
    "ai_app_task_deleted",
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

/** With no row of its own in the list of groups. Each says why. */
const OTHER_ROW: Record<string, string> = {};
/** Pushed, but with no switch or no message in Genos under that name. Each says why (MIP-4120). */
const NOT_IN_PAGE: Record<string, string> = {
    mention_thread: "The API sends a thread mention as `mention_chat`.",
};

const named = (page: string) => SERVER_PUSH_CATEGORY[page as NotificationCategory];

describe("push categories", () => {
    it("every category of the page names its push", () => {
        expect(Object.keys(SERVER_PUSH_CATEGORY).sort()).toEqual(
            Object.keys(CATEGORY_BY_KEY).sort()
        );
    });

    it("every push has a switch and a message in Genos, or a written reason; none is made up", () => {
        const pushes = new Set(Object.keys(CATEGORY_BY_KEY).map(named));
        const inPage = [...pushes].filter((c) => c !== null);
        expect([...inPage, ...Object.keys(NOT_IN_PAGE)].sort()).toEqual(PUSHED);
        expect(Object.values(NOT_IN_PAGE).every(Boolean)).toBe(true);
    });

    it("every category has its row in Settings > Notifications, or a written reason", () => {
        const rows = CATEGORY_GROUPS.flatMap((g) => g.entries.map((e) => e.key as string));
        expect([...rows, ...Object.keys(OTHER_ROW)].sort()).toEqual(
            Object.keys(CATEGORY_BY_KEY).sort()
        );
    });
});

describe("the switch for reactions", () => {
    const allows = (prefs: object) => {
        const manager = new NotificationManager({ currentUserId: "me" });
        manager.hydratePreferences({ ...DEFAULT_NOTIFICATION_PREFERENCE, ...prefs });
        return manager.isCategoryEnabled("reactions");
    };

    it("is off until it is turned on, and a stored choice counts", () => {
        expect(allows({})).toBe(false);
        expect(allows({ categorySettings: { reactions: true } })).toBe(true);
        expect(allows({ categorySettings: { reactions: false } })).toBe(false);
        // The email has its own.
        expect(allows({ categorySettings: { "email:reactions": true } })).toBe(false);
    });

    it("is written under its own name, which the push reads", () => {
        const onPreferencesChange = vi.fn();
        const manager = new NotificationManager({ currentUserId: "me", onPreferencesChange });
        manager.setGroupEnabled("reactions", true);
        expect(manager.isCategoryEnabled("reactions")).toBe(true);
        expect(onPreferencesChange.mock.lastCall?.[0]).toMatchObject({
            categorySettings: { reactions: true },
        });
    });
});
