/**
 * What the server calls the push of each category here (`webpush_gating._PUSH_DEFAULTS` in
 * genos-api). The record is exhaustive: a new category does not compile until its push is named,
 * or `null` says that the server sends none and the page raises the card at once.
 *
 * The two sides are pinned by a test each (`pushCategoriesMIP3654.test.ts` here,
 * `test_push_categories_contract.py` there), with the same list. Change both together.
 */
import type { NotificationCategory } from "./categories";

export const SERVER_PUSH_CATEGORY: Record<NotificationCategory, string | null> = {
    chats: "chats",
    huddle_ring: "huddle_ring",
    huddle_start: "huddle_start",
    thread_replies: "thread_replies",
    mention_chat: "mention_chat",
    mention_thread: "mention_chat",
    mention_task_body: "mention_task",
    mention_task_comment: "mention_chat",
    mention_note_my: "mention_note",
    mention_note_task: "mention_task",
    mention_note_chat: "mention_note",
    task_comments: "task_comments",
    comments: "comments",
    task_closed: "task_closed",
    reactions: "reactions",
    inbox: "inbox",
    agent_run_done: "agent_run_done",
    message_reminder: "message_reminder",
    todo_reminder: "todo_reminder",
    task_reminder: "task_reminder",
    // A change of 10 or more items at once.
    ai_apps: "ai_app",
    ai_app_task_created: "ai_app_task_created",
    ai_app_task_status: "ai_app_task_status",
    ai_app_task_commented: "ai_app_task_commented",
    ai_app_comment_deleted: "ai_app_comment_deleted",
    ai_app_task_deleted: "ai_app_task_deleted",
    ai_app_milestone_created: "ai_app_milestone_created",
    ai_app_milestone_status: "ai_app_milestone_status",
    ai_app_milestone_deleted: "ai_app_milestone_deleted",
    ai_app_note_created: "ai_app_note_created",
    ai_app_note_edited: "ai_app_note_edited",
    ai_app_note_commented: "ai_app_note_commented",
    ai_app_note_deleted: "ai_app_note_deleted",
    ai_app_todo_created: "ai_app_todo_created",
    ai_app_todo_deleted: "ai_app_todo_deleted",
    ai_app_note_sharing: "ai_app_note_sharing",
    ai_app_project_members: "ai_app_project_members",
    ai_app_refusal_burst: "ai_app_refusal_burst",
    ai_app_app_connected: "ai_app_app_connected",
};

/** Pushed even to a device that is in use: the server never holds these back (`presence_scope`). */
export const PUSHED_WHILE_IN_USE: ReadonlySet<NotificationCategory> = new Set([
    "message_reminder",
    "todo_reminder",
    "task_reminder",
]);
