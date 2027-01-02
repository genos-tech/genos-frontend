import genosLogo from "../../assets/genos-logo.png";
import { activityTaskHref } from "../../features/chat/utils/activityTaskLink";
import {
    AI_APP_SURFACE,
    aiAppCategory,
    aiAppHeadline,
    inAppPath,
} from "../../features/chat/utils/aiAppNotice";
import { isActivityItemType } from "../../features/inbox/utils/inboxItemTypes";
import { VIA_APP_NAMES } from "../../features/tasks/utils/viaSource";
import { fmt, getMessages } from "../../i18n";
import { UserProps } from "../../types/admin";
import {
    ActivityMessageProps,
    AllChatProps,
    NewMessageProps,
    NewThreadMessageProps,
} from "../../types/chat";
import { InboxItemProps } from "../../types/common";
import { buildAvatarSrc } from "../../utils/avatarSrc";
import { storedMentionName } from "../../utils/mentionName";
import { CATEGORY_BY_KEY, NotificationCategory } from "./categories";
import { taskPath } from "./intentDestination";
import { NotificationIntent } from "./types";

/** What a message takes from the chat list and from the team's people: no more, because news of
 *  another team has neither (`useOtherTeamActivity`). */
export interface KnownChats {
    allChats: readonly (Pick<AllChatProps, "chatId" | "chatType" | "profileImagePath"> & {
        project?: { projectId: number };
    })[];
}
export interface KnownPeople {
    teamMemberProfiles: Readonly<Record<string, { avatarImgPath?: string } | undefined>>;
}

// What the service worker shows for a push without a picture.
const APP_ICON_URL = "/icons/icon-192.png";

/**
 * A task comment is either a v3 PM-thread mirror (the `isTaskComment` flag,
 * set from `message.metadata.taskCommentId`) OR a legacy chat_type=4 row that
 * carries a `taskId`. A chat_type=4 row WITHOUT a taskId is a multi-user DM
 * (MDM), NOT a task comment — the two share chat_type=4 and must be kept
 * apart, otherwise an MDM message gets mislabeled "commented on a task".
 * This is the single discriminator reused by the chips + avatar code.
 */
export const isTaskCommentActivity = (activity: ActivityMessageProps): boolean =>
    activity.isTaskComment === true || (activity.chatType === 4 && !!activity.taskId);

/**
 * Map a mention activity to its fine sub-category from the surface encoded
 * in `chatType` (the v3→legacy adapter packs surface_type here):
 *   task comment, 5 = task body, 6/7/8 = my/task/chat note,
 *   else a thread reply -> mention_thread, else (1/2/3/MDM) -> mention_chat.
 * Task comment is checked BEFORE `isThread`/chat type because task comments
 * are stored as thread replies and must stay in their own bucket; a plain
 * MDM (chat_type=4, no taskId) correctly falls through to mention_chat/thread.
 */
const classifyMention = (activity: ActivityMessageProps): NotificationCategory => {
    if (isTaskCommentActivity(activity)) return "mention_task_comment";
    switch (activity.chatType) {
        case 5:
            return "mention_task_body";
        case 6:
            return "mention_note_my";
        case 7:
            return "mention_note_task";
        case 8:
            return "mention_note_chat";
    }
    if (activity.isThread === true) return "mention_thread";
    return "mention_chat";
};

// ---------------------------------------------------------------------
// Avatar resolution
//
// Native browser `Notification({ icon })` needs a fully-qualified URL.
// All avatar fields on the wire (`avatarImgPath`, `profileImagePath`,
// `teamImgPath`) are media-server-relative paths — the in-app Avatar
// components compose the URL locally, so the same composition has to
// happen here too.
//
// Icon precedence by category (most-specific context wins, with
// sender's user avatar as the fallback for everything but DM where
// it IS the most specific):
//   * DM (chatType 1)     → sender's user avatar
//   * GM (chatType 2)     → GM's `profileImagePath`,         else sender
//   * PM (chatType 3)     → project's `profileImagePath`,    else sender
//   * MDM (chatType 4)    → sender's user avatar (no MDM-level image exists)
//   * Mention/task_comment activity scoped to a project
//                         → project's `profileImagePath`,    else sender
//   * Inbox (team-scoped) → current team's `teamImgPath`
// ---------------------------------------------------------------------

