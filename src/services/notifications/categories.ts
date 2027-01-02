// Single source of truth for notification categories.
//
// Adding a finer category is a ONE-LINE change here (plus two i18n keys):
// the manager's enablement resolver, the router's category assignment, and
// the settings panel all read this registry instead of hard-coded switches.
//
// The five coarse `group` values ARE the legacy `NotificationPreference`
// boolean columns. A group acts as a master switch that *hard-gates* every
// sub-category under it (so an old client that turned `enableMentions` off
// still suppresses every `mention_*` key, regardless of `categorySettings`).

/** The coarse groups == the legacy NotificationPreference boolean columns that act as master
 *  switches over their sub-categories. `reactions` has no column: its one category is its switch. */
export type CoarseGroup =
    | "chats"
    | "thread_replies"
    | "mentions"
    | "task_comments"
    | "reactions"
    | "inbox"
    | "ai_apps";

/** The NotificationPreference boolean field that backs each coarse group.
 *  Declared as a literal union (rather than importing NotificationPreference)
 *  to keep this module free of a type cycle with `types.ts`. */
export type CoarseField =
    | "enableChats"
    | "enableThreadReplies"
    | "enableMentions"
    | "enableTaskComments"
    | "enableInbox"
    | "enableAiApps";

export interface CategoryEntry {
    /** Stable persisted key. NEVER rename — it lives in `categorySettings`
     *  and in `mutedTargets[].categories`. */
    readonly key: string;
    /** Coarse group == the boolean column that hard-gates this key. */
    readonly group: CoarseGroup;
    /** i18n key under `t.services.notifications.categories.<labelKey>`. */
    readonly labelKey: string;
    /** i18n key under
     *  `t.services.notifications.settings.categoryDescriptions.<descriptionKey>`. */
    readonly descriptionKey: string;
    /** Enablement used when `categorySettings` has no explicit entry for
     *  `key`. All ship `true` (notifications on by default — non-breaking). */
    readonly defaultEnabled: boolean;
    /** When false, the sub-category has no dedicated toggle row in the
     *  settings panel (the lone member of a single-sub group is driven by
     *  the group master alone). Defaults to shown. */
    readonly hideSubToggle?: boolean;
}

