export const services = {
    agent: {
        notSignedIn: "Not signed in.",
        aiNotAllowed: "Nothing was sent to an AI. Allow AI to get an answer.",
        streamNoBody: "Streaming response has no body.",
        streamEndedUnexpectedly: "The answer stream ended unexpectedly. Please try again.",
        unknownError: "Unknown error",
        networkError: "Network error: {message}",
        serverReturned: "Server returned {status}",
        skillInstallFromHub:
            "/{name} is not installed. Install it from the Genos Hub first, then ask again.",
        skillInstallFromTeam:
            "/{name} is not installed. Install it from Team skills first, then ask again.",
        streamInterrupted: "Stream interrupted: {message}",
        malformedNdjsonLine: "Malformed NDJSON line: {line}",
        taskNotFound:
            "This task or milestone can't be opened any more, so Genos couldn't answer about it.",
        outOfCredits: "You've used all your AI credits, so Genos can't answer right now.",
        outOfCreditsBuy: "Buy credits",
        outOfCreditsUpgrade: "Upgrade plan",
        costPaused:
            "AI assistance is temporarily paused for your account this month. Please contact support if you need more.",
        temporarilyUnavailable:
            "AI assistance is temporarily unavailable. Please try again shortly.",
        monthlyLimit:
            "Genos AI has reached its monthly limit, so it can't do this right now. It comes back at the start of next month. Search and everything else still work.",
        dailyAskLimit:
            "You've used all {limit} AI asks for today. Upgrade your plan to keep going.",
        dailyModelLimit:
            "You've used all {limit} {model} asks for today. Switch to another model or upgrade your plan to keep going.",
        dailyEffortLimit:
            "You've used all {limit} {effort}-effort asks for today. Switch to a lower effort or upgrade your plan to keep going.",
        effortLow: "Low",
        effortMedium: "Medium",
        effortHigh: "High",
        demoDailyLimit:
            "The demo's AI is at its limit for today. Create a free account to keep using Genos AI.",
        unusualDailyUse:
            "You've made an unusual number of AI requests today. Please try again tomorrow, or contact support if you need a higher limit.",
        taskSessionLoadFailed: "Couldn't load your earlier conversation about this task.",
    },
    // Install-to-home-screen banner (InstallBanner.tsx). `iosBody` is the
    // no-prompt path: iOS has no install API, so the affordance is
    // instructions — and installing is also what enables push there.
    pwaInstall: {
        title: "Install Genos",
        body: "Add Genos to your home screen for quick access and reliable notifications.",
        install: "Install",
        iosBody:
            "Tap the Share button and choose “Add to Home Screen”. On iOS, notifications only work in the installed app.",
        // iOS-only: no install API exists there, so the banner's action
        // opens a step-by-step dialog instead of prompting.
        how: "How?",
        howTitle: "Install Genos on your iPhone",
        howStep1: "Tap the Share button in Safari's toolbar.",
        howStep2: "Scroll down and choose “Add to Home Screen”.",
        howNote:
            "Then open Genos from your home screen, sign in, and allow notifications there — iOS only delivers them to the installed app.",
    },
    notifications: {
        permissionTitle: "Notifications are off",
        permissionBody: "Enable browser notifications to get pinged when something needs you.",
        permissionEnable: "Enable notifications",
        muteToggleTooltip: "Mute/Unmute notifications",
        // Slack-style "pause notifications" (Do Not Disturb / snooze). Full
        // controls live in the settings panel; quick presets in the profile
        // status dropdown. The avatar badge tooltip is shown to OTHER users
        // (their view of a paused teammate) as well as to the owner.
        pause: {
            // Avatar moon badge. `{name}` filled for other users; the owner's
            // own badge uses `selfTooltip`.
            avatarTooltip: "{name}'s notifications are paused",
            selfTooltip: "Your notifications are paused",
            heading: "Pause notifications",
            description:
                "Silence all notifications — in-app, push, and email — for a while, or on a daily schedule. Others see a moon on your avatar.",
            // Current-status line.
            statusNotPaused: "Not paused",
            statusPausedUntil: "Paused until {time}",
            statusPausedSchedule: "Paused ({start}–{end})",
            statusScheduledOnly: "Scheduled {start}–{end}",
            // Duration menu.
            pauseButton: "Pause notifications",
            resume: "Resume notifications",
            resumeShort: "Resume",
            durationMenuLabel: "Pause for…",
            for30m: "For 30 minutes",
            for1h: "For 1 hour",
            for2h: "For 2 hours",
            untilTomorrow: "Until tomorrow",
            untilNextWeek: "Until next week",
            custom: "Pick a date & time…",
            customTitle: "Pause until",
            customSet: "Set",
            customCancel: "Cancel",
            // Recurring daily schedule editor.
            scheduleHeading: "On a schedule",
            scheduleDescription:
                "Automatically pause every day during these hours (in your local time). Spanning midnight is fine — e.g. 17:00 to 09:00.",
            scheduleEnable: "Enable daily schedule",
            scheduleStart: "From",
            scheduleEnd: "To",
        },
        // Slack-style "clear status after" for the user's CUSTOM STATUS (the
        // emoji + message like "🌴 On Holiday"), NOT the notification pause
        // above. The expiry is visible to everyone so teammates read "back Tue
        // 9 AM"; the status auto-clears for everyone once it passes.
        statusExpiry: {
            // Label on the "Clear after…" dropdown in the status editor.
            clearAfterLabel: "Clear after…",
            clearNever: "Don't clear",
            for30m: "30 minutes",
            for1h: "1 hour",
            for4h: "4 hours",
            today: "Today",
            thisWeek: "This week",
            custom: "Pick a date & time…",
            // Title of the custom date/time modal.
            customTitle: "Clear status after",
            customSet: "Set",
            customCancel: "Cancel",
            // The subtle note shown next to a status with a future expiry, to
            // everyone. `{time}` is the local moment, e.g. "Tue 9:00 AM".
            until: "until {time}",
        },
        categories: {
            huddleRing: "Huddle calls",
            huddleStart: "Group and channel huddles",
            chats: "Chats",
            threadReplies: "Thread replies",
            mentions: "Mentions",
            reactions: "Reactions",
            taskComments: "Task comments",
            // BlockNote inline-comment participant fan-out. Not shown as its
            // own toggle (it rides the Task comments master), but the manager
            // still resolves a label for it, so keep the key.
            comments: "Comments",
            inbox: "Inbox",
            // Fine-grained mention sub-categories (registry-driven).
            mentionChat: "In a chat message",
            mentionThread: "In a thread reply",
            mentionTaskBody: "In a task description",
            mentionTaskComment: "In a task comment",
            mentionNoteMy: "In My Notes",
            mentionNoteTask: "In a task note",
            mentionNoteChat: "In a chat note",
            agentRunDone: "AI answer ready",
            messageReminder: "Message reminders",
            todoReminder: "To-do reminders",
            taskReminder: "Task reminders",
            taskClosed: "Task closed",
            aiApps: "What my AI apps do",
            aiAppTaskCreated: "Task created",
            aiAppTaskStatus: "Task status changed",
            aiAppTaskCommented: "Task commented",
            aiAppCommentDeleted: "Task comment deleted",
            aiAppTaskDeleted: "Task deleted",
            aiAppMilestoneCreated: "Milestone created",
            aiAppMilestoneStatus: "Milestone status changed",
            aiAppMilestoneDeleted: "Milestone deleted",
            aiAppNoteCreated: "Note created",
            aiAppNoteEdited: "Note edited",
            aiAppNoteCommented: "Note commented",
            aiAppNoteDeleted: "Note deleted",
            aiAppTodoCreated: "To-do added",
            aiAppTodoDeleted: "To-do deleted",
            aiAppNoteSharing: "Note sharing changed",
            aiAppProjectMembers: "Project members changed",
            aiAppRefusalBurst: "Burst of refused requests",
            aiAppAppConnected: "New app or API key connected",
        },
        // Email-channel category labels (emailCategories.ts). These use
        // the SERVER's coarser vocabulary — one "mention_task" where the
        // in-app registry splits body/comment — so they get their own
        // label set rather than reusing `categories` above.
        emailCategories: {
            mentionChat: "Mentions in chat",
            mentionThread: "Mentions in threads",
            mentionTask: "Mentions in tasks",
            mentionNote: "Mentions in notes",
            threadReplies: "Thread replies",
            taskComments: "Task comments",
            inbox: "Requests & notices",
            chats: "Every chat message",
            reactions: "Reactions",
        },
        // Top banner (PermissionBanner.tsx) prompting the user to grant
        // browser-notification permission.
        banner: {
            title: "Enable desktop notifications",
            body: "Get notified about new messages, mentions, and inbox updates while the tab is in the background.",
            enable: "Enable",
        },
        // The desktop app's one-time hint about a second notification (MIP-3502).
        desktopBrowserHint: {
            title: "Seeing notifications twice?",
            body: "In your browser, open Genos Settings > Notifications and choose “Use the app”.",
        },
        // The link between a browser and the Mac app on the same computer (MIP-3655).
        linkedApp: {
            title: "Genos app on this computer",
            offer: "Let the app show your notifications. This browser stays quiet while the app runs.",
            use: "Use the app",
            opening: "Opening Genos… Allow it if your browser asks.",
            on: "The app shows your notifications. This browser stays quiet while the app runs.",
            idle: "The app is not running, so this browser shows your notifications.",
            retry: "That did not work. Please try again.",
            undo: "Undo",
            // Genos links clicked in other programs open in the app (MIP-3779).
            openLinks: "Open Genos links in the app",
            openLinksHelp: "Links clicked in other programs, while the app runs.",
            asked: "Opening in the Genos app",
            openHere: "Use the browser instead",
            openInApp: "Open in the app",
            notRunning: "The Genos app is not running",
            titleInApp: "Your browser on this computer",
            onInApp: "It stays quiet while this app runs.",
            linked: {
                title: "Notifications now come from this app",
                body: "Your browser stays quiet while the app runs. To undo it, open Settings > Notifications.",
            },
            failed: {
                title: "The browser was not linked",
                body: "Go back to your browser and choose “Use the app” again.",
            },
        },
        // Mute toggle button shown in chat headers.
        muteButton: {
            mute: "Mute notifications",
            unmute: "Unmute notifications",
        },
        // The full settings panel embedded in the Settings modal.
        settings: {
            heading: "Web notifications",
            description:
                "One notification on your computer while you work somewhere else, a message inside Genos while you work in it.",
            browserPermissionLabel: "Browser permission:",
            allow: "Allow",
            permissionStates: {
                granted: "Granted",
                denied: "Denied",
                default: "Not yet allowed",
                unsupported: "Unsupported",
            },
            // Email channel (independent of push/in-app; sent only after
            // you've been away for a while, batched into one email).
            emailHeading: "Email notifications",
            emailDescription:
                "When you're away, Genos emails you what you missed — batched, never one email per event.",
            mutedChatsHeading: "Muted chats ({count})",
            noMutedChats: "No muted chats. Use the bell icon in any chat header to mute it.",
            mutedTargetsHeading: "Muted items ({count})",
            noMutedTargets:
                "No muted items. Mute a specific thread, task, or note from its header or ⋮ menu.",
            unmuteAriaLabel: "Unmute {name}",
            fallbackChatName: "Unnamed conversation",
            fallbackThreadName: "Untitled thread",
            fallbackTaskName: "Task #{id}",
            fallbackNoteName: "Note #{id}",
            // Labels for the per-object mute list, by target type.
            targetTypeLabels: {
                chat: "Chat",
                thread: "Thread",
                task: "Task",
                note: "Note",
            },
            categoryDescriptions: {
                huddleRing: "Ring when somebody starts a huddle in a direct message with you.",
                huddleStart: "A quiet notice when a huddle starts in a group or channel.",
                chats: "Direct messages, group chats, and project chat messages.",
                threadReplies: "Replies posted under any message you can see.",
                mentions: "When someone @-mentions you anywhere.",
                reactions:
                    "When someone reacts to your message. It is in your Activity feed either way.",
                taskComments: "New comments on tasks you participate in.",
                comments: "New comments on task descriptions and notes you own or have access to.",
                inbox: "Join requests, approvals, and other inbox items.",
                // Fine-grained mention sub-category descriptions.
                mentionChat: "When someone @-mentions you in a chat message.",
                mentionThread: "When someone @-mentions you in a thread reply.",
                mentionTaskBody: "When someone @-mentions you in a task description.",
                mentionTaskComment: "When someone @-mentions you in a task comment.",
                mentionNoteMy: "When someone @-mentions you in My Notes.",
                mentionNoteTask: "When someone @-mentions you in a task note.",
                mentionNoteChat: "When someone @-mentions you in a chat note.",
                agentRunDone:
                    "When an AI answer finishes after you've closed the Spotlight, thread, or note window.",
                messageReminder:
                    "When a reminder you set on a message comes due. Turning this off keeps the reminder in your inbox without a notification.",
                todoReminder:
                    "When a reminder you set on a to-do comes due. Turning this off keeps the reminder in your inbox without a notification.",
                taskReminder:
                    "When a reminder you set on a task or milestone comes due. Turning this off keeps the reminder in your inbox without a notification.",
                taskClosed: "When a task you are assigned or reported is closed by someone else.",
                aiApps: "What AI apps connected over MCP (Claude Code, Claude Desktop…) do for you. You are alerted by default only for risky actions: deletes, changes to who can open a note or who is in a project, bursts of refused requests, a new app or API key connected, and changes to 10 or more items at once. Turn on any other action to be alerted about it too; everything they do is also on your Today card.",
                aiAppNoteEdited:
                    "Off by default: an AI app can edit the same note many times in a row, and each edit is a notice.",
            },
        },
        // Completion notice for an agent run that finished while its
        // surface was closed (`agentRunNotice.ts`). `{query}` is the
        // user's own question, truncated client-side.
        agentRun: {
            doneTitle: "Your AI answer is ready",
            failedTitle: "Your AI answer didn't finish",
            body: "{query}",
            bodyNoQuery: "Reopen to read the full answer.",
            surfaceSpotlight: "Spotlight",
            surfaceThread: "Ask about this thread",
            surfaceNote: "Ask about this note",
            surfaceTask: "Ask about this task",
        },
        // The one card for the many chats and pages that the app did not hear of (MIP-3690).
        missed: {
            title: "While you were away",
            body: "New in chats and pages: {count}",
        },
        // A reminder the user set, come due (`reminderNotice.ts`). Composed
        // here rather than taken from the inbox row's stored English
        // `{title, text}`, so a reminder set in one language still reads in
        // the reader's. `{name}` is the message's sender; a to-do's subject
        // is always the reader themselves, so it needs no name.
        reminder: {
            messageTitle: "Reminder about {name}'s message",
            messageTitleNoSender: "Reminder about a message",
            todoTitle: "Reminder about your to-do",
            taskTitle: "Reminder about your task",
            milestoneTitle: "Reminder for this milestone",
            // Shown when the row carries no preview to quote — a message
            // whose only content was an attachment, or an empty to-do title.
            bodyFallback: "You asked to be reminded about this.",
        },
        // Display labels for chat-type integers. Two separate maps:
        //   * `routerChatType` is the short label embedded in a notification
        //     title (e.g. "Direct message", "Group", "Project chat") — used
        //     when no chatName is known.
        //   * `settingsChatType` is the long label shown in the muted-chats
        //     panel chip (e.g. "Direct Messages", "Group Messages").
        routerChatType: {
            direct: "Direct message",
            group: "Group",
            groupNamed: "#{name}",
            projectNamed: "Project • {name}",
            project: "Project chat",
            groupDm: "Group DM",
            note: "Note",
            unknown: "Chat",
        },
        settingsChatType: {
            direct: "Direct Messages",
            group: "Group Messages",
            project: "Project Updates",
            fallback: "Chat {chatType}",
        },
        // Strings used to construct notification title/body lines in
        // `notificationRouter.ts`.
        media: {
            photo: "Photo",
            photos: "{n} photos",
            gif: "GIF",
            gifs: "{n} GIFs",
            video: "Video",
            videos: "{n} videos",
            audio: "Audio",
            audios: "{n} audio files",
            file: "File",
            files: "{n} files",
            attachment: "Attachment",
            fileNamed: "{word}: {name}",
            listComma: ", ",
        },
        router: {
            someone: "Someone",
            chatTitleWithLabel: "{senderName} • {chatLabel}",
            threadReplyTitle: "{senderName} replied in {parentLabel}",
            mentionTitle: "{senderName} mentioned you in {subjectLabel}",
            // Used when the activity comes from the project's system
            // user (the PM bot) — saying "{projectName} mentioned you
            // in Project • {projectName}" reads as a duplicate.
            mentionTitleByBot: "Mentioned you in {subjectLabel}",
            ownAiApp: "Your AI app",
            reactionTitle: "{senderName} reacted {emoji}",
            taskCommentTitle: "{senderName} commented on a task",
            // BlockNote inline comment left on a task body / note, fanned out
            // to that surface's owner + stakeholders (no @-mention needed).
            commentTitle: "{senderName} left a comment",
            taskClosedTitle: "{senderName} closed a task",
            taskClosedTitleNoActor: "Genos closed a task",
            activityProjectLabel: "Project • {projectName}",
            inboxFallback: "New inbox item",
            inboxTitleNewActivity: "New activity",
            inboxTitleJoinTeam: "Join team request",
            inboxTitleJoinProject: "Join project request",
            inboxTitleJoinGroup: "Join group request",
            inboxTitleNoteAccess: "Note access request",
            inboxTitleOwnershipClaim: "Team ownership requested",
        },
    },
} as const;