const lookupChatProfileImage = (
    useCM: KnownChats,
    chatType: number,
    chatId: number | string
): string | undefined => {
    // `AllChatProps.chatId` is `string` post-v3 flip. Notification
    // intents arrive with either shape (legacy events still emit
    // numeric `chatId` for DM/GM/MDM/PM; the v3 socket will emit
    // UUID strings). Normalize both sides to string for the lookup.
    const idStr = String(chatId);
    const chat = useCM.allChats.find((c) => c.chatType === chatType && c.chatId === idStr);
    return chat?.profileImagePath || undefined;
};

const lookupProjectImage = (
    useCM: KnownChats,
    projectId: number | undefined
): string | undefined => {
    if (projectId === undefined || projectId === null) return undefined;
    // Each project has exactly one PM chat; its `profileImagePath` IS the
    // project's avatar (the PM chat record and the project share one image).
    const pm = useCM.allChats.find((c) => c.chatType === 3 && c.project?.projectId === projectId);
    return pm?.profileImagePath || undefined;
};

const resolveChatIcon = (
    chatType: number,
    chatId: number,
    senderId: string,
    projectId: number | undefined,
    useCM: KnownChats,
    useTEM: KnownPeople
): string | undefined => {
    const senderPath = useTEM.teamMemberProfiles[senderId]?.avatarImgPath || undefined;

    let contextPath: string | undefined;
    if (chatType === 2) {
        contextPath = lookupChatProfileImage(useCM, 2, chatId);
    } else if (chatType === 3) {
        // PM chat's own image (which is the project's image) takes priority;
        // falling back to `lookupProjectImage(projectId)` would resolve to
        // the same record anyway, but the chatId path is one fewer lookup.
        contextPath = lookupChatProfileImage(useCM, 3, chatId);
    }
    // chatType 1 (DM) and 4 (MDM) skip context lookup — sender's avatar
    // IS the most-specific source for those.

    return buildAvatarSrc(contextPath || senderPath);
};

