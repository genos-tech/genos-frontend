import type { ViaApp } from "../../features/tasks/utils/viaSource";
import type { NotificationCategory } from "./categories";

// The set of fine-grained category keys lives in `categories.ts` (the
// registry). `NotificationCategory` is derived from it; re-exported here so
// existing `import { NotificationCategory } from "./types"` sites keep working.
export type { NotificationCategory } from "./categories";

export interface MutedChatRef {
    chatType: number;
    chatId: string;
    /** Display name shown in the muted-chats settings list. Optional
     *  because legacy / freshly-hydrated entries from the backend may not
     *  yet carry a name; consumers should fall back to `chatId` when
     *  unset. */
    chatName?: string;
}

/** The kinds of object a per-object mute can target. `chat` overlaps the
 *  coarse `mutedChats` list intentionally — either matching is sufficient. */
export type MutedTargetType = "chat" | "thread" | "task" | "note";

/** A per-object mute. Identity is `(targetType, targetId)`; `categories`
 *  is a mutable attribute (scope), NOT part of identity. When `categories`
 *  is set the mute applies only to intents in those categories; when absent
 *  it mutes every category from that target. */
export interface MutedTargetRef {
    targetType: MutedTargetType;
    /** Always stored as a string; numeric source ids are normalized via
     *  `String(...)` at compare time. */
    targetId: string;
    /** Optional chat scope (used by `chat`/`thread` targets). */
    chatType?: number;
    /** Which note table `targetId` belongs to — 1 personal / 2 task / 3 chat.
     *  Required for a `note` target to mute anything: the three note tables
     *  have independent primary keys, so a bare note id names up to three
     *  different notes. Optional in the type only so entries stored before
     *  this field existed still parse; the server ignores those. */
    noteType?: number;
    /** Optional category scope. Empty/undefined = all categories. */
    categories?: NotificationCategory[];
    /** Optional display label for the settings list; falls back to id. */
    label?: string;
}

/** What `muteTarget` takes: a `MutedTargetRef` whose id may still be the number it is in
 *  the store (task, thread and note ids are numbers; the server takes the string form
 *  only, `muted_targets[].target_id must be a non-empty string`). The manager turns it
 *  into the string, so a stored / sent entry is always a `MutedTargetRef`. */
export type MutedTargetInput = Omit<MutedTargetRef, "targetId"> & { targetId: string | number };

export interface NotificationPreference {
    masterEnabled: boolean;
    // Coarse group masters (hard-gate their sub-categories).
    enableChats: boolean;
    enableThreadReplies: boolean;
    enableMentions: boolean;
    enableTaskComments: boolean;
    enableInbox: boolean;
    enableAiApps: boolean;
    /** Independent master for the EMAIL channel (sibling of the backend's
     *  `push_enabled`). Gates only email — in-app and push are untouched. */
    emailEnabled: boolean;
    /** Fine-grained per-category overrides layered on the coarse groups.
     *  `{ fineKey: boolean }`; an absent key inherits the category's
     *  `defaultEnabled`. Always PUT the FULL map (JSON field replace).
     *
     *  The map also carries the EMAIL channel's overrides under
     *  `email:`-prefixed keys — and those use the SERVER's category
     *  vocabulary (`email:mention_task`), not this client's finer one
     *  (`mention_task_body`/`mention_task_comment`), because the server is
     *  what reads them. See `emailCategories.ts`. */
    categorySettings: Record<string, boolean>;
    /** Coarse "mute whole chat" list. */
    mutedChats: MutedChatRef[];
    /** Fine per-object mute list (thread/task/note), optionally scoped. */
    mutedTargets: MutedTargetRef[];
    /** Slack-style "pause notifications" one-shot expiry — an absolute ISO
     *  instant (UTC). While `now < snoozeUntil` EVERYTHING is paused (in-app
     *  toasts here, push + email server-side). `null`/absent/past = no active
     *  one-shot pause. Cleared by PUTting explicit `null` (see `resume`). */
    snoozeUntil?: string | null;
    /** Recurring daily quiet window in the user's LOCAL wall-clock,
     *  overnight-capable (`start > end` spans midnight). `null`/absent or
     *  `enabled: false` = inactive. Evaluated in the zone `resolveDisplayZone`
     *  returns (`currentLocation > timezone`). */
    snoozeSchedule?: { enabled: boolean; start: string; end: string } | null;
}

