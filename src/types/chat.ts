import { PartialBlock } from "@blocknote/core";

import type { ViaApp } from "../features/tasks/utils/viaSource";
import { UserProps } from "./admin";
import { ReactionProps } from "./common";
import { ProjectProps } from "./tasks";

// Media a message body can carry that produces NO preview text of its
// own, so a list row has to be labelled from the blocks instead. See
// `derivePreviewMediaKind` in `features/chat/utils/common.ts`.
export type PreviewMediaKind = "gif" | "image" | "video" | "audio" | "file" | "table";

// Chat Props
export type MDMMemberProps = {
    userId: string;
    userName: string;
    userEmail?: string;
    avatarImgPath?: string;
    teamId?: string;
    teamName?: string;
};

// `chatId` was `number` in the legacy contract (per-type IntegerField
// PKs). The v3 backend uses UUIDs end-to-end; during the migration
// every chat-list / chat-detail surface adopts the UUID string in
// place. The rest of the legacy fields (e.g. `chatType`, the integer
// kind code) stay numeric for now — kind is genuinely an enum.
// `lastReadMessageId` follows the v3 Message id (UUID string) so the
// cursor model lines up with the message rows it points at.
export type AllChatProps = {
    chatType: number;
    chatId: string;
    chatName: string;
    systemUserId?: string;
    dmPartnerUser: UserProps;
    lastReadMessageId: string;
    latestMessage: MessageProps;
    latestMessageText: string;
    TSLastMessage: string;
    project?: ProjectProps;
    isPrivate?: boolean;
    /** The group chat's one-line topic (MIP-1694). */
    description?: string;
    /** A cross-team chat — drives the sidebar badge. Optional because
     *  every other chat kind and every cached pre-feature row lacks it. */
    isExternal?: boolean;
    /** The team that shared this chat with yours, set only when the chat
     *  is theirs. The host's own external chat leaves it null, so its
     *  presence is exactly "this room belongs to another team". */
    hostTeamName?: string | null;
    profileImagePath?: string;
    isPinned?: boolean;
    tsLastAllReadActivity?: string;
    mdmMembers?: MDMMemberProps[];
};

export type ChatProps = {
    chatType: number;
    chatId: string;
    chatName: string;
    systemUserId?: string;
    dmPartnerUser: UserProps;
    lastReadMessageId: string;
    messages: MessageProps[];
    latestMessage: MessageProps;
    latestMessageText: string;
    TSLastMessage: string;
    project?: ProjectProps;
    taskExist?: boolean;
    moveToSpecificIndex?: string;
    /** Bumped to jump to `moveToSpecificIndex` again (a pinned message clicked twice). */
    jumpNonce?: number;
    notMove?: boolean;
    isPrivate?: boolean;
    /** The group chat's one-line topic (MIP-1694). */
    description?: string;
    profileImagePath?: string;
    isPinned?: boolean;
    tsLastAllReadActivity?: string;
    mdmMembers?: MDMMemberProps[];
};

// Thread Props
export type ThreadProps = {
    chatType: number;
    chatId: number;
    chatName: string;
    systemUserId?: string;
    threadId: number;
    dmPartnerUser: UserProps;
    taskId: number | null;
    // Human-readable task identifier ("GEN-42") when this thread is
    // attached to a task. Falls back via `formatTaskDisplayId`.
    displayId?: string | null;
    messages: ThreadMessageProps[];
    TSLastMessage: string;
    project?: ProjectProps;
    taskExist?: boolean;
    moveToSpecificIndex?: string;
    notMove?: boolean;
    isPrivate?: boolean;
};

export type GMProfileProps = {
    gmId: number;
    gmName: string;
    ownerUserId: string;
    profileImagePath: string;
    gmMembers: UserProps[];
    isPrivate: boolean;
    isHidden?: boolean;
    /** A cross-team chat. Optional so cached pre-feature rows type-check. */
    isExternal?: boolean;
    tsCreatedAt: string;
};