export const NOTIFICATION_CATEGORIES = [
    {
        key: "chats",
        group: "chats",
        labelKey: "chats",
        descriptionKey: "chats",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    // Huddles (MIP-3895). Both are about a chat, so the Chats switch turns them off too. Their own
    // switches are in Settings → Huddles (MIP-3896), not under Chats here.
    {
        key: "huddle_ring",
        group: "chats",
        labelKey: "huddleRing",
        descriptionKey: "huddleRing",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        key: "huddle_start",
        group: "chats",
        labelKey: "huddleStart",
        descriptionKey: "huddleStart",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        key: "thread_replies",
        group: "thread_replies",
        labelKey: "threadReplies",
        descriptionKey: "threadReplies",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        key: "mention_chat",
        group: "mentions",
        labelKey: "mentionChat",
        descriptionKey: "mentionChat",
        defaultEnabled: true,
    },
    {
        key: "mention_thread",
        group: "mentions",
        labelKey: "mentionThread",
        descriptionKey: "mentionThread",
        defaultEnabled: true,
    },
    {
        key: "mention_task_body",
        group: "mentions",
        labelKey: "mentionTaskBody",
        descriptionKey: "mentionTaskBody",
        defaultEnabled: true,
    },
    {
        key: "mention_task_comment",
        group: "mentions",
        labelKey: "mentionTaskComment",
        descriptionKey: "mentionTaskComment",
        defaultEnabled: true,
    },
    {
        key: "mention_note_my",
        group: "mentions",
        labelKey: "mentionNoteMy",
        descriptionKey: "mentionNoteMy",
        defaultEnabled: true,
    },
    {
        key: "mention_note_task",
        group: "mentions",
        labelKey: "mentionNoteTask",
        descriptionKey: "mentionNoteTask",
        defaultEnabled: true,
    },
    {
        key: "mention_note_chat",
        group: "mentions",
        labelKey: "mentionNoteChat",
        descriptionKey: "mentionNoteChat",
        defaultEnabled: true,
    },
    {
        key: "task_comments",
        group: "task_comments",
        labelKey: "taskComments",
        descriptionKey: "taskComments",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        // A BlockNote INLINE comment left on a task body or note (surface
        // 5/6/7/8), fanned out to that surface's owner + stakeholders even
        // without an @-mention. Grouped under `task_comments` deliberately:
        // both are "someone commented on your work", so it rides the existing
        // `enable_task_comments` coarse column instead of adding a sixth
        // master (which would need a backend migration). `hideSubToggle` keeps
        // the group a single master switch — a user who turns Task Comments
        // off silences these too, and there's no per-sub row to confuse them.
        key: "comments",
        group: "task_comments",
        labelKey: "comments",
        descriptionKey: "comments",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        // A task or milestone you are assigned or reported was closed (MIP-3057). A switch of
        // its own (MIP-3072) on the same `enable_task_comments` column; genos-api gates the
        // push by this key.
        key: "task_closed",
        group: "task_comments",
        labelKey: "taskClosed",
        descriptionKey: "taskClosed",
        defaultEnabled: true,
    },
    {
        // Someone reacted to your message (MIP-4120). One switch for the message in Genos and the
        // push, off until it is turned on; the Activity feed has it either way. The email has its
        // own (`emailCategories.ts`).
        key: "reactions",
        group: "reactions",
        labelKey: "reactions",
        descriptionKey: "reactions",
        defaultEnabled: false,
        hideSubToggle: true,
    },
    {
        key: "inbox",
        group: "inbox",
        labelKey: "inbox",
        descriptionKey: "inbox",
        defaultEnabled: true,
    },
    {
        // Fired locally (never by the websocket router) when a Spotlight /
        // thread / note agent run finishes while its surface is closed —
        // see `agentRunNotice.ts`. Grouped under `inbox` deliberately: it is
        // a system notice addressed to just this user, and reusing the group
        // keeps it on the existing `enable_inbox` column instead of adding a
        // sixth coarse master (which would need a backend migration).
        key: "agent_run_done",
        group: "inbox",
        labelKey: "agentRunDone",
        descriptionKey: "agentRunDone",
        defaultEnabled: true,
    },
    {
        // "Remind me about this message in 3 hours" coming due. Delivered by
        // the backend cron (`message_reminder_tick`), never by the router,
        // and grouped under `inbox` for the same reason as the entry above:
        // a system notice addressed to just this user, on the existing
        // `enable_inbox` column. Listed here so the toggle exists at all —
        // the push gate reads `categorySettings` by this key
        // (`webpush_gating._PUSH_DEFAULTS`), so without a row a user who
        // wants the inbox card but not the OS popup has no way to say so.
        key: "message_reminder",
        group: "inbox",
        labelKey: "messageReminder",
        descriptionKey: "messageReminder",
        defaultEnabled: true,
    },
    {
        // The same thing for a to-do row: "remind me about this to-do at 3pm".
        // Delivered by the same cron as the entry above (which drains both
        // kinds), on the same `enable_inbox` column. A SEPARATE key rather
        // than reusing `message_reminder`, because the two are asked for in
        // different places and someone who wants their to-do list to nag
        // them may well not want every flagged message to.
        key: "todo_reminder",
        group: "inbox",
        labelKey: "todoReminder",
        descriptionKey: "todoReminder",
        defaultEnabled: true,
    },
    {
        // And about a task or milestone (MIP-3058), from the same cron.
        key: "task_reminder",
        group: "inbox",
        labelKey: "taskReminder",
        descriptionKey: "taskReminder",
        defaultEnabled: true,
    },
    {
        // What the member's own AI apps did over MCP (MIP-1432, MIP-1452): the API files
        // a notice for the key's owner, because an MCP write runs AS them and so raises
        // none of the notifications another member's write would. Their own group (the
        // `enable_ai_apps` column), whose master hard-gates a switch per ACTION (17; the table is genos-api's
        // `services/ai_app_switches.py`, mirrored by `aiAppCategory`).
        // Since MIP-2009 only the RISKY actions start on (the four deletes, and since MIP-2063 note sharing, project members, a refusal burst and a new app or key; the API also
        // alerts for any call that changes 10+ items at once): the rest start off and show
        // in the Today card. Off stops the notice being made at all (feed row, toast and push): the API reads
        // the same keys (`mcp_notice._enabled`, `webpush_gating`). This lead entry only
        // titles the group, like `mentions`; the rows below are the switches.
        key: "ai_apps",
        group: "ai_apps",
        labelKey: "aiApps",
        descriptionKey: "aiApps",
        defaultEnabled: true,
        hideSubToggle: true,
    },
    {
        key: "ai_app_task_created",
        group: "ai_apps",
        labelKey: "aiAppTaskCreated",
        descriptionKey: "aiAppTaskCreated",
        defaultEnabled: false,
    },
    {
        key: "ai_app_task_status",
        group: "ai_apps",
        labelKey: "aiAppTaskStatus",
        descriptionKey: "aiAppTaskStatus",
        defaultEnabled: false,
    },
    {
        key: "ai_app_task_commented",
        group: "ai_apps",
        labelKey: "aiAppTaskCommented",
        descriptionKey: "aiAppTaskCommented",
        defaultEnabled: false,
    },
    {
        key: "ai_app_comment_deleted",
        group: "ai_apps",
        labelKey: "aiAppCommentDeleted",
        descriptionKey: "aiAppCommentDeleted",
        defaultEnabled: true,
    },
    {
        key: "ai_app_task_deleted",
        group: "ai_apps",
        labelKey: "aiAppTaskDeleted",
        descriptionKey: "aiAppTaskDeleted",
        defaultEnabled: true,
    },
    {
        key: "ai_app_milestone_created",
        group: "ai_apps",
        labelKey: "aiAppMilestoneCreated",
        descriptionKey: "aiAppMilestoneCreated",
        defaultEnabled: false,
    },
    {
        key: "ai_app_milestone_status",
        group: "ai_apps",
        labelKey: "aiAppMilestoneStatus",
        descriptionKey: "aiAppMilestoneStatus",
        defaultEnabled: false,
    },
    {
        key: "ai_app_milestone_deleted",
        group: "ai_apps",
        labelKey: "aiAppMilestoneDeleted",
        descriptionKey: "aiAppMilestoneDeleted",
        defaultEnabled: true,
    },
    {
        key: "ai_app_note_created",
        group: "ai_apps",
        labelKey: "aiAppNoteCreated",
        descriptionKey: "aiAppNoteCreated",
        defaultEnabled: false,
    },
    {
        // Off until the member opts in: an app can edit one note dozens of times in a row.
        key: "ai_app_note_edited",
        group: "ai_apps",
        labelKey: "aiAppNoteEdited",
        descriptionKey: "aiAppNoteEdited",
        defaultEnabled: false,
    },
    {
        // A comment thread started or answered on a note (MIP-1669), as "Task commented" is for a task.
        key: "ai_app_note_commented",
        group: "ai_apps",
        labelKey: "aiAppNoteCommented",
        descriptionKey: "aiAppNoteCommented",
        defaultEnabled: false,
    },
    {
        key: "ai_app_note_deleted",
        group: "ai_apps",
        labelKey: "aiAppNoteDeleted",
        descriptionKey: "aiAppNoteDeleted",
        defaultEnabled: true,
    },
    {
        key: "ai_app_todo_created",
        group: "ai_apps",
        labelKey: "aiAppTodoCreated",
        descriptionKey: "aiAppTodoCreated",
        defaultEnabled: false,
    },
    {
        key: "ai_app_todo_deleted",
        group: "ai_apps",
        labelKey: "aiAppTodoDeleted",
        descriptionKey: "aiAppTodoDeleted",
        defaultEnabled: true,
    },
    {
        // The risky kinds that are not a write of an item (MIP-2063), on until turned off: who can
        // open a note, who is in a project, a burst of refused requests, a new app or API key.
        key: "ai_app_note_sharing",
        group: "ai_apps",
        labelKey: "aiAppNoteSharing",
        descriptionKey: "aiAppNoteSharing",
        defaultEnabled: true,
    },
    {
        key: "ai_app_project_members",
        group: "ai_apps",
        labelKey: "aiAppProjectMembers",
        descriptionKey: "aiAppProjectMembers",
        defaultEnabled: true,
    },
    {
        key: "ai_app_refusal_burst",
        group: "ai_apps",
        labelKey: "aiAppRefusalBurst",
        descriptionKey: "aiAppRefusalBurst",
        defaultEnabled: true,
    },
    {
        key: "ai_app_app_connected",
        group: "ai_apps",
        labelKey: "aiAppAppConnected",
        descriptionKey: "aiAppAppConnected",
        defaultEnabled: true,
    },
] as const satisfies readonly CategoryEntry[];

/** Union of every fine category key — derived from the registry so the
 *  manager/router stay exhaustive when an entry is added or removed. */
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]["key"];