// Default in-memory prefs used until the backend GET resolves. Designed so a
// freshly-loaded app behaves the same as the seeded backend defaults.
export const DEFAULT_NOTIFICATION_PREFERENCE: NotificationPreference = {
    masterEnabled: true,
    enableChats: true,
    enableThreadReplies: true,
    enableMentions: true,
    enableTaskComments: true,
    enableInbox: true,
    enableAiApps: true,
    emailEnabled: true,
    categorySettings: {},
    mutedChats: [],
    mutedTargets: [],
    snoozeUntil: null,
    snoozeSchedule: null,
};

// What a websocket message becomes after `notificationRouter` decides it is
// notification-worthy. Pure data — the manager makes the
// foreground-vs-hidden / mute / dedupe decision from this.
export interface ActiveSurface {
    chatType?: number;
    chatId?: string;
    // Opaque, like `chatId`: a v3 thread-root id is a UUID string (legacy
    // numeric on old data). Consumers compare it with `===` / `String()`,
    // so both forms work; coercing to a number would drop the UUID.
    threadId?: number | string;
    taskId?: number;
    /** Project the source belongs to. Required to build the
     *  `/workspace/tasks/project/:projectId/task/:taskId` deep URL when the user
     *  clicks a task-comment or PM-chat notification. */
    projectId?: number;
    /** Note id for note-mention intents (surface_type 6/7/8). Populated
     *  explicitly by `buildActivityIntent` so per-object note muting does
     *  NOT have to read the overloaded `chatId` (which holds projectId for
     *  task-body mentions and noteId for note mentions). */
    noteId?: number;
    /** The activity surface namespace for activity-derived intents
     *  (chatType: 1/2/3 channel, 4 task comment, 5 task body, 6/7/8 notes).
     *  Carried for completeness / future per-surface matching. */
    surfaceType?: number;
}

export interface NotificationIntent {
    /** Stable dedupe key, e.g. "chat:1:42:msg-7" or "inbox:99". */
    id: string;
    category: NotificationCategory;
    title: string;
    body: string;
    /** Sender avatar URL when known; used as the native notification icon. */
    icon?: string;
    /** The official AI app ("claude" | "chatgpt") the change was made through (MIP-1608).
     *  The in-app toast draws that app's round mark in place of the avatar. Only ever one
     *  of the two exact family strings (the adapters whitelist it); absent for a person's
     *  own change, any other app and older rows. Never a name. */
    viaApp?: ViaApp;
    /** Where this came from. Used for active-surface comparison and mute. */
    source?: ActiveSurface;
    /** User id of who triggered the event (used to skip self-notifications). */
    senderId?: string;
    /** The id at the end of the tag of the server's push for this event, where the tags differ:
     *  the activity's id, or the chat's for a plain message. See `cardReceipts.ts`. */
    pushKey?: string;
    /** When it happened, where one `pushKey` names several events, such as each ring of a huddle: a
     *  card handed over before that was about an earlier one. */
    since?: number;
    /** The id of an earlier intent whose card this one takes the place of. */
    cardTag?: string;
    /** The chat message the event is about, set where the activity the push is named after
     *  arrives on its own (`linkMessageToActivity`). */
    messageId?: string;
    /** Is this very thing on screen now? For what has no `source` to compare: an AI answer. */
    isOnScreen?: () => boolean;
    /** Optional click handler. Currently fires `onOpenIntent` in the React layer. */
    onOpen?: () => void;
    /** The in-app path a click opens, when the event names one exactly (MIP-1657: a change the
     *  member's AI app made carries its task's or note's own page). Checked before the `source`
     *  rules, which can only rebuild chat, task and note destinations from ids. Only ever an
     *  in-app path ("/workspace/..."); a full or protocol-relative URL is never put here. */
    url?: string;
}

export type NotificationDispatch =
    | "ignored-self"
    | "ignored-blocked"
    | "ignored-disabled"
    | "ignored-muted"
    | "ignored-duplicate"
    | "ignored-active-surface"
    // Notifications are paused (Slack-style DND / snooze) — suppresses
    // everything while a one-shot `snoozeUntil` or a recurring
    // `snoozeSchedule` window is active.
    | "ignored-paused"
    | "ignored-permission"
    // Another Genos window of this browser is in use and shows it.
    | "ignored-other-window"
    // Not in use, and a push is expected to show the card. The page raises its own only if
    // none arrives.
    | "ignored-push-owned"
    // A reply in a thread: a card follows if the person is in the thread.
    | "waiting"
    | "toast"
    | "browser";

/** Something the page did not hear, for `NotificationManager.catchUp`. */
export interface MissedEvent {
    /** The chat or page it is about: one card for each. */
    place: string;
    /** Which of a place's events its card says: the highest, then the latest. */
    rank: number;
    at: number;
    intent: NotificationIntent;
}