// Activity Message Props
export type ActivityMessageProps = {
    activityId: string;
    activityType: number;
    // Which team's feed this row belongs to. The recipient may be in
    // several teams and the sidebar shows one at a time, so the feed
    // drops rows belonging to another team. Optional for rows that
    // predate the field, which are shown rather than hidden — see
    // `popActivityMessages`.
    teamId?: string;
    chatType: number;
    chatId: number;
    chatName: string;
    dmPartnerUserId: string;
    dmPartnerUserName: string;
    dmPartnerUserEmail: string;
    isThread: boolean;
    threadId: number;
    messageId: number;
    messageUniqueKey: string;
    threadMessageUniqueKey: string;
    taskId: number;
    displayId?: string | null;
    projectId?: number;
    projectName?: string;
    firstLineContent: string;
    /** What a card says instead, for a message that brought a photo or a file (MIP-4204). */
    mediaWords?: string;
    // Set when the activity's message is media-only, so the feed can
    // label a row that has no `firstLineContent` at all (a GIF message
    // stores no preview text — see `derivePreviewMediaKind`). Absent on
    // rows cached before this field existed; they re-populate on the
    // next activity fetch.
    firstLineMediaKind?: PreviewMediaKind;
    latestReaction: {
        emoji: string;
        sender: UserProps;
        tsSent: string;
    };
    senderId: string;
    receiver: UserProps;
    reactions: ReactionProps[];
    tsSent: string;
    mentionedUserIds?: [];
    // Per-user "by group" filter source. Map of `userId → [groupId, ...]`
    // recording which mention-groups led to each user's inclusion.
    // Direct @user mentions don't appear here, so reading
    // `mentionedViaGroups[myUserId]` tells you the groups that put the
    // current user on this activity (empty / undefined = no group origin).
    // Populated by the backend mention handler on send; empty `{}` when
    // the message had no group mentions.
    mentionedViaGroups?: Record<string, number[]>;
    isRead: boolean;
    // Present on PM thread activities so the notification router can
    // recognize bot-narrated lifecycle messages (sender === systemUserId)
    // and suppress the self-attribution toast.
    systemUserId?: string;
    // True when the underlying message is a task comment (the v3 mirror
    // sets `message.metadata.taskCommentId`). Task comments live as PM
    // thread replies (chatType 3 + isThread) but are authored by a real
    // user — the notification router uses this to exempt them from the
    // bot-thread suppression and to route them to the task-comment
    // categories rather than mention_thread.
    isTaskComment?: boolean;
    // The task comment's own id, from the mirror's `metadata.taskCommentId`: what a click on the
    // notification opens (`/task/<id>/comment/<commentId>`, MIP-1659). Absent when not a comment.
    taskCommentId?: number;
    // The task's own path (`meta.taskUrl`), set when the row opens the task and not the project
    // chat it is listed under (MIP-3579). See `activityTaskLink`.
    taskUrl?: string;
    // True when a SURFACE activity (task body / note, chatType 5/6/7/8) was
    // produced by a BlockNote INLINE COMMENT rather than the body itself —
    // set from `meta.isComment` by the surface adapter. Distinct from
    // `isTaskComment` (that flags the legacy task-comment feature on PM
    // thread mirrors). Drives two things: the notification router routes an
    // un-mentioned comment activity to the `comments` category, and the
    // activity feed chip labels the row as a comment.
    isComment?: boolean;
    // True when a task-body SURFACE activity (chatType 5) says the task was CLOSED (the
    // assignee's and the reporter's notice, MIP-3057), set from `meta.taskClosed`. Not a comment
    // and not a mention: the feed chip reads "Closed", and the notification router words it
    // "{who} closed a task", under the same `comments` category as the other task notices.
    isTaskClosed?: boolean;
    // Who did it, as named when the row was made; the live profile wins where there is one.
    senderName?: string;
    // Parent-chat routing for CHAT-NOTE mentions (surface 8). The note's
    // own id rides in `chatId` for surface activities, so the chat the
    // note belongs to is carried separately here so a clicked chat-note
    // notification can build its deep URL. Only populated for surface 8
    // (and only once the backend includes them in the activity meta).
    noteChatType?: number;
    // Opaque: the parent chat id may be a numeric legacy id or a v3 UUID
    // string — carried as-is and stringified at the navigation boundary.
    noteChatId?: string | number;
    // Opaque too: a thread-root id is a v3 UUID string (legacy numeric on
    // old data). Coercing to a number drops the UUID, breaking thread
    // deep-links — carry it as-is, same as `noteChatId`.
    noteThreadId?: number | string;
    // An AI app (a key or connected app over MCP) did something as this
    // member (surface 10, MIP-1432). Facts, not sentences: the row and the
    // toast are worded here, in the member's language.
    aiApp?: AiAppNotice;
    // The official AI app a notification card's change was made through
    // (MIP-1573): "claude" or "chatgpt", read from `meta.via.app` at adapt
    // time and only when it is one of those two exact strings. Absent for a
    // person's own change, any other app, and every row stored before the
    // API sent it; the card then shows nothing extra. Never a name.
    viaApp?: ViaApp;
    // The change was made through an AI app at all (`meta.via`, any app): the card opens what it
    // names in the chat's preview modal (MIP-1755).
    viaAi?: boolean;
    // The server announces this row nowhere, on purpose (`meta.quiet`, MIP-4152).
    isQuiet?: boolean;
};