export const CATEGORY_BY_KEY = NOTIFICATION_CATEGORIES.reduce(
    (acc, entry) => {
        acc[entry.key] = entry;
        return acc;
    },
    {} as Record<NotificationCategory, CategoryEntry>
);

/** Coarse group -> the NotificationPreference boolean field that hard-gates it; null: none does. */
export const COARSE_FIELD: Record<CoarseGroup, CoarseField | null> = {
    chats: "enableChats",
    thread_replies: "enableThreadReplies",
    mentions: "enableMentions",
    task_comments: "enableTaskComments",
    reactions: null,
    inbox: "enableInbox",
    ai_apps: "enableAiApps",
};

const GROUP_ORDER: readonly CoarseGroup[] = [
    "chats",
    "thread_replies",
    "mentions",
    "task_comments",
    "reactions",
    "inbox",
    "ai_apps",
];

/** Display-ordered groups with their member sub-categories — used by the
 *  settings panel to render a group master switch + per-sub toggles. */
export const CATEGORY_GROUPS: ReadonlyArray<{
    group: CoarseGroup;
    field: CoarseField | null;
    entries: readonly CategoryEntry[];
}> = GROUP_ORDER.map((group) => ({
    group,
    field: COARSE_FIELD[group],
    entries: NOTIFICATION_CATEGORIES.filter((e) => e.group === group),
}));