const truncate = (s: string, max = 140): string => {
    const flat = (s || "").replace(/\s+/g, " ").trim();
    return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`;
};

// Best-effort plain-text from BlockNote PartialBlock[] content used in
// inbox items. Walks one level of inline content. `unknown` is the
// honest type — the WS payload's `body` can be a BlockNote document or
// some legacy shape; the type guards below narrow safely.
//
// Request item bodies (join team/project/gm, note access) LEAD with a
// `mention` inline node carrying the actor's name in `props.userName` —
// that node has no `.text`, so a text-only walk silently dropped the
// "who" and the notification body read "…is requesting access to…" with
// no name. Emit `@<userName>` for mention nodes so the actor survives.
const extractInboxText = (body: unknown): string => {
    if (!Array.isArray(body)) return "";
    const lines: string[] = [];
    for (const block of body) {
        if (!block || typeof block !== "object") continue;
        const content = (block as { content?: unknown }).content;
        if (typeof content === "string") {
            lines.push(content);
        } else if (Array.isArray(content)) {
            for (const span of content) {
                if (!span || typeof span !== "object") continue;
                if (span.type === "mention" && typeof span.props?.userName === "string") {
                    lines.push(`@${storedMentionName(span.props.userId, span.props.userName)}`);
                } else if (typeof span.text === "string") {
                    lines.push(span.text);
                }
            }
        }
    }
    return lines.join(" ").trim();
};

const labelForChatType = (chatType: number, chatName?: string): string => {
    const labels = getMessages().services.notifications.routerChatType;
    switch (chatType) {
        // Note surfaces (personal, task, chat note): a mention there read "mentioned you in Chat"
        // (MIP-1659), from the default below.
        case 6:
        case 7:
        case 8:
            return labels.note;
        case 1:
            return labels.direct;
        case 2:
            return chatName ? fmt(labels.groupNamed, { name: chatName }) : labels.group;
        case 3:
            return chatName ? fmt(labels.projectNamed, { name: chatName }) : labels.project;
        case 4:
            return chatName ? `${chatName}` : labels.groupDm;
        default:
            return labels.unknown;
    }
};

export const buildChatIntent = (
    msg: NewMessageProps,
    myself: UserProps,
    useTEM: KnownPeople,
    useCM: KnownChats
): NotificationIntent | null => {
    if (msg.isEdited || msg.isDeleted || msg.isReactionUpdated) return null;
    if (!msg.sender || msg.sender.userId === myself.userId) return null;

    // System-user (project bot) speaks for automated PM messages:
    // task-created cards, status-change cards, and similar. The matching
    // activity push still fires the `mentions` intent for anyone tagged
    // in the bubble's mention nodes, so skipping the bot's chat intent
    // removes a near-duplicate notification without losing the personal
    // signal. Catches the "I just created a task — why am I getting
    // pinged about my own action?" case for the creator.
    if (msg.systemUserId && msg.sender.userId === msg.systemUserId) return null;

    // When the same broadcast also carries the user as a mentioned
    // recipient, the parallel `wsType:"activity"` push will deliver the
    // more-specific `mentions` intent — keep that one and suppress this
    // generic `chats` intent. Empty/missing list is the no-mentions
    // case and falls through normally.
    if (Array.isArray(msg.mentionedUserIds) && msg.mentionedUserIds.includes(myself.userId)) {
        return null;
    }

    // Replicates the "incoming for me" logic from message-handlers:
    //   - DM: receiver is me and sender is not me
    //   - GM/PM/MDM: any non-self message in a room I'm in
    const isIncomingDm =
        msg.chatType === 1 &&
        msg.receiver?.userId === myself.userId &&
        msg.sender.userId !== myself.userId;
    const isRoomMessage = msg.chatType === 2 || msg.chatType === 3 || msg.chatType === 4;
    if (!isIncomingDm && !isRoomMessage) return null;

    const routerMessages = getMessages().services.notifications.router;
    const senderName = msg.sender.userName || routerMessages.someone;
    const chatLabel = labelForChatType(msg.chatType, msg.chatName);
    const title =
        msg.chatType === 1
            ? senderName
            : msg.chatType === 3
              ? chatLabel
              : fmt(routerMessages.chatTitleWithLabel, { senderName, chatLabel });

    // Keys sorted alphabetically per `sort-keys`.
    return {
        body: truncate(msg.contentText || ""),
        category: "chats",
        icon: resolveChatIcon(
            msg.chatType,
            msg.chatId,
            msg.sender.userId,
            msg.project?.projectId,
            useCM,
            useTEM
        ),
        id: `chat:${msg.chatType}:${msg.chatId}:${msg.messageId}`,
        // `chats:<chat id>` on the server: one card per chat, showing its latest message.
        pushKey: String(msg.chatId),
        senderId: msg.sender.userId,
        source: {
            chatId: String(msg.chatId),
            chatType: msg.chatType,
            // PM (chatType 3) messages carry the project so click-to-open
            // can route via the project chat URL.
            projectId: msg.project?.projectId,
            taskId: msg.taskId ?? undefined,
        },
        title,
    };
};

export const buildThreadIntent = (
    msg: NewThreadMessageProps,
    myself: UserProps,
    useTEM: KnownPeople,
    useCM: KnownChats
): NotificationIntent | null => {
    if (msg.isEdited || msg.isDeleted || msg.isReactionUpdated) return null;
    if (!msg.sender || msg.sender.userId === myself.userId) return null;

    // Same bot-suppression as buildChatIntent: PM thread bubbles for
    // task lifecycle events (created / moved to <status>) are posted by
    // the project's system user. Skip them here — the activity push for
    // anyone actually mentioned still fires.
    if (msg.systemUserId && msg.sender.userId === msg.systemUserId) return null;

    // Defer to the parallel mentions activity intent for users who are
    // tagged in this thread reply (see buildChatIntent for the same
    // pattern and rationale).
    if (Array.isArray(msg.mentionedUserIds) && msg.mentionedUserIds.includes(myself.userId)) {
        return null;
    }

    // Mirrors handleThreadMessage's `isIncomingForMe`.
    const fromMe = msg.sender.userId === myself.userId;
    const toMe = msg.chatType === 1 && msg.receiver?.userId === myself.userId;
    const isRoomChat = msg.chatType === 2 || msg.chatType === 3 || msg.chatType === 4;
    const isIncomingForMe = (!fromMe && toMe) || (!fromMe && isRoomChat);
    if (!isIncomingForMe) return null;

    const routerMessages = getMessages().services.notifications.router;
    const senderName = msg.sender.userName || routerMessages.someone;
    const parentLabel = labelForChatType(msg.chatType, msg.chatName);
    const title = fmt(routerMessages.threadReplyTitle, { senderName, parentLabel });

    // Keys sorted per `sort-keys`.
    return {
        body: truncate(msg.contentText || ""),
        category: "thread_replies",
        icon: resolveChatIcon(
            msg.chatType,
            msg.chatId,
            msg.sender.userId,
            msg.project?.projectId,
            useCM,
            useTEM
        ),
        id: `thread:${msg.chatType}:${msg.chatId}:${msg.threadId}:${msg.messageId}`,
        senderId: msg.sender.userId,
        source: {
            chatId: String(msg.chatId),
            chatType: msg.chatType,
            projectId: msg.project?.projectId,
            taskId: msg.taskId ?? undefined,
            threadId: msg.threadId,
        },
        title,
    };
};

// A task comment (or a mention in one, or a reaction to one) is a PM thread reply under the hood, so
// the source names the project chat and its thread, and a click opened the CHAT (MIP-1659). Open the
// task at the comment instead. The activity has the task but not its project; the project chat it
// lives in does, and a member of the project has that chat loaded. Without it the chat stays the
// target. A row the API sends with a task link goes there (`activityTaskHref`).
const taskLinkOf = (activity: ActivityMessageProps, useCM: KnownChats): string | undefined => {
    const linked = activityTaskHref(activity);
    if (linked) return linked;
    if (!isTaskCommentActivity(activity) || !activity.taskId) return undefined;
    const projectId =
        activity.projectId ||
        useCM.allChats.find((c) => c.chatType === 3 && c.chatId === String(activity.chatId))
            ?.project?.projectId;
    return projectId ? taskPath(projectId, activity.taskId, activity.taskCommentId) : undefined;
};

/** Someone reacted to this person's message (MIP-4120). The activity's `senderId` is the message's,
 *  so the reader's own: who reacted is in `latestReaction`. */
const buildReactionIntent = (
    activity: ActivityMessageProps,
    myself: UserProps,
    useTEM: KnownPeople,
    useCM: KnownChats
): NotificationIntent | null => {
    const { emoji, sender } = activity.latestReaction;
    if (!sender?.userId || sender.userId === myself.userId) return null;

    const routerMessages = getMessages().services.notifications.router;
    const taskLink = taskLinkOf(activity, useCM);
    return {
        body: truncate(activity.mediaWords ?? activity.firstLineContent ?? ""),
        category: "reactions",
        icon: buildAvatarSrc(
            useTEM.teamMemberProfiles[sender.userId]?.avatarImgPath || sender.avatarImgPath
        ),
        id: `activity:reactions:${activity.activityId}`,
        pushKey: String(activity.activityId),
        senderId: sender.userId,
        source: {
            chatId: String(activity.chatId),
            chatType: activity.chatType,
            taskId: activity.taskId || undefined,
            threadId: activity.threadId || undefined,
        },
        title: fmt(routerMessages.reactionTitle, {
            // A team's own emoji is stored as ":name:": its name, as the push says it.
            emoji: emoji.replace(/^:([^:\s]+):$/, "$1"),
            senderName: sender.userName || routerMessages.someone,
        }),
        ...(taskLink ? { url: taskLink } : {}),
    };
};

export const buildActivityIntent = (
    activity: ActivityMessageProps,
    myself: UserProps,
    useTEM: KnownPeople,
    useCM: KnownChats
): NotificationIntent | null => {
    // The server announces it nowhere, on purpose: a repeating task made its next one (MIP-4152).
    if (activity.isQuiet) return null;
    if (activity.activityType === 2) return buildReactionIntent(activity, myself, useTEM, useCM);

    // "Your AI app did X" (MIP-1432). The actor IS the recipient (an MCP write
    // runs as its owner), so the self-sender rule below would drop it — this
    // is the one activity that is meant to reach its own author. No `senderId`
    // on the intent for the same reason (the manager has its own self check),
    // and the id is the server push's tag (`ai_app_<kind>:<activity id>`), so the page
    // knows the push's card when it sees it (`cardReceipts.ts`).
    if (activity.aiApp) {
        const strings = getMessages().chat.activity.aiApp;
        const first = activity.aiApp.items[0];
        const category = aiAppCategory(
            activity.aiApp.verb,
            activity.aiApp.kind,
            activity.aiApp.bulk
        ) as NotificationCategory;
        return {
            body: truncate(first?.title || first?.displayId || ""),
            category,
            // What answers to the group's own switch (a bulk change, a leaked key) is `ai_app` on
            // the server, so its card is known by that name.
            id: `${category === "ai_apps" ? "ai_app" : category}:${activity.activityId}`,
            // The task it is about, so that a muted task stays silent. The server's push goes by the
            // same one (`_activity_targets`).
            source: {
                surfaceType: AI_APP_SURFACE,
                // A notice about several things is no one task's to silence (MIP-4170). A new
                // milestone with many tasks counts 1 and is `bulk`.
                taskId:
                    activity.aiApp.count > 1 || activity.aiApp.bulk
                        ? undefined
                        : (first?.taskId ?? undefined),
            },
            // Where the change is (the created task, the edited note), as the Activity row opens
            // it. Without it a click had nothing to go on and fell through to the chat page.
            ...(inAppPath(activity.aiApp.url) ? { url: inAppPath(activity.aiApp.url)! } : {}),
            // An official app by its short name, as in the push: the Activity row has the
            // connection's own.
            title: aiAppHeadline(
                {
                    ...activity.aiApp,
                    app: activity.aiApp.appFamily
                        ? VIA_APP_NAMES[activity.aiApp.appFamily]
                        : activity.aiApp.app,
                },
                strings
            ),
            // The official app's mark on the toast (MIP-1608); `appFamily` was already
            // reduced to the two exact strings when the notice was parsed.
            ...(activity.aiApp.appFamily ? { viaApp: activity.aiApp.appFamily } : {}),
        };
    }

    // A task closed by a merged pull request has no actor (MIP-3057): it still tells the person.
    if (!activity.senderId && !activity.isTaskClosed) return null;
    // An AI app writes under its owner's account: what it writes to them is news, what they typed
    // themselves is not (MIP-4120). As for the push, it is an @mention that tells them.
    const byOwnApp = activity.senderId === myself.userId && activity.viaAi === true;
    if (activity.senderId === myself.userId && !byOwnApp) return null;

    // Task comments are mirrored as PM thread replies (chatType 3 +
    // isThread) but are authored by a REAL user, not the project bot —
    // the v3 mirror tags them with `message.metadata.taskCommentId`,
    // surfaced here as `isTaskComment`. They must NOT be treated as bot
    // lifecycle bubbles (or they'd be suppressed below and never notify).
    // Use the shared discriminator so a legacy chat_type=4+taskId comment is
    // covered too, while a plain MDM (chat_type=4, no taskId) is NOT.
    const isTaskComment = isTaskCommentActivity(activity);

    // The project's own account wrote it: bookkeeping ("New task created by @you", "@you moved this
    // task"). In a thread it stays silent, also for the person who caused it. A person's @mention
    // there is news like any other (MIP-4120).
    const senderIsBot = !!activity.systemUserId && activity.senderId === activity.systemUserId;
    if (senderIsBot && activity.isThread === true) return null;

    // In the project chat itself the title names the project, whoever made the card.
    const speaksForProject =
        senderIsBot || (activity.chatType === 3 && !isTaskComment && !activity.isThread);

    const mentionsMe = Array.isArray(activity.mentionedUserIds)
        ? (activity.mentionedUserIds as string[]).includes(myself.userId)
        : false;

    let category: NotificationCategory | null = null;
    if (mentionsMe) {
        // classifyMention already routes a task comment (v3 flag OR legacy
        // chat_type=4+taskId) to mention_task_comment, and a plain MDM to
        // mention_chat / mention_thread.
        category = classifyMention(activity);
    } else if (isTaskComment) {
        // A plain (non-mention) task comment — v3 mirror or legacy
        // chat_type=4+taskId. A plain MDM message (chat_type=4, no taskId)
        // is intentionally NOT routed here (it produces no activity-feed
        // notification; its in-app toast comes from the chat-message path).
        category = "task_comments";
    } else if (activity.isComment) {
        // A plain (non-mention) BlockNote INLINE comment left on a task body
        // or note (surface 5/6/7/8), fanned out to that surface's owner +
        // stakeholders by the participant producer. `mentionsMe` is checked
        // first so an @-mention in the same comment keeps its more-specific
        // mention category — this branch only catches recipients who got the
        // comment purely as a stakeholder.
        category = "comments";
    } else if (activity.isTaskClosed) {
        // The task's assignee or reporter, told it was closed (MIP-3057): its own switch
        // (MIP-3072) under Task comments.
        category = "task_closed";
    }
    if (!category || (byOwnApp && !mentionsMe)) return null;

    const routerMessages = getMessages().services.notifications.router;
    const senderName = byOwnApp
        ? activity.viaApp
            ? VIA_APP_NAMES[activity.viaApp]
            : routerMessages.ownAiApp
        : activity.senderName || routerMessages.someone;
    // A row with a task link is about the task for someone who has no project chat to name
    // (MIP-3596): the toast names the task by its display id.
    const subjectLabel = activity.taskUrl
        ? activity.displayId || labelForChatType(activity.chatType)
        : activity.projectName
          ? fmt(routerMessages.activityProjectLabel, { projectName: activity.projectName })
          : labelForChatType(activity.chatType, activity.chatName);
    // All `mention_*` keys live in the "mentions" group and share the
    // mention/bot title; plain `task_comments` uses the task-comment title;
    // the BlockNote inline-comment fan-out (`comments`) uses its own
    // "commented" wording (it names no task/thread, just "who commented").
    const isMention = CATEGORY_BY_KEY[category]?.group === "mentions";
    const title = isMention
        ? speaksForProject
            ? fmt(routerMessages.mentionTitleByBot, { subjectLabel })
            : fmt(routerMessages.mentionTitle, { senderName, subjectLabel })
        : activity.isTaskClosed
          ? activity.senderId
              ? fmt(routerMessages.taskClosedTitle, { senderName })
              : routerMessages.taskClosedTitleNoActor
          : category === "comments"
            ? fmt(routerMessages.commentTitle, { senderName })
            : fmt(routerMessages.taskCommentTitle, { senderName });

    // Project-scoped activity (mentions in a PM bubble, task comments) gets
    // the project avatar so the user can see at a glance which project the
    // notification is for. Mentions in a DM still fall back to the sender.
    //
    // PM activities (chatType=3) are special: `message_handlers.py`'s
    // live activity payload doesn't carry `projectId`, so
    // `lookupProjectImage` returns undefined and the icon would fall
    // through to the system user's avatar (unset for the bot — toast
    // ends up showing a letter-fallback). The PM chat row stores the
    // project image as its `profileImagePath`, and the activity's
    // `chatId` IS that PM chat's id, so an `allChats` lookup keyed by
    // chatId recovers the project avatar without depending on the
    // missing field.
    const projectImage =
        activity.chatType === 3
            ? lookupChatProfileImage(useCM, 3, activity.chatId)
            : lookupProjectImage(useCM, activity.projectId);
    const senderImage = useTEM.teamMemberProfiles[activity.senderId]?.avatarImgPath;
    // No person closed it: the Genos mark, not the project's picture (MIP-3901).
    const icon =
        activity.isTaskClosed && !activity.senderId
            ? genosLogo
            : buildAvatarSrc(projectImage || senderImage);

    const isNoteSurface =
        activity.chatType === 6 || activity.chatType === 7 || activity.chatType === 8;
    const taskLink = taskLinkOf(activity, useCM);
    // Chat-note (surface 8) mentions carry their PARENT chat's routing
    // (chatType/chatId/threadId) so the click handler can deep-link to the
    // note. Use it for chatType/chatId/threadId (keeping noteId + surfaceType
    // for note identity). Other surfaces keep the surface code in chatType.
    const hasParentChat =
        activity.chatType === 8 &&
        activity.noteChatType !== undefined &&
        activity.noteChatId !== undefined;

    // Keys sorted per `sort-keys`.
    return {
        body: truncate(activity.mediaWords ?? activity.firstLineContent ?? ""),
        category,
        icon,
        id: `activity:${category}:${activity.activityId}`,
        pushKey: String(activity.activityId),
        // The manager leaves out what the person did themselves; this was their app.
        ...(byOwnApp ? {} : { senderId: activity.senderId }),
        source: {
            chatId: hasParentChat
                ? String(activity.noteChatId)
                : activity.chatId !== undefined
                  ? String(activity.chatId)
                  : undefined,
            chatType: hasParentChat ? activity.noteChatType : activity.chatType,
            // For note mentions (surface 6/7/8) the adapter packs the note
            // id into `chatId`; surface it explicitly so per-object note
            // muting never has to read the overloaded `chatId`.
            noteId: isNoteSurface ? activity.chatId || undefined : undefined,
            projectId: activity.projectId || undefined,
            surfaceType: activity.chatType,
            taskId: activity.taskId || undefined,
            threadId: hasParentChat
                ? (activity.noteThreadId ?? undefined)
                : activity.threadId || undefined,
        },
        title,
        ...(taskLink ? { url: taskLink } : {}),
        // A change made through the official Claude / ChatGPT app (MIP-1608): the toast
        // shows that app's mark instead of the project / sender avatar. The adapter kept
        // only the two exact family strings.
        ...(activity.viaApp ? { viaApp: activity.viaApp } : {}),
    };
};

/** A reply in a thread, as the Activity feed has it for a person who is in the thread. Live it is
 *  raised from the message (`buildThreadIntent`); this is for one the page did not hear. */
export const buildMissedReplyIntent = (
    activity: ActivityMessageProps,
    myself: UserProps,
    useTEM: KnownPeople,
    useCM: KnownChats
): NotificationIntent | null => {
    if (activity.activityType !== 1 || !activity.isThread) return null;
    if (!activity.senderId || activity.senderId === myself.userId) return null;
    if (activity.senderId === activity.systemUserId) return null;

    const routerMessages = getMessages().services.notifications.router;
    const senderName = activity.senderName || routerMessages.someone;
    return {
        body: truncate(activity.mediaWords ?? activity.firstLineContent ?? ""),
        category: "thread_replies",
        icon: resolveChatIcon(
            activity.chatType,
            activity.chatId,
            activity.senderId,
            activity.projectId,
            useCM,
            useTEM
        ),
        id: `activity:thread_replies:${activity.activityId}`,
        messageId: activity.messageUniqueKey,
        pushKey: String(activity.activityId),
        senderId: activity.senderId,
        source: {
            chatId: String(activity.chatId),
            chatType: activity.chatType,
            threadId: activity.threadId,
        },
        title: fmt(routerMessages.threadReplyTitle, {
            senderName,
            parentLabel: labelForChatType(activity.chatType, activity.chatName),
        }),
    };
};

/** The heading and text of something Genos wrote itself: `{title, text}`, or blocks of which the
 *  first is the heading. */
const wordsOfGenos = (itemBody: unknown): { title: string; body: string } => {
    if (Array.isArray(itemBody)) {
        const [first, ...rest] = itemBody;
        return { title: truncate(extractInboxText([first])), body: extractInboxText(rest) };
    }
    const { title, text } = (itemBody ?? {}) as { title?: unknown; text?: unknown };
    return {
        title: typeof title === "string" ? truncate(title) : "",
        body: typeof text === "string" ? text : "",
    };
};

/** An activity or a report that no person sent. Genos names the kind of each one it files; the "your
 *  request was sent" line, which has no sender either, has none. */
export const isGenosNotice = (
    item: Pick<InboxItemProps, "itemType" | "itemOptionals" | "senderId">
): boolean =>
    isActivityItemType(item.itemType) &&
    !item.senderId &&
    typeof item.itemOptionals?.kind === "string";

/** `teamImgPath`: the picture of the team on screen. */
export const buildInboxIntent = (
    item: InboxItemProps,
    teamImgPath: string | undefined
): NotificationIntent => {
    const routerMessages = getMessages().services.notifications.router;
    const own = isGenosNotice(item) ? wordsOfGenos(item.itemBody) : null;
    const body = truncate(
        own?.title ? own.body : extractInboxText(item.itemBody) || routerMessages.inboxFallback
    );
    const titleByType: Record<number, string> = {
        0: routerMessages.inboxTitleNewActivity,
        1: routerMessages.inboxTitleJoinTeam,
        2: routerMessages.inboxTitleJoinProject,
        3: routerMessages.inboxTitleJoinGroup,
        4: routerMessages.inboxTitleNoteAccess,
        5: routerMessages.inboxTitleOwnershipClaim,
        // No entry for 9 (a fired reminder): `reminderNotice.ts` announces those, under their own
        // switches (`message_reminder`, `todo_reminder`, `task_reminder`).
    };
    const title = own?.title || titleByType[item.itemType] || routerMessages.inboxFallback;
    const tab = `/workspace/inbox/${isActivityItemType(item.itemType) ? "activities" : "requests"}`;

    // Keys sorted per `sort-keys`. Inline note on `icon`: inbox items
    // are team-scoped (join-team / join-project / join-gm requests
    // routed through the team). The most representative image available
    // without joining extra tables is the team's avatar; we surface
    // that so the user can see which workspace pinged them when
    // multiple teams are configured.
    return {
        body,
        category: "inbox",
        icon: own ? APP_ICON_URL : buildAvatarSrc(teamImgPath),
        // The tag of the server's push (`webpush_dispatch`), so a card that was shown is known.
        id: `inbox:${item.itemId}`,
        // The list it lands in is on screen: it appears there.
        isOnScreen: () => window.location.pathname.startsWith(tab),
        title,
        // The item itself, on the tab it lives on: a request opened on Activities, where it is not
        // listed (MIP-1659).
        url: `${tab}/${item.itemId}`,
        // `source` is left undefined — inbox items don't have a per-chat
        // mute target and bypass per-chat mute on purpose.
    };
};

/**
 * Translate a raw websocket payload into a `NotificationIntent`, or `null`
 * for everything we do not surface (presence, edits, deletes, self-originated
 * traffic, refresh pings, ...).
 *
 * The filtering deliberately mirrors what the existing handlers in
 * `message-handlers.ts` and `activity-handlers.ts` already consider
 * "actionable for me" so the notification stream tracks the in-app
 * activity stream.
 */
// Loose envelope shape for the WS-tagged payload that dispatches into
// the typed builders below. The `wsType` discriminant decides which
// inner cast (NewMessageProps / NewThreadMessageProps / ActivityMessageProps
// / { data: InboxItemProps }) is valid for the actual contents.
type WSNotificationMessage = {
    wsType?: string;
    isThread?: boolean;
    data?: unknown;
    alreadyExist?: boolean;
};

export const buildIntentFromMessage = (
    message: WSNotificationMessage | null | undefined,
    myself: UserProps,
    useTEM: KnownPeople & { currentTeam?: { teamImgPath?: string } | null },
    useCM: KnownChats
): NotificationIntent | null => {
    if (!message || !message.wsType) return null;
    if (!myself || !myself.userId) return null;

    if (message.wsType === "chat") {
        if (message.isThread === true) {
            return buildThreadIntent(message as NewThreadMessageProps, myself, useTEM, useCM);
        }
        return buildChatIntent(message as NewMessageProps, myself, useTEM, useCM);
    }

    if (message.wsType === "activity") {
        return buildActivityIntent(message as ActivityMessageProps, myself, useTEM, useCM);
    }

    if (message.wsType === "inbox") {
        if (message.alreadyExist === true) return null;
        return buildInboxIntent(message.data as InboxItemProps, useTEM.currentTeam?.teamImgPath);
    }

    return null;
};