export type AiAppNoticeItem = {
    kind?: string;
    id?: number | string | null;
    displayId?: string | null;
    title?: string | null;
    url?: string | null;
    projectId?: number | null;
    taskId?: number | null;
    // A task comment's id, so the notice opens its task at that comment (MIP-1755).
    commentId?: number | null;
    // The day a to-do sits under (YYYY-MM-DD): part of its link (MIP-1755).
    localDate?: string | null;
};

export type AiAppNotice = {
    app: string;
    // Which official AI app this notice is about (MIP-1571): "claude" or
    // "chatgpt", from `meta.appFamily`; its mark replaces the robot icon.
    // Absent for any other app, an API key and notices filed before it.
    appFamily?: ViaApp;
    verb: "created" | "status" | "commented" | "deleted" | string;
    kind: string;
    count: number;
    status?: string;
    /** What was done, for a verb that covers several acts (MIP-2063): `share` | `unshare`,
     *  `add` | `set_role` | `remove`, `oauth` | `api_key`. */
    action?: string;
    taskCount?: number;
    /** 10+ items changed at once (MIP-2009): alerted whatever its action switch says. */
    bulk?: boolean;
    url: string;
    items: AiAppNoticeItem[];
};

/**
 * "A rule moved a task out of this project" (MIP-2500). Ids and the rule's name only: the task and
 * the project it went to are resolved for each viewer, who may not be allowed to open either.
 */
export type RuleMoveNotice = {
    ruleName: string;
    taskId: number;
    projectId: number;
    /** The rule moved a milestone; `taskId` is then its backing task (MIP-2540). */
    milestone?: boolean;
};

/** Where a main-chat row that is really a thread reply came from (MIP-2486). */
export type AlsoSentFrom = {
    /** The thread's root message id. */
    threadRootId: string;
    /** The root's per-channel number (the thread URL); null when the root is not loaded. */
    rootSeq: number | null;
    /** The root's first line; null when it has none, was deleted or is not loaded. */
    rootPreview: string | null;
    /** Who wrote the root, when it is loaded. */
    rootSender?: { userId: string; userName: string } | null;
    rootFromBlocked?: true;
};

export type MessageProps = {
    /** See `Message.fromBlocked`. */
    fromBlocked?: true;
    /** Set on a thread reply that was also sent to the chat. */
    alsoSentFrom?: AlsoSentFrom;
    chatType: number;
    messageIdWithChatId?: string;
    chatId: number;
    systemUserId?: string;
    messageId: number;
    content: PartialBlock[];
    contentText: string;
    sender: UserProps;
    tsSent: string;
    tsUpdated: string;
    /** When the text was last changed (the server's `editedAt`): what marks a message edited.
     *  `tsUpdated` is the row's sync stamp and also moves for a reply or a task comment. */
    editedAt?: string | null;
    numReplies: number;
    // Task comment count for the bubble's linked task. Backend
    // populates this for PM (chatType === 3) bubbles only; the under-
    // bar chip uses it instead of `numReplies` because PM bubbles
    // surface task comments rather than auto-generated activity
    // replies. Optional + treated as 0 when absent so optimistic
    // message builders don't have to set it.
    taskCommentCount?: number;
    attachment?: {
        fileName: string;
        type: string;
        size: string;
    };
    taskExist?: boolean;
    taskId: number | null;
    // Human-readable task identifier ("GEN-42") when the message is
    // linked to a task. Falls back via `formatTaskDisplayId` to
    // "#<taskId>" when absent (legacy rows, pre-backfill).
    displayId?: string | null;
    taskStatus: string | null;
    project?: ProjectProps;
    reactions?: ReactionProps[];
    threadId?: number;
    isFlagged?: boolean;
    // Which official AI app wrote this message through a connected app (MIP-1570):
    // "claude" or "chatgpt", read from `metadata.via` by the v3 adapters. Absent for
    // a person's own message, an API key, any other app and any value this build
    // does not know. Never a name: the server sends kind + family only.
    viaApp?: ViaApp;
    // AI wrote it and it is neither of those two (MIP-3517): a plain "AI" mark. Never set
    // next to `viaApp`, unlike the `viaAi` of an activity card: "AI wrote this" is either.
    viaAi?: boolean;
    // Set on the line a project rule leaves in the old project's chat (MIP-2500).
    ruleMove?: RuleMoveNotice;
    // The chat list shows this message's stored preview text, not its body: a task or
    // milestone card (a title over field rows) or a line the app words itself (MIP-3037).
    storedPreviewOnly?: boolean;
};

export type ThreadMessageProps = {
    /** See `Message.fromBlocked`. */
    fromBlocked?: true;
    /** This reply was also sent to the chat (MIP-2486). */
    alsoInChannel?: boolean;
    /** A task's or milestone's card message, drawn from the live task (MIP-2484). */
    isTaskCard?: boolean;
    chatType: number;
    messageIdWithChatIdAndThreadId: string;
    systemUserId?: string;
    chatId: number;
    threadId: number;
    messageId: number;
    content: PartialBlock[];
    contentText: string;
    sender: UserProps;
    taskId: number | null;
    // Human-readable task identifier ("GEN-42") when the thread is
    // linked to a task. Falls back via `formatTaskDisplayId`.
    displayId?: string | null;
    tsSent: string;
    tsUpdated: string;
    /** As `MessageProps.editedAt`. */
    editedAt?: string | null;
    attachment?: {
        fileName: string;
        type: string;
        size: string;
    };
    project?: ProjectProps;
    taskExist?: boolean;
    reactions?: ReactionProps[];
    isFlagged?: boolean;
    // Which official AI app wrote this message through a connected app (MIP-1570):
    // "claude" or "chatgpt", read from `metadata.via` by the v3 adapters. Absent for
    // a person's own message, an API key, any other app and any value this build
    // does not know. Never a name: the server sends kind + family only.
    viaApp?: ViaApp;
    // AI wrote it and it is neither of those two (MIP-3517): a plain "AI" mark. Never set
    // next to `viaApp`, unlike the `viaAi` of an activity card: "AI wrote this" is either.
    viaAi?: boolean;
    /** Set on the authorless "task is now Closed" line (MIP-2553): the task's display id. */
    closedTaskId?: string;
};

export type NewMessageProps = {
    wsType: string;
    isReactionUpdated: boolean;
    chatType: number;
    chatId: number;
    isPrivate?: boolean;
    systemUserId?: string;
    messageId: number;
    chatName: string;
    dmPartnerUser: UserProps;
    isThread: boolean;
    content: PartialBlock[];
    contentText: string;
    sender: UserProps;
    receiver: UserProps;
    // Forwarded from the Flask broadcast so the notification router can
    // collapse the "chats" intent into the parallel "mentions" intent
    // when the same message also pushes an activity to the same user.
    mentionedUserIds?: string[];
    tsSent: string;
    tsUpdated: string;
    numReplies: number;
    // PM-only: post-event task comment count, computed server-side and
    // mirrored on `wsType: "chat"` PM broadcasts so the bubble's chip
    // can update without a refresh. Optional everywhere else.
    taskCommentCount?: number;
    attachment?: {
        fileName: string;
        type: string;
        size: string;
    };
    taskId: number | null;
    taskStatus: string | null;
    // Human-readable task id ("<code>-<n>") on PM bubbles linked to a
    // task. Backend always sets this on the chat broadcast for PM
    // (see message_handlers.py:315); other chat types just pass
    // whatever the client emitted, defaulting to None.
    displayId?: string | null;
    project?: ProjectProps;
    isEdited: boolean;
    reactions?: ReactionProps[];
    lastReadMessageId: number;
    isPinned?: boolean;
    tsLastAllReadActivity?: string;
    isFlagged?: boolean;
    isDeleted?: boolean;
};

export type NewThreadMessageProps = {
    wsType: string;
    isReactionUpdated: boolean;
    chatType: number;
    chatId: number;
    systemUserId?: string;
    threadId: number;
    messageId: number;
    chatName: string;
    dmPartnerUser: UserProps;
    isThread: boolean;
    content: PartialBlock[];
    contentText: string;
    sender: UserProps;
    receiver: UserProps;
    // Same purpose as on NewMessageProps — lets the router drop the
    // `thread_replies` intent when the user is also being notified via
    // the activity mention path for the same broadcast.
    mentionedUserIds?: string[];
    taskId: number | null;
    tsSent: string;
    tsUpdated: string;
    attachment?: {
        fileName: string;
        type: string;
        size: string;
    };
    project?: ProjectProps;
    taskExist?: boolean;
    isEdited: boolean;
    reactions?: ReactionProps[];
    isFlagged?: boolean;
    isDeleted?: boolean;
};

export type FlaggedMessageProps = {
    flaggedMessageId: string;
    chatType: number;
    chatName: string;
    chatId: number;
    threadId: number;
    messageId: number;
    contentText: string;
    sender: UserProps;
    // The reader blocked the sender: the row shows who wrote, not what (MIP-3861).
    fromBlocked?: true;
    dmPartnerUser: UserProps;
    project?: ProjectProps;
    taskId: number;
    // Human-readable task identifier; falls back via
    // `formatTaskDisplayId` to "#<taskId>" when absent.
    displayId?: string | null;
    // Set when the flagged message is a task comment's mirror: the comment's id on its task.
    // The row says "Task comment" and opens the task's thread at that comment (MIP-1434).
    taskCommentId?: number;
    tsSent: string;
};

// Other Props
// Chat-search result row. v3-native shape: People carry `userId`
// (DM-able directly), Groups carry `channelId` (openable directly).
// `legacyChatId` is retained for back-compat fallbacks while some
// surfaces still resolve by legacy id.
export type SearchListProps = {
    type: string; // "People" | "Group"
    name: string;
    // People
    userId?: string;
    email?: string | null;
    // Group
    channelId?: string;
    legacyChatId?: number | null;
    isPrivate?: boolean;
    isJoined?: boolean;
    // both
    profileImageUrl?: string;
};

export type LoadSearchListResponse = {
    searchList: SearchListProps[] | [];
    message: string;
};

export type LoadDMMessageHistoryResponse = {
    messageHistory: ChatProps[] | [];
    message: string;
};

export type LoadGMMessageHistoryResponse = {
    messageHistory: ChatProps[] | [];
    message: string;
};

export type CreateGMResponse = {
    chatId: number;
    chatName: string;
    message: string;
};

// Todo: free-form, per-user category label. Optional on items —
// uncategorized items render in an implicit top section.
export type TodoCategoryProps = {
    categoryId: number;
    name: string;
    // Chip colour (MIP-759): a preset hex and the text colour that reads on it.
    color: string;
    textColor: string;
    sortOrder: number;
    tsCreatedAt: string;
    tsUpdatedAt: string;
};

// One actionable todo item. `notes` is an optional BlockNote document
// for rich-text detail; the `title` is the short label shown in the row.
// `parentItemId` is non-null on child items in a one-level nesting:
// children share the parent's tag and live inside the same group.
export type TodoItemProps = {
    itemId: number;
    groupId: number;
    categoryId: number | null;
    parentItemId: number | null;
    title: string;
    notes: PartialBlock[] | null;
    isCompleted: boolean;
    sortOrder: number;
    tsCreatedAt: string;
    tsUpdatedAt: string;
    tsCompletedAt: string | null;
    /**
     * How the LAST write to this to-do's content arrived, when it was a connected AI
     * app or an API key (MIP-1488): `{ kind: "api_key" | "oauth", app?: "claude" |
     * "chatgpt", key_name?, client_name? }`. `null` or absent (an older API, a to-do
     * the member last touched themselves) means no chip. A to-do is private to its
     * owner, so the name is theirs; read it only through `viaSourceOfTodoItem`.
     */
    via?: Record<string, unknown> | null;
};

// "Remind me about this to-do at 3pm" — the pending nudge on one item.
// At most one per item (the server cancels any prior one), and never sent
// down inside `TodoItemProps`: reminders are loaded by their own endpoint
// (`services/todoReminders`) because they change on their own schedule —
// one fires, or one is set on another device.
export type TodoReminderProps = {
    id: string;
    itemId: number;
    /** ISO instant, absolute — the browser computed it (see
     *  `features/chat/utils/reminderPresets`). */
    remindAt: string;
    tsCreated: string;
};

// A day's worth of todos. Created lazily on first item write — there's
// no longer an "isExistingTodaysTodo" flag; the group is just absent
// until the user adds an item.
export type TodoGroupProps = {
    groupId: number;
    localDate: string;
    isCompleted: boolean;
    items: TodoItemProps[];
    tsCreatedAt: string;
    tsUpdatedAt: string;
    /** Completed to-dos of this day that are not loaded, waiting for "Load more" (MIP-2918).
     *  `byCategory` is keyed by category id, or "none". */
    heldBack?: { items: number; byCategory: Record<string, number> };
};

// A recurring rule that auto-creates a todo item into today's group.
// `rrule` is a calendar-style RRULE string (see features/calendar/utils/
// rrule.ts); the client expands it locally, creates the day's item, then
// advances `lastMaterializedDate`. `lastMaterializedDate` is the last
// local date an item was created for — the idempotency cursor that stops
// a re-open the same day from duplicating.
export type TodoScheduleProps = {
    scheduleId: number;
    categoryId: number | null;
    title: string;
    rrule: string;
    startDate: string;
    isActive: boolean;
    lastMaterializedDate: string | null;
    tsCreatedAt: string;
    tsUpdatedAt: string;
};
