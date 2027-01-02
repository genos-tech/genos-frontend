import { connectAi } from "./connectAi";
import { connectApp } from "./connectApp";

export const settings = {
    title: "Settings",
    tabs: {
        general: "General",
        planUsage: "Plan & Usage",
        aiApps: "AI apps",
        aiCreditUsage: "AI credit usage",
        chat: "Chat",
        tasks: "Tasks",
        spotlight: "Genos",
        notifications: "Notifications",
        huddles: "Huddles",
        mentionGroups: "Mention groups",
        customEmoji: "Custom emoji",
        shortcuts: "Shortcuts",
        integrations: "Integrations",
        account: "Account",
        developer: "Developer",
    },
    customEmoji: {
        loadFailed: "Couldn't load custom emoji",
        heading: "Custom emoji",
        description:
            "Team-wide emoji, animated GIFs welcome. Type :name: in any editor, pick them from the emoji picker, or use them as reactions. Anyone on the team can add one; only the uploader can remove it.",
        chooseImage: "Choose image",
        namePlaceholder: "emoji-name (a-z, 0-9, _ + -)",
        addEmoji: "Add emoji",
        invalidFileType: "Use a .png, .jpg, .gif, .webp or .svg file.",
        fileTooLarge: "Emoji images must be 512 KB or smaller.",
        uploadFailed: "Upload failed — is the name already taken?",
        invalidName: "Names are 1-50 chars of a-z, 0-9, _, + or -.",
        empty: "No custom emoji yet. Add the first one!",
        deleteEmoji: "Delete (old messages keep it)",
        deleted: "Emoji :{name}: deleted",
        deleteFailed: "Couldn’t delete :{name}:. It is back.",
    },
    // Settings → Developer → Connected apps: AI apps allowed to use Genos as you (MIP-1079).
    connectedApps: {
        title: "Connected apps",
        blurb: "AI apps you've allowed to use Genos as you. Revoke one and it stops working on its next request.",
        empty: "No apps connected yet.",
        paused: "Paused",
        // TODO(copy)
        pausedNote:
            "Paused: your plan doesn't include connected apps right now. It stays here and works again on Core or above.",
        loadFailed: "Couldn't load your connected apps.",
        saveFailed: "Couldn't save that change.",
        revokeFailed: "Couldn't revoke that app. Try again.",
        reEnable: "Re-enable",
        reEnableNamed: "Re-enable {name}",
        reEnableFailed: "Couldn't re-enable that app. Try again.",
        unnamed: "Unnamed app",
        scopeRead: "Read",
        scopeWrite: "Read & write",
        canDelete: "Can delete",
        teams: "Teams: {teams}",
        defaultTeam: "default {team}",
        lastUsed: "Last used {date}",
        neverUsed: "Not used yet",
        change: "Change",
        done: "Done",
        revoke: "Revoke",
        revokeConfirm:
            "Revoke {name}? It stops working immediately. What it already wrote stays in Genos.",
        revokeYes: "Revoke",
        cancel: "Cancel",
        readLabel: "Read what you can see",
        writeLabel: "Make changes",
        deleteLabel: "Allow deleting and changing who has access",
        addTeamHint: "Add a team",
        addTeamNamed: "Add {team} to this app",
        gone: "That app was already disconnected.",
        defaultLabel: "Default",
        defaultFor: "Make {team} the default team",
        removeTeam: "Remove",
        removeTeamNamed: "Remove {team} from this app",
        // The "Connect an AI app" panel (sentences live in connectApp.ts: the public /developers page prints them too).
        connect: connectApp,
        // "Connect your AI" (MIP-2020): the in-app tabbed page. Not on /developers.
        connectAi,
    },
    // Settings → Genos → Genos Assist Schedules: reports Genos prepares at the member's chosen times (MIP-1150).
    schedules: {
        title: "Genos Assist Schedules",
        blurb: "Genos runs these at the times you choose. A report goes to your Inbox or a chat, and a message you wrote is sent to a chat.",
        loading: "Loading your schedules…",
        loadFailed: "Couldn't load your schedules.",
        retry: "Try again",
        empty: "You have no schedules yet.",
        createFirst: "Create your first schedule",
        suggestedHeading: "Suggested for you",
        suggestedHint: "Ordinary schedules. Add one and it is yours to change, pause or delete.",
        suggestAdd: "Add",
        suggestAddFailed: "Couldn't add that schedule. Try again.",
        suggestMorningName: "Morning plan",
        suggestMorningBlurb: "What to do today",
        suggestEveningName: "Evening recap",
        suggestEveningBlurb: "What you did today",
        suggestTidyName: "Tidy check",
        suggestTidyBlurb: "What to tidy in your projects",
        suggestDaily: "Every day at {time}",
        ruleDaily: "Every day at {time}",
        ruleWeekdays: "Every Monday to Friday at {time}",
        ruleWeekly: "Every {days} at {time}",
        ruleMonthly: "Every month on day {day} at {time}",
        ruleOnce: "Once, on {date} at {time}",
        upgradeTitle: "Reports that arrive on their own",
        upgradeChip: "Core and up",
        upgradeBody:
            "Pick a time and Genos files a report in your Inbox: what needs you today, what you got done. Nothing to remember, nothing to ask.",
        sampleLabel: "What a report looks like",
        sampleTitle: "What to do today",
        sampleSummary: "1 overdue, 2 due today.",
        sampleOverdue: "Overdue",
        sampleDueToday: "Due today",
        sampleProject: "Launch",
        sampleTaskLate: "Send the invoice",
        sampleTaskToday1: "Review the draft",
        sampleTaskToday2: "Plan the demo",
        upgradeCta: "See plans",
        upgradeHint: "Included in Core and every plan above it.",
        upgradeKept: "Your schedules are kept. Upgrade and the paused ones resume.",
        pausedByPlan: "Paused because your plan doesn't include schedules. Upgrading resumes it.",
        pausedManual: "Paused by you.",
        pausedFailures: "Paused after repeated failures.",
        pausedLeftTeam: "Paused because you left the team.",
        pausedInactive: "Paused because the account is inactive.",
        newSchedule: "New schedule",
        limitReached:
            "You have reached the limit of {limit} schedules. Delete one to add another.",
        skillLimitReached:
            "You have reached the limit of {limit} schedules that run a skill. Delete one to add another.",
        saveFailed: "Couldn't save that change. Try again.",
        deleteFailed: "Couldn't delete that schedule. Try again.",
        runFailed: "Couldn't run that schedule. Try again.",
        gone: "That schedule no longer exists.",
        jobRemoved: "This report is no longer available",
        active: "Active",
        paused: "Paused",
        pauseNamed: "Pause {name}",
        resumeNamed: "Resume {name}",
        nextRun: "Next run: {when}",
        noNextRun: "No run is planned",
        lastRun: "Last run: {when}",
        neverRun: "Hasn't run yet",
        statusOk: "Ran",
        statusFailed: "Failed",
        statusSkippedLate: "Skipped, too late",
        statusSkippedAccess: "Skipped, no access",
        lastResult: "{title}, {count, plural, one {# item} other {# items}}",
        runNow: "Run now",
        running: "Running…",
        runStarted: "Started. The report arrives in your Inbox when it is done.",
        runStartedChat: "Started. The report is posted in {chat} when it is done.",
        runStopped: "That run recorded no result. If the report did not arrive, run it again.",
        ranOk: "Ran: {title}, {count, plural, one {# item} other {# items}}. The report is in your Inbox.",
        ranFailed: "The run failed: {error}",
        // Said by a toast after "Run now", so it is heard with the dialog closed.
        reportReady: "Report ready",
        reportReadyTitled: "Report ready: {title}",
        openInbox: "Open inbox",
        planRefused: "Your plan doesn't include scheduled reports.",
        edit: "Edit",
        delete: "Delete",
        deleteConfirm: "Delete {name}? It stops running and can't be brought back.",
        deleteYes: "Delete",
        cancel: "Cancel",
        formNew: "New schedule",
        formEdit: "Edit schedule",
        name: "Name",
        namePlaceholder: "e.g. Monday plan",
        job: "Report",
        jobPlaceholder: "Choose a report",
        jobCatalog: {
            scheduled_message: {
                title: "Scheduled message",
                description:
                    "Sends a message you write to a group chat or a project chat, as you, at the time you pick. No AI is used.",
            },
            ai_dashboard: {
                title: "Dashboard page",
                description:
                    "One living dashboard page for a milestone, a project or your own progress: counts by status, what was closed and created, and what is ready or blocked. The page is saved as one note and replaced each run.",
            },
            what_to_do_today: {
                title: "What to do today",
                description:
                    "Your day from what is already in Genos: what to start with, what is overdue or due today, your to-dos and calendar, what waits on you, what changed lately, and what has gone quiet.",
            },
            what_you_did: {
                title: "What you did",
                description:
                    "What you did today or yesterday, from what Genos already saved: tasks you changed and commented on, notes you edited, to-dos you finished, and how many messages you sent in which chats. Nothing to type in.",
            },
            what_is_left: {
                title: "What is left from last week",
                description:
                    "What is still open from the last days, from what you did and what Genos already saved: tasks you worked on that are not closed, tasks closed after your work, and to-dos left unfinished. Good for Monday morning.",
            },
            project_updates: {
                title: "Project updates",
                description:
                    "What moved, what slipped and what is blocked in one project lately: tasks done and moved in the last days, tasks that went overdue or had their due date pushed later, and tasks that are blocked.",
            },
            tidy_check: {
                title: "Tidy check",
                description:
                    "What can be tidied in one project, or in all your projects: tasks that look like the same work, a status that is no longer true, impossible dates, quiet tasks and tasks with no place. Fixed rules, no AI. Sent only when there is something to tidy.",
            },
            milestone_updates: {
                title: "Milestone updates",
                description:
                    "Where one milestone stands and what changed in it lately: task counts by status, what changed in the last days by anyone, what is ready to start and what waits on blockers.",
            },
            team_activity: {
                title: "Team activity",
                description:
                    "What the team's projects did lately (tasks closed and created), who joined the team, and who closed the most tasks. In a chat it names only the projects everyone in that chat is on, and only to team members.",
            },
            chat_catch_up: {
                title: "Group chat catch-up",
                description:
                    "Which group chats are busy now: how many messages and how many people in the last hours. Only chats you are in; in a chat, only chats everyone there is in. It never shows what was said.",
            },
            run_skill: {
                title: "Run a skill",
                description:
                    "Runs one of your skills on this schedule and files what it finds in your Inbox, or posts it in a chat only you are in. It only reads (it changes nothing), uses your AI credits like a question to Genos, and runs the published version you picked.",
            },
        },
        options: "Options",
        paramDefault: "Default",
        paramRange: "Whole number from {min} to {max}",
        when: "When",
        frequency: "Repeat",
        frequencyDaily: "Every day",
        frequencyWeekdays: "Weekdays (Monday to Friday)",
        frequencyWeekly: "On days of the week I choose",
        frequencyMonthly: "Once a month",
        frequencyOnce: "One time only",
        onceWhen: "When to run it",
        onceAtTime: "At a date and time",
        onceRightAway: "Run right away",
        runRightAwayHintInbox: "Runs as soon as you press Run now. The report goes to your Inbox.",
        runRightAwayHintChat: "Runs as soon as you press Run now. The report is posted in {chat}.",
        weekdays: "On these days",
        monthDay: "Day of the month",
        monthDayHint: "A month without that day runs on its last day.",
        runDate: "Date",
        timeOfDay: "Time (24-hour)",
        timeZone: "Your time zone: {zone}",
        push: "Also send a push notification",
        create: "Create schedule",
        save: "Save changes",
        saving: "Saving…",
        errorRequired: "Required.",
        errorNameRequired: "Give it a name.",
        errorNameTooLong: "Use at most {max} characters.",
        errorJob: "Choose a report.",
        errorParam: "Enter a valid value.",
        errorParamRange: "Enter a whole number from {min} to {max}.",
        errorTime: "Use 24-hour time like 09:00.",
        errorWeekdays: "Choose at least one day.",
        errorMonthDay: "Choose a day from 1 to 31.",
        errorRunDate: "Choose a date.",
        shortTitle: "Assist schedules",
        paramChangedHours: "Look back (hours)",
        paramChangedHoursHint:
            "Show changes from the last N hours{range}. Leave empty for the last 24.",
        paramProject: "Project",
        paramProjectHint:
            "Limit the report to one project. Leave it on All projects to include everything you can see.",
        paramProjectRequiredHint: "The project this report follows. Required.",
        projectPlaceholder: "Choose a project",
        paramDay: "Day",
        paramDayHint: "Which day to recap. Leave empty for today.",
        paramDays: "Look back (days)",
        paramDaysHint:
            "Include what you did in the last N days{range}. Leave empty for the last 7.",
        paramMilestone: "Milestone",
        paramMilestoneHint: "The milestone this report follows. Required.",
        paramHours: "Look back (hours)",
        paramHoursHint:
            "Show changes from the last N hours{range}. Leave empty for the last 168 (one week).",
        paramRangeNote: " ({min} to {max})",
        paramDayToday: "Today",
        paramDayYesterday: "Yesterday",
        allProjects: "All projects",
        unavailable: "(unavailable)",
        milestonePlaceholder: "Choose a milestone",
        milestoneLoading: "Loading milestones…",
        milestoneDue: "Due {date}",
        milestoneOverdue: "Overdue {date}",
        milestoneNone: "There are no milestones to choose from.",
        milestoneLoadFailed: "Couldn't load the milestones. Close this form and try again.",
        errorMilestone: "Choose a milestone.",
        errorProject: "Choose a project.",
        errorProjectUnavailable: "This project is no longer available to you. Choose another.",
        projectNone: "There are no projects to choose from.",
        // A schedule can post its report in a chat instead of the Inbox (MIP-1420).
        deliverLabel: "Send the report to",
        deliverInbox: "My Inbox",
        deliverProjectChat: "{name} (project chat)",
        deliverKindGroup: "Group chat",
        deliverKindProject: "Project chat",
        deliverChatHint:
            "The report is posted in this chat as a message, with no AI and no notification. Everyone in the chat can read it, so a project report can only go to a chat of that project's members.",
        deliverChatHintAi:
            "The report is posted in this chat as a message. It uses AI credits; what it cost is shown only to you, in your Inbox, not in the chat. It can only go to a chat that only you are in. No notification is sent.",
        deliverChatHintAiShared:
            "The report is posted in this chat as a message, with its AI sentences. Everyone in the chat can read it, but what it cost is shown only to you, in your Inbox. No notification is sent.",
        rowDeliver: "Posts in: {name}",
        messageLabel: "Message",
        messageHint:
            "Sent as you, as if you pressed Send. Mentioned members of the chat are notified. Images and files cannot be added.",
        messageChatLabel: "Send the message to",
        messageChatPlaceholder: "Choose a chat",
        errorMessage: "Write the message to send.",
        errorMessageFiles: "Remove the images and files from the message.",
        errorMessageChat: "Choose a group chat or project chat.",
        rowMessage: "Message: {text}",
        rowSendTo: "Sends to: {name}",
        messageSent: "Message sent to {chat}",
        runRightAwayHintMessage: "Sent as soon as you press Run now, to {chat}.",
        reportPosted: "Report posted in {chat}",
        rowProject: "Project: {name}",
        rowMilestone: "Milestone: {name}",
        // A schedule that runs a skill (MIP-2045).
        paramSkill: "Skill",
        paramSkillHint:
            "Runs the published version of this skill and files what it finds in your Inbox. It only reads: it changes nothing.",
        paramDashboardSkillHint:
            "Runs the published version of this skill and draws the dashboard page from its answer. It only reads: it changes nothing.",
        paramChat: "Group chat",
        paramChatHint:
            "Optional. Pick one group chat to catch up on, or leave it on all busy chats. Only chats you are in are listed.",
        chatAllBusy: "All busy chats",
        paramSaveTo: "Save to",
        paramSaveToHint: "Where the page is saved. Each place says who can open it.",
        saveToMyNotes: "My notes",
        saveToGroupMine: "My folders",
        saveToGroupTeam: "Team folders",
        saveToOnlyYou: "Only you",
        saveToTeamPublic: "Everyone in the team",
        saveToTeamPrivate: "Members of {name}",
        saveToReaders: "Who can open it: {who}",
        saveToLoading: "Loading folders…",
        saveToLoadFailed: "Folders could not be loaded.",
        paramChoose: "Choose…",
        // The dashboard page (MIP-2357).
        paramSource: "Made by",
        paramSourceHint:
            "A built-in page for a milestone, a project or your own progress, or a page one of your skills makes from your data. A page made by a skill is saved where only you can read it.",
        sourceTemplate: "Built-in page",
        sourceSkill: "A skill I choose",
        paramKind: "Dashboard of",
        paramKindHint: "What the page covers: one milestone, one project, or your own progress.",
        paramPeriod: "Period",
        paramPeriodHint:
            "How far back the numbers go. This is the data window, not how often it runs.",
        paramFocus: "Focus",
        paramFocusHint: "Optional. A few words on what the page should look at.",
        kindMilestone: "A milestone",
        kindProject: "A project",
        kindMine: "My progress",
        periodWeek: "Last week",
        periodMonth: "Last month",
        periodQuarter: "Last 3 months",
        periodYear: "Last year",
        periodThisQuarter: "This quarter",
        periodLastQuarter: "Last quarter",
        paramSkillInput: "What to give it",
        paramSkillInputHint:
            "Optional. The words you would type after the skill's name, such as a project or a week.",
        skillPlaceholder: "Choose a skill",
        skillLoading: "Loading skills…",
        skillNone: "You have no skill to run yet. Write one in Skills, or install one.",
        skillTagFilter: "Filter skills by tag",
        skillNoMatch: "No skill has all of these tags.",
        skillDashboardNone: "No skill has the dashboard tag yet.",
        skillDashboardHint: "Add the dashboard tag to a skill to list it here.",
        skillNotPublished: "{name} (share it with your team to publish a version first)",
        errorSkill: "Choose a skill.",
        effortHintNoEstimate:
            "How hard the AI works on this run. It spends your AI credits like a question to Genos; the real cost is shown only to you, in your Inbox.",
        scheduleModeLabel: "Mode",
        scheduleModePlain: "Scheduled job",
        scheduleModeAi: "Scheduled job by Genos AI",
        scheduleModePlainHint: "A plain report built from your data. No AI, no credits spent.",
        scheduleModeAiHint:
            "Genos AI adds one short sentence under a task when its comments explain where it stands. This spends your AI credits.",
        scheduleModeAiSummaryHint:
            "Genos AI adds a short summary, written from what the report already lists. This spends your AI credits.",
        scheduleModeOutOfCredits:
            "You've used all your AI credits, so the Genos AI mode can't run. Buy credits or upgrade to turn it on.",
        aiOutOfCreditsBuy: "Buy credits",
        aiOutOfCreditsUpgrade: "Upgrade plan",
        effortLabel: "AI effort",
        effortDefaultMark: "{level} (default)",
        effortCostAbout: "About {credits} credits per run. This is an estimate.",
        effortCostRange: "About {from} to {to} credits per run. This is an estimate.",
        effortCostTiny: "Less than 0.01 credits per run. This is an estimate.",
        effortHint:
            "How hard the AI works on this report. The estimate is for a report of about 10 tasks; the real cost is shown only to you, in your Inbox.",
        effortHintSummary:
            "How hard the AI works on this report. The estimate is for a summary of a report of about 24 lines; the real cost is shown only to you, in your Inbox.",
        effortHeld: "Your plan runs this schedule at {level}.",
        rowEffort: "AI effort: {level}",
        duplicateSame:
            "You already have a schedule that does the same thing at the same time: {name}.",
        duplicateName: "You already have a schedule named {name}. Give this one another name.",
        suggestExists: "You already have this one: {name}.",
    },
    developer: {
        keys: {
            title: "API keys",
            // One line above the key form: Claude and ChatGPT connect with a sign-in, not a key. Links to the Connected apps panel.
            connectPointer: "Claude, ChatGPT and other connected apps need no key:",
            connectPointerLink: "open AI apps.",
            // MIP-2978: what a key gives and does not give, next to the key form.
            keyVsPlugin:
                "A key connects scripts, CI and agents with no browser. It gives all Genos tools and the 3 commands the Genos server offers, but not the /genos: skills: to get those in Claude Code, sign in with the plugin instead. Never connect both.",
            keyVsPluginLink: "Key or sign-in: which to use",
            blurb: "Use a key to call the Genos API from your own scripts and tools. A key acts as you, so it can only see what you can see.",
            namePlaceholder: "What uses this key? e.g. Cursor, CI bot",
            scopeRead: "Read",
            scopeWrite: "Read & write",
            create: "Create key",
            revoke: "Revoke",
            empty: "No API keys yet.",
            // Every key expires (default 90 days, at most a year), so the
            // picker has no "never" option.
            expiryLabel: "Expires after",
            expiryDays: "{count, plural, one {# day} other {# days}}",
            expiresOn: "Expires {date}",
            expiresSoon: "Expires in {count, plural, one {# day} other {# days}}",
            // Only keys made before expiry became mandatory say this.
            neverExpires: "Never expires — replace it with a new key",
            // Write keys only, off by default. It covers what can't be undone
            // (deleting a calendar event, a milestone, a sprint, a note or a
            // note folder) and what changes who has access (adding someone to
            // a project, or approving their request to join one, sharing a
            // note), and an instruction hidden in a task or a web page can ask
            // for any of it.
            allowDestructive:
                "Also allow actions that can't be undone or that change who has access (deleting calendar events, milestones, sprints, notes and note folders; adding people to projects or approving their requests to join; sharing notes; calendar events with guests from outside the team)",
            destructiveChip: "Can delete",
            // A key Genos paused after unusual activity (MIP-2259).
            paused: "Paused",
            reEnable: "Re-enable",
            rename: "Rename",
            renameNamed: "Rename {name}",
            renameSave: "Save",
            renameCancel: "Cancel",
            renameFailed: "Couldn't rename the key. Try again.",
            reEnableNamed: "Re-enable {name}",
            reEnableFailed: "Couldn't re-enable that key. Try again.",
            revokeDialog: {
                title: "Revoke this API key?",
                body: "Anything using it stops working right away, and a revoked key can't be turned back on. Create a new key if you still need access.",
                bodyTeam:
                    "Anything using this team key stops working right away, and a revoked key can't be turned back on. Its creator will need to make a new one.",
                confirm: "Revoke key",
            },
        },
        // Owner-only. Lists every live key bound to the team, including
        // the ones editors made, which the list above never shows.
        teamApps: {
            title: "Connected AI apps",
            blurb: "Claude, ChatGPT and other AI apps that members connected and that can work in this team. The owner can end any of them; an editor can end a viewer's. Ending one removes only this team: that person's other teams keep working.",
            empty: "No AI apps are connected to this team.",
            connectedBy: "Connected by {name}",
            unknownMember: "a team member",
            otherTeams: "also {count, plural, one {# other team} other {# other teams}}",
            end: "End access to this team",
            endNamed: "End {app} for {name}",
            confirmTitle: "End {app} for {name}?",
            confirmBody:
                "{app} stops working in this team for {name}. Their other teams are not affected, and they can connect it again themselves.",
            confirm: "End access",
            cancel: "Cancel",
        },
        teamKeys: {
            title: "Team API keys",
            blurb: "Every key that can act on this team, whoever made it. The owner can revoke any of them; an editor can revoke a viewer's, or their own. A key also stops working when its creator leaves the team.",
            empty: "No team keys right now.",
            createdBy: "Made by {name}",
            unknownMember: "a team member",
            revokeNamed: "Revoke {name}",
        },
        // Owner-only (MIP-2011): counts of what AI apps did, per member per
        // app per week. Never what was read or searched.
        agentUse: {
            title: "AI app use",
            blurb: "How much each member's AI apps did in this team, by week. Counts only: what they read or searched is private to each member and is not shown here.",
            empty: "No AI app use recorded yet.",
            weekOf: "Week of {date}",
            calls: "Calls: {n}",
            changes: "Changes: {n}",
            refused: "Refused: {n}",
            keyNamed: "{app} ({key})",
            unknownMember: "A team member",
            apps: {
                claude: "Claude",
                chatgpt: "ChatGPT",
                other: "Other app",
            },
        },
        // Owner-only, like the team keys. The team's audit trail: who
        // joined or left, role and ownership changes, invites, keys,
        // webhooks and alerts. A person's own sign-ins are not here.
        securityLog: {
            title: "Security log",
            blurb: "Sensitive changes to this team, newest first: members joining and leaving, role and ownership changes, invites, API keys, webhooks and alerts. Kept for 365 days.",
            empty: "Nothing recorded yet.",
            loadMore: "Load more",
            end: "No older entries.",
            shown: "Showing {n}",
            loadFailed: "Couldn't load the security log.",
            retry: "Try again",
            // "{actor} · {when}" under the action.
            byWhen: "{actor} · {when}",
            unknownActor: "Someone",
            sources: {
                app: "App",
                api_key: "API key",
                mcp: "MCP",
                agent: "Genos AI",
                system: "System",
                anonymous: "Signed out",
                operator: "Support",
            },
            // `member.removed` words by `metadata.via`, and for a removal by `metadata.scope`;
            // `actions["member.removed"]` is the wording that fits both, for a row without them (MIP-3023).
            memberVariants: {
                left: "Member left",
                removed: "Member removed",
                removedFromTeam: "Member removed from the team",
                removedFromProject: "Member removed from a project",
                removedFromChat: "Member removed from a group chat",
                accountDeleted: "Member left (account deleted)",
            },
            // After an AI app's delete request: did it run, fail, or was it held back.
            outcomes: {
                done: "done",
                failed: "failed",
                refused: "refused",
            },
            actions: {
                "signin.succeeded": "Signed in",
                "mfa.enabled": "Two-step verification turned on",
                "mfa.disabled": "Two-step verification turned off",
                "mfa.failed": "Second step refused",
                "mfa.recovery_used": "Recovery code used",
                "mfa.recovery_regenerated": "Recovery codes replaced",
                "operator.mfa_reset": "Two-step verification reset by support",
                "passkey.added": "Passkey added",
                "passkey.removed": "Passkey removed",
                "passkey.renamed": "Passkey renamed",
                "passkey.suspended": "Passkey paused",
                "passkey.resumed": "Passkey re-enabled",
                "passkey.reauth": "Confirmed with a passkey",
                "operator.internal_mark_changed": "Internal account mark changed by support",
                "signin.failed": "Sign-in failed",
                signout: "Signed out",
                "password.reset_requested": "Password reset requested",
                "password.reset": "Password reset",
                "api_key.created": "API key created",
                "api_key.revoked": "API key revoked",
                "api_key.used": "API key used",
                "api_key.rejected": "API key rejected",
                "mcp.connected": "AI app connected",
                "mcp.disconnected": "AI app disconnected",
                "mcp.updated": "AI app access changed",
                "member.added": "Member added",
                "member.removed": "Member removed or left",
                "channel.deleted": "Group chat deleted",
                "data.force_deleted": "Data deleted permanently",
                "role.changed": "Role changed",
                "owner.transferred": "Ownership transferred",
                "invite.sent": "Invite sent",
                "invite.accepted": "Invite accepted",
                "data.exported": "Data exported",
                "account.deleted": "Account deleted",
                "webhook.created": "Webhook created",
                "webhook.deleted": "Webhook deleted",
                "webhook.paused": "Webhook paused",
                "oauth.connected": "Account connected",
                "oauth.disconnected": "Account disconnected",
                "alert.export": "Alert: data exported",
                "alert.forbidden_burst": "Alert: many refused requests",
                "session.refresh_reused": "Session ended: sign-in token reused",
                "session.renewals_crossed": "Phone signed out: session renewed twice at once",
                "session.dropped_token_used": "Phone: outdated session token used",
                "session.phone_signed_out": "Phone signed out from Settings",
                "recent_auth.failed": "Identity confirmation failed",
                "invite.revoked": "Invite revoked",
                "sample_data.removed": "Sample data removed",
                "mcp.used": "AI app used",
                "mcp.rejected": "AI app rejected",
                "mcp.destructive": "Delete or access change requested",
                "project.archived": "Project archived",
                "project.restored": "Project unarchived",
                "channel.archived": "Group chat archived",
                "channel.restored": "Group chat unarchived",
                "credential.suspended": "API key or AI app paused",
                "credential.resumed": "API key or AI app turned back on",
                "alert.recent_auth_guessing": "Alert: repeated failed identity confirmations",
                "alert.write_volume": "Alert: many changes by one key or app",
                "alert.read_volume": "Alert: unusually heavy reading",
                "operator.user_deactivated": "Account turned off by support",
                "operator.api_key_revoked": "API key revoked by support",
                "operator.team_keys_revoked": "Team API keys revoked by support",
                "operator.mcp_connection_revoked": "AI app disconnected by support",
                "operator.team_connections_revoked": "Team AI apps disconnected by support",
                "operator.test_team_reset": "Test team reset by support",
            },
        },
        docsLink: "Read the API docs →",
        webhooks: {
            title: "Webhooks",
            blurb: "Get an HTTPS request when something happens in this team. Each delivery is signed so you can verify it came from us.",
            urlPlaceholder: "https://your-app.example.com/genos",
            create: "Add webhook",
            delete: "Delete",
            deleteNamed: "Delete {name}",
            deleteDialog: {
                title: "Delete this webhook?",
                body: "Genos stops sending events to this URL. Its signing secret is deleted with it, so adding the URL again creates a new secret.",
                confirm: "Delete webhook",
            },
            empty: "No webhooks yet.",
            // The server disables an endpoint after 10 consecutive
            // failures; without saying so, "our webhooks stopped" is a
            // support ticket rather than something they can act on.
            disabled: "Disabled after repeated failures",
            managerOnly: "Only a team owner or editor can add a webhook.",
            createFailed: "Couldn't add that webhook. Please try again.",
            planLimit:
                "Your team's plan allows {limit} webhooks, and it has {used}. Delete one, or upgrade the team's plan. Existing webhooks keep delivering.",
            planLimitFree:
                "Webhooks aren't included in your team's plan. Upgrade the team's plan to add one.",
            // The two scope pickers deliberately read differently,
            // because they behave differently: no project selected means
            // ALL projects (a filter left unset), while no channel
            // selected means NO chat (an allow-list left empty). Copy
            // that treated them alike would mislead in one direction or
            // the other.
            paused: "Paused",
            pausedWhy:
                "The person who added it no longer manages this team. Add it again if you still need it.",
            pausedBySupport:
                "Genos support switched this off. Before you add it again, write to genos.support@genosai.dev.",
            projectScopeAll: "Projects: all you are in (select some to narrow)",
            projectScopeSome: "Projects: only the selected",
            channelScopeRequired:
                "Channels to watch — required. Message text is sent to your URL, so each channel has to be chosen. Direct messages are never eligible.",
            noEligibleChannels: "No group channels in this team yet.",
            chatNeedsChannels: "Choose at least one channel for chat events.",
        },
        // Both secrets are shown exactly once and cannot be recovered.
        // The copy has to say so before the panel is dismissed, or
        // people reasonably assume they can come back for it.
        oneShot: {
            title: "Copy your API key now",
            body: "This is the only time it will be shown. If you lose it, revoke this key and create another.",
            secretTitle: "Copy your signing secret now",
            secretBody:
                "Use it to verify the X-Genos-Signature header. This is the only time it will be shown.",
            copy: "Copy",
            dismiss: "I've saved it",
            thingKey: "API key",
            thingSecret: "signing secret",
            thingUrl: "webhook URL",
        },
    },
    // Before a person's data first goes to an AI, on the phone app's pages (MIP-3489).
    // DRAFT wording until the owner and the lawyer approve it; it changes together with
    // AI_CONSENT_VERSION.
    legal: {
        privacy: "Privacy Policy",
        terms: "Terms of Service",
    },
    aiConsent: {
        title: "Allow AI in Genos?",
        body: "To answer, Genos sends your question and the parts of your workspace it needs (messages, tasks, notes, calendar events) to Google (Gemini). A web search sends the search words to Tavily.",
        allow: "Allow",
        notNow: "Not now",
        privacy: "Privacy Policy",
        failed: "Your choice wasn’t saved. Try again.",
        outdated: "Update Genos to allow AI.",
        setting: "AI in Genos",
        settingHelp:
            "Ask Genos, summaries and AI reports send the workspace content they need to Google (Gemini), and web searches to Tavily. Turning this off also turns AI off in your scheduled reports.",
    },
    // Settings → Account: GDPR export + erasure.
    account: {
        exportHeading: "Export your data",
        exportDescription:
            "Download everything you've created here — your profile, notes, to-dos, tasks, messages and comments — as a JSON file. Team content written by other people isn't included.",
        exportButton: "Download my data",
        exportConfirm:
            "For your security, enter your password before downloading your data. You won't be asked again for a few minutes.",
        // The person's own security log (MIP-745). The rows reuse the team
        // log's action and source labels (`developer.securityLog`).
        activityHeading: "Your security activity",
        activityDescription:
            "Your recent sign-ins, sign-outs, data exports, connected accounts and API keys, plus failed attempts to sign in to your account. For a failed attempt the address shown is the one the attempt came from, not yours. If something here wasn't you, change your password.",
        activityEmpty: "Nothing recorded yet.",
        activityLoadFailed: "Couldn't load your security activity.",
        activityLoadMore: "Show older",
        teamsHeading: "Your teams",
        teamsDescription:
            "Leaving a team ends your access to its chats, projects and notes. Direct chats with people you still share a team with stay. Your account and your other teams are untouched, and someone can invite you back later.",
        teamsCurrent: "Current",
        teamsOwnerHint: "You own this team — transfer ownership from its profile before leaving.",
        teamsEmpty: "You don't belong to any team yet.",
        deleteHeading: "Delete your account",
        deleteDescription:
            "Permanently erase your account and remove you from every team you belong to. This cannot be undone — to leave a single team and keep the rest, use Your teams above.",
        deleteButton: "Delete account",
        ownershipBlocked:
            "You own teams that still have other members. Transfer ownership from each team's profile before deleting your account.",
        confirmHeading: "Delete your account?",
        confirmBody: "This is permanent. Here's exactly what happens:",
        confirmBullet1:
            "Your name, email and profile are erased, and you're signed out everywhere immediately.",
        confirmBullet2:
            "Your private notes, to-dos and AI history are deleted; teams where you were the last member are closed.",
        confirmBullet3:
            "Work you did with teammates stays in their workspace, attributed to “Deleted user”.",
        confirmBulletPaidPlan:
            "Your paid plan ends immediately, and the current period is not refunded. Stripe keeps its record of your payments.",
        confirmTypeLabel: "Type DELETE to confirm",
        confirmPasswordLabel: "Your password",
        confirmDeleteButton: "Delete my account",
        cancel: "Cancel",
        errorPassword: "That password is incorrect.",
        errorOwnership: "Transfer ownership of your teams first.",
        errorBillingCancel:
            "We couldn't cancel your subscription, so your account was not deleted. Try again in a minute.",
        errorGeneric: "Something went wrong. Please try again.",
    },
    aiCreditUsage: {
        heading: "AI credit usage",
        description: "Which AI jobs spent your credits. This page shows your own use only.",
        remaining: "Credits left",
        usedThisMonth: "Used this month",
        renews: "Renews",
        purchasedSub: "+{n} bought",
        unlimited: "Unlimited",
        byJobHeading: "This month by job",
        byJobAria: "Credits used this month by job: {list}",
        jobCount: "Uses: {n}",
        jobs: {
            ask: "Ask Genos",
            connected_app: "AI searches from connected apps",
            schedule: "AI sentences in scheduled reports",
            summary: "Summaries",
            other: "Other AI use",
        },
        recentHeading: "Recent charges",
        recentCap: "Newest first.",
        recentListAria: "Recent charges",
        loadMore: "Load more",
        shown: "Showing {n} charges",
        end: "No more charges.",
        // A charge from a source this version does not name; {source} is the raw ledger name.
        sourceOther: "Other AI use ({source})",
        connectedAppHint:
            "AI searches that your connected apps (Claude, ChatGPT or an API key) ran in Genos.",
        otherHint:
            "AI use that has no name of its own yet. It can include new features, or use recorded before they were named.",
        emptyTitle: "No AI use yet this month",
        emptyBody:
            "When Genos answers a question, writes a summary or a report sentence, the credits it used show up here.",
        loadError: "Could not load your credit usage",
        retry: "Try again",
        notAuthoritative:
            "Your plan limits daily AI requests rather than credits. Plan & Usage shows those limits.",
        depletedWarning:
            "You have no credits left. Buy credits or upgrade to keep using AI before your allowance renews.",
        lowWarning: "Your credits are running low, so a long request may stop partway.",
        buyCredits: "Buy credits",
        upgrade: "Upgrade plan",
        seeUsageLink: "See credit usage",
    },
    planUsage: {
        heading: "Plan & Usage",
        description: "Your current plan and how much of each limit you've used.",
        viaTeam: "via team {team}",
        trialChip: "Free trial",
        // TODO(copy)
        trialEnds: "Your free month of Core ends on {date}.",
        // TODO(copy)
        trialAfter:
            "After that you go back to Free. Your data stays, and connected apps pause until you're on a paid plan again.",
        tierFree: "Free",
        tierCore: "Core",
        tierPro: "Pro",
        tierMax: "Max",
        tierEnterprise: "Enterprise",
        unlimited: "Unlimited",
        todaySuffix: "today",
        monthSuffix: "this month",
        // Reads "47 of 50 left this month". The bar beside it fills with
        // what REMAINS, so the number has to be the remainder too — the
        // old "3 / 50 this month" was a used-count, and next to a
        // nearly-full bar it said two opposite things at once. Matches
        // the phrasing `creditsRemaining` already uses.
        quotaRemaining: "{remaining} of {limit} left {window}",
        aiAsks: "AI asks",
        webSearches: "Web searches",
        tasksCreated: "Tasks created",
        notesCreated: "Notes created",
        fileStorage: "File storage",
        htmlStorage: "HTML storage",
        htmlStorageLeft: "{remaining} of {limit} left · {used} used",
        messageHistory: "Message history",
        messageHistoryDays: "Last {days} days",
        maxFileSize: "Max file size",
        maxFileSizeMb: "{mb} MB per file",
        upgradeCta: "Upgrade plan",
        upgradeComingSoon:
            "Self-serve upgrades are coming soon. Contact your workspace admin to change plans.",
        loadError: "Couldn't load your plan details. Please try again.",
        upgradeToCore: "Upgrade to Core",
        upgradeToPro: "Upgrade to Pro",
        upgradeToMax: "Upgrade to Max",
        switchToCore: "Switch to Core",
        switchToPro: "Switch to Pro",
        switchToMax: "Switch to Max",
        cancelPlan: "Cancel plan",
        changeTeamPlan: "Change plan",
        planChangeHint:
            "Pick any plan below to switch. An upgrade takes effect now and is charged the difference. A downgrade takes effect at the end of the current billing period, with no credit. Cancelling keeps your plan until the end of the current billing period.",
        manageBilling: "Manage billing",
        manageBillingHint: "Change plan, payment method, or cancel via the secure Stripe portal.",
        upgradeHint: "Checkout is handled securely by Stripe.",
        billingError: "Couldn't reach the billing service. Please try again.",
        planRenews: "Renews on",
        planEnds: "Plan ends on",
        cancelScheduled: "Cancellation is scheduled — your plan stays active until this date.",
        pendingChange: "Changes to {plan} on {date}",
        pastDue:
            "There's a payment problem — please update your payment method in the billing portal.",
        plansHeading: "Plans & pricing",
        plansSubheading:
            "Plans differ in usage limits, history and AI features: web search, connected AI apps, schedules and webhooks start at Core, and Genos AI reading GitHub pull requests starts at Pro.",
        freePrice: "Free",
        perMonth: "/ month",
        contactSales: "Contact sales",
        contactUs: "Contact us",
        currentPlan: "Current plan",
        yourPlanHeading: "Your plan",
        planSetByAdmin: "Set by your administrator",
        planSetByAdminHint:
            "This plan wasn't purchased through Stripe, so there's nothing to manage here. Contact your workspace admin or support to change it.",
        perDay: "{n} / day",
        perMonthCount: "{n} / month",
        premiumNote: "Daily caps for premium AI models also apply per plan.",
        comparePlans: "Compare plans",
        seePlans: "See plans",
        legalNotice: "Legal Notice",
        teamPlansHeading: "Team plan",
        teamPlansSubheading:
            "One payer, every member benefits — billed per seat. Only the team owner sees this section.",
        teamSeats: "{n} seats",
        teamUpgradeToCore: "Team Core",
        teamUpgradeToPro: "Team Pro",
        teamUpgradeToMax: "Team Max",
        manageTeamBilling: "Manage team billing",
        perSeatMonth: "{price} × {n} seats / month",
        plansHero: "Do more of your best work with Genos",
        plansHeroSub:
            "Start free and upgrade anytime. Paid plans unlock more AI, longer history, web search, MCP connections, and more room to create.",
        // Accessible name for the currency switcher. The switcher only
        // renders when more than one currency has prices configured.
        currencyLabel: "Display prices in",
        startForFree: "Start for free",
        taglineFree: "Get your chat, tasks, and notes in one place",
        taglineCore: "A year of history and daily AI",
        taglinePro: "Make AI part of your everyday work",
        taglineMax: "Full power for AI-heavy days",
        taglineEnterprise: "For teams that need it all",
        bestValue: "Best value",
        freeForever: "Free forever",
        benefitHistoryUnlimited: "Unlimited message history",
        benefitHistoryDays: "{days}-day message history",
        // --- AI allowance, two eras -------------------------------
        // Credits replaced daily ask/search counts as the customer's
        // limit. The plans page renders whichever the SERVER actually
        // enforces (it sends `monthly_ai_credits` only when credits
        // rule), so both sets stay until the daily era is retired.
        benefitAiAsks: "{n} AI asks every day",
        benefitAiAsksUnlimited: "Unlimited AI asks",
        benefitPremiumModels: "Premium AI models included",
        benefitWebSearches: "{n} AI web searches per day",
        benefitWebSearchesUnlimited: "Unlimited AI web searches",
        // Credits era. Web search is no longer a separate allowance —
        // it is priced into the request — so it gets no row of its own;
        // saying "included" is the honest summary.
        benefitAiCredits: "{n} AI credits every month",
        benefitAiCreditsUnlimited: "Unlimited AI credits",
        benefitCreditsExplainer: "Simple questions use fewer credits; deeper work uses more",
        benefitWebSearchIncluded: "Web search included",
        benefitTasks: "{n} tasks per month",
        benefitTasksUnlimited: "Unlimited tasks",
        benefitNotes: "{n} notes per month",
        benefitNotesUnlimited: "Unlimited notes",
        benefitUpload: "Files up to {mb} MB",
        // --- Plan comparison matrix -------------------------------
        // A feature is a ROW and a tier is a COLUMN, so the reader can
        // answer "what does Pro give me that Core doesn't?" by reading
        // across. That question is unanswerable from five separate
        // cards, which is why these are short values rather than whole
        // sentences — a cell has one column's width, and five sentences
        // side by side compare nothing.
        creditsPacksHeading: "Need more credits?",
        creditsPacksBlurb:
            "Buy a one-off pack. Your monthly credits are used first, and bought credits never expire.",
        creditsPackBuy: "Buy {n} credits",
        creditsPacksUnavailable: "Credit packs aren't available on your plan.",
        matrixHeading: "Compare every plan",
        matrixSub: "Every limit and capability, side by side.",
        matrixScrollHint: "Scroll sideways to see every plan.",
        // Read aloud in place of the tick/cross icons. A screen
        // reader on a row of bare glyphs learns nothing, and this
        // table is the whole page — so these are strings, not the
        // hardcoded English an icon label usually gets away with.
        matrixIncluded: "Included",
        matrixNotIncluded: "Not included",
        matrixFeature: "Feature",
        matrixUnlimited: "Unlimited",
        matrixForever: "Forever",
        matrixMb: "{mb} MB",
        matrixGroupAi: "Genos AI",
        matrixGroupReach: "What Genos can reach",
        matrixGroupWorkspace: "Your workspace",
        matrixRowCredits: "AI credits per month",
        matrixRowAsks: "AI asks per day",
        matrixRowAgency: "What Genos does",
        matrixRowDepth: "How deeply it thinks",
        matrixRowMemory: "What it draws on",
        matrixRowGenosHistory: "Genos conversation history",
        matrixRowPremiumModels: "Premium AI models",
        matrixRowMcp: "Connect AI apps",
        matrixGroupMcp: "Connected AI apps (MCP)",
        matrixGroupAutomation: "Automation",
        matrixRowMcpApps: "New connected AI apps",
        matrixRowMcpKeys: "New API keys for AI apps",
        matrixHintMcpNewOnly: "Per person; existing ones keep working",
        matrixRowMcpPerMin: "Calls per minute",
        matrixHintMcpPerMin: "For each key or connected app",
        matrixRowMcpPerDay: "Calls per day",
        matrixHintMcpPerDay: "Per person, across all keys and apps",
        matrixRowMcpBulk: "Tasks per bulk update",
        matrixRowMcpPlan: "Tasks created per batch",
        matrixRowMcpPage: "Results per list page",
        matrixRowMcpSearch: "Search from an AI app",
        matrixMcpSearchCredits: "Uses AI credits",
        matrixRowWebhooks: "Webhook endpoints",
        matrixRowSchedules: "Scheduled reports",
        matrixHintPerTeam: "Per team",
        matrixHintPerPerson: "Per person",
        matrixRowRepeats: "Repeating tasks at a time",
        matrixHintPerProject: "Per project",
        matrixCustom: "Custom",
        matrixRowHistory: "Message history",
        matrixRowTasks: "Tasks per month",
        matrixRowNotes: "Notes per month",
        matrixRowHuddleStart: "Start a huddle",
        matrixRowHuddleMinutes: "Huddle minutes per month",
        matrixHintHuddleMinutes:
            "In huddles you start, for everyone in them. Joining is on every plan",
        matrixHintHuddleJoin: "Joining is on every plan",
        matrixRowUpload: "File upload size",
        matrixRowFileStorage: "Total file storage",
        matrixRowHtmlPages: "HTML pages",
        matrixRowHtmlSize: "HTML page size",
        matrixRowHtmlStorage: "HTML page storage",
        matrixHintHtmlStorage: "Per person; counts every kept version",
        matrixRowHtmlSaves: "HTML page saves per hour",
        matrixKb: "{kb} KB",
        matrixGb: "{gb} GB",
        // Short forms: inside a group already headed "What Genos can
        // reach", the word "integration" is noise in every row.
        matrixRowWeb: "Web search",
        matrixRowCalendar: "Google Calendar",
        matrixRowGithub: "GitHub",
        matrixAgencyRead: "Answers questions",
        matrixAgencyAct: "Takes actions",
        matrixAgencyOrganize: "Organizes whole plans",
        matrixDepthQuick: "Quick",
        matrixDepthThorough: "Thorough",
        matrixDepthDeep: "Deep",
        matrixDepthAdaptive: "Deep, auto-tuned",
        matrixMemoryNone: "This conversation",
        matrixMemoryOwn: "Your history",
        matrixMemoryTeam: "Your team's knowledge",
    },
    appearance: {
        heading: "Appearance",
        description:
            'Choose how the app looks. "System" follows your OS theme and updates automatically when it changes.',
        themeLabel: "Theme",
        themeHelper: "Applies immediately and persists across sessions.",
        themeLight: "Light",
        themeDark: "Dark",
        themeSystem: "System",
        colorThemeLabel: "Color theme",
        colorThemeHelper: "Changes the accent color across the whole app.",
        densityLabel: "Density",
        densityHelper: "Row height in lists and tables. Applies immediately.",
        densityCompact: "Compact",
        densityDefault: "Default",
        densityComfortable: "Comfortable",
        colorThemes: {
            purple: "Purple",
            blue: "Blue",
            teal: "Teal",
            emerald: "Emerald",
            amber: "Amber",
            rose: "Rose",
            slate: "Slate",
        },
    },
    messageLayout: {
        heading: "Message layout",
        description:
            "Bubble: flexible-width balloons aligned by author (current). Compact: full-width squared rows with author on the left (Slack-style).",
        styleLabel: "Style",
        styleHelper: "Applies immediately to chat, threads, and task comments.",
        styleBubble: "Bubble",
        styleCompact: "Compact",
    },
    sidebar: {
        heading: "Sidebar",
        description:
            "Choose which entries appear in the left sidebar. Genos is always shown. Syncs across your devices.",
        items: {
            inbox: "Inbox",
            chats: "Chats",
            tasks: "Tasks",
            notes: "Notes",
            todo: "To-Do",
        },
    },
    quickReactions: {
        heading: "Quick reactions",
        description:
            "The three one-click emoji offered when you hover a chat message, thread reply, or task comment.",
        label: "Emoji",
        helper: "Click a slot to change it. Team custom emoji can be used too.",
        slotTooltip: "Change this emoji",
        reset: "Reset",
    },
    messageActions: {
        heading: "Message actions",
        description:
            "Actions to keep on the hover toolbar of chat messages, thread replies and task comments instead of behind the … menu.",
        limit: "Pick up to {max}. The rest stay in the … menu.",
        flagHint: "A message to read again later, to remember what it says.",
        addToTodoHint: "A message that needs you to do something.",
        // Under the actions a task comment does not offer (it has no thread, and its own Edit
        // button), so a pin on them does nothing there (MIP-1446).
        notOnComments: "Not shown on task comments.",
        reset: "Reset",
    },
    quickAddRequiredFields: {
        heading: "Quick task creation",
        description:
            "How the inline quick-add row in the task table handles your project's required fields.",
        toggleLabel: "Require the project's required fields",
        toggleHelper:
            "Off by default, so a quick task needs only a title — the same as adding a sub-task. Turn this on to apply the project's creation rules to quick-add too. Configured default values are filled in either way, and the full create form always requires them.",
    },
    doubleClickTodo: {
        heading: "Double-click action",
        description: "Choose what happens when you double-click a message bubble.",
        toggleLabel: "Add message to To-Do on double-click",
        toggleHelper:
            "Turn this off to use double-click for selecting text instead. Applies to chat messages, thread messages, and task comments.",
    },
    spotlight: {
        heading: "Genos answers",
        description:
            "Genos search always looks through your chats, tasks, and notes. The switches below control whether Genos can write AI answers and browse the web.",
        aiAnswersLabel: "AI answers",
        aiAnswersHelper:
            "Lets the “Ask” button send your question to Genos. When off, Genos shows search results only.",
        webSearchLabel: "Web search",
        webSearchHelper:
            "Allow the agent to browse the web when answering. Requires AI answers to be on.",
    },
    // "What Genos remembers" — a sub-view of the Genos settings.
    //
    // Genos keeps no separate store of "memories". What it draws on is what
    // is listed here: the person's own conversations (earlier turns of the
    // current one, a rolling summary of older turns, and recall of past
    // conversations), their answers that teammates may see as anonymous
    // "Previous answer" cards, and the two settings it reads. The copy says
    // that plainly and avoids "memory" as a feature name for the same reason.
    genosMemory: {
        // The entry card shown in the Genos settings.
        entryHeading: "What Genos remembers",
        entryDescription:
            "See what Genos draws on when it answers you, delete your conversations, and choose what's shared with your team.",
        entryOpen: "Open",
        appsHeading: "Connected AI apps",
        appsDescription:
            "Claude and other apps that work in Genos as you. Change what they may do, or disconnect them.",
        appsOpen: "Open",
        // Back to the Genos settings from the sub-view.
        backToSettings: "Genos settings",
        title: "What Genos remembers",
        intro: "Genos doesn't keep a separate store of “memories”. Below is what it draws on when it answers you, plus a private record it keeps of your activity. You can see each one here and delete what you don't want kept.",
        conversations: {
            heading: "Your Genos conversations",
            description:
                "Genos reads the earlier turns of the conversation you're in, plus a short summary of turns older than that. It can also look back through your past conversations when a question needs it. All of this is built from questions you asked Genos, and deleting a conversation removes it all.",
            listNote: "This list shows your most recent conversations.",
            loading: "Loading conversations…",
            empty: "You have no Genos conversations in this team.",
            // The list request failed. Deliberately not `empty`: this page
            // must never tell someone they have no conversations because of
            // an outage.
            loadFailed: "Couldn't load your conversations.",
            deleteTooltip: "Delete this conversation",
            deleteAria: "Delete conversation: {question}",
            deleteTitle: "Delete this conversation?",
            deleteBody:
                "This permanently deletes the conversation and everything Genos remembers from it. This can't be undone.",
            deleteConfirm: "Delete conversation",
            deleteAll: "Delete all conversations",
            deleteAllTitle: "Delete all your Genos conversations?",
            deleteAllBody:
                "This permanently deletes every Genos conversation you have in this team, including ones started from a thread or a note and older ones this list doesn't show, along with everything Genos remembers from them. Your conversations in other teams are not affected. This can't be undone.",
            deleteAllAck: "I understand this can't be undone",
            deleteAllConfirm: "Delete everything",
            deletedAll: "All your Genos conversations in this team were deleted.",
            // The server refuses (and deletes nothing) while a conversation
            // is still answering.
            inFlight: "A conversation is still answering. Wait for it to finish, then try again.",
            failed: "Couldn't delete. Please try again.",
        },
        shared: {
            heading: "Answers shared with your team",
            switchLabel: "Let my answers help teammates",
            switchHelper:
                "When on, a completed first-turn answer may show to teammates as an anonymous “Previous answer” if they could see all of its sources. This applies in all your teams.",
            toggleFailed: "Couldn't change this setting. Please try again.",
            offTitle: "Stop sharing your answers?",
            offBody:
                "Your existing answers will be removed from your teams right away, and new ones won't be shared. The conversations themselves stay. If you turn sharing back on later, your recent answers are shared again shortly afterward. Answers you stopped sharing one by one stay stopped.",
            offConfirm: "Turn off sharing",
            loading: "Loading shared answers…",
            loadFailed: "Couldn't load your shared answers.",
            empty: "None of your answers are shared with teammates right now.",
            emptyOff: "Sharing is off, so none of your answers are shared.",
            // `audience_size` counts the person themself, so 1 means nobody
            // else; anything higher is "N people, including you".
            audienceOnlyYou: "Only you can see this",
            audienceMany: "Visible to {count} people, including you",
            stop: "Stop sharing this answer",
            stopTitle: "Stop sharing this answer?",
            stopBody:
                "Teammates will no longer see it as a “Previous answer”. The conversation stays in your history, and this answer won't be shared again.",
            stopConfirm: "Stop sharing",
            stopFailed: "Couldn't stop sharing that answer. Please try again.",
            hasMore:
                "Showing your latest {count} shared answers. There are more than this list shows.",
        },
        mcpUse: {
            heading: "What Genos notes about your work",
            switchLabel: "Note my activity",
            switchHelper:
                "Genos notes which tasks, notes and projects your connected AI apps open or change, and when you add or remove a task collaborator or dependency, edit or delete a to-do, or share a note (never their text). Only you can see it, and it is kept 180 days. Turn it off and everything noted is deleted, with your daily summaries and importance settings.",
            toggleFailed: "Couldn't change this setting. Please try again.",
            loadFailed: "Couldn't load this setting.",
            offTitle: "Stop noticing and delete what was noted?",
            offBody:
                "Everything Genos has noted about which items your AI apps opened or changed, and about the collaborators, dependencies, to-dos and note shares you changed, is deleted now, and nothing new is noted. Your daily summaries and your importance settings (the tasks you marked and the levels you set) are deleted too, in all your teams, and do not come back. Your tasks, notes and messages are not affected. If you turn this on again, it starts fresh.",
            offConfirm: "Turn off and delete",
        },
        control: {
            stored: {
                heading: "What Genos has stored",
                description:
                    "What Genos has saved about your activity, across all your teams. It's counts and dates, never text you wrote, and only you can see it.",
                recordingOn: "Recording is on: Genos keeps adding to this.",
                recordingOff:
                    "Recording is off: nothing new is saved. You can turn it on with “Note my activity” above.",
                loading: "Loading what Genos has stored…",
                loadFailed: "Couldn't load this. Please try again.",
                empty: "Nothing is stored.",
                activityLabel: "Activity record",
                activityValue:
                    "Entries: {count} (from your AI apps: {aiApp}; your own changes: {own}). Since {from}. Kept {days} days.",
                summariesLabel: "Daily summaries",
                summariesValue:
                    "Saved: {rows}. Tasks covered: {items}. Since {from}. Kept {days} days.",
                importanceLabel: "Importance settings",
                importanceValue: "Tasks you marked: {marks}. Signals you changed: {tuned}.",
            },
            noticed: {
                heading: "What Genos noticed",
                description:
                    "The tasks Genos thinks matter most to you right now, and why. It's worked out from your activity and never changes a task.",
                show: "Show what Genos noticed",
                hide: "Hide",
                recordingOff:
                    "Recording is off, so Genos isn't noticing anything. Turn on “Note my activity” above to see this.",
                loading: "Working out what stands out…",
                loadFailed: "Couldn't load this. Please try again.",
                empty: "Nothing stands out yet.",
                thin: "Genos has only a little history so far, so this is a rough guess.",
                notImportant: "Not important",
                notImportantAria: "Mark as not important: {task}",
                markedNote: "Marked not important. Genos won't offer it again.",
                undo: "Undo",
                undoAria: "Undo: {task}",
                priorityIsRight: "Priority is right",
                priorityIsRightAria: "Priority is right for: {task}",
                suggestionKeptNote: "Noted. Genos won't ask about this priority again.",
                markFailed: "Couldn't save that. Please try again.",
                markGone: "You can't open that task any more, so it can't be marked.",
                markRecordingOff:
                    "Recording is off, so this can't be saved. Turn it on above first.",
                stale: "The list is out of date after your changes.",
                refresh: "Refresh the list",
                suggestionsHeading: "Suggestions",
                suggestionsNote:
                    "These are only suggestions. Genos never changes a task by itself.",
                raise: "Busy this week, but its priority is {priority}. Raise it?",
                review: "Its priority is {priority}, but nothing has happened on it in the last 7 days. Still that important?",
                marksHeading: "Tasks you marked",
                clear: "Clear",
                clearAria: "Clear the mark on {task}",
            },
            why: {
                others: "From others: {count}",
                mine: "Your own: {count}",
                chat: "Chat: {count}",
                notes: "Notes: {count}",
                prs: "Pull requests: {count}",
                days: "Active on {days} of the last 7 days",
                rising: "Heating up",
                cooling: "Cooling down",
                people: "People involved: {count}",
            },
            markNames: {
                not_important: "Not important",
                priority_is_right: "Priority is right",
                on_it: "On it",
            },
            signals: {
                others: {
                    name: "Other people",
                    means: "What other people do on it: comments, changes, reactions.",
                },
                mine: {
                    name: "You",
                    means: "What you do on it: your changes and comments.",
                },
                chat: {
                    name: "Chat",
                    means: "Messages in the chat thread linked to it.",
                },
                notes: {
                    name: "Notes",
                    means: "Edits of its notes.",
                },
                prs: {
                    name: "Pull requests",
                    means: "Pull-request events on it.",
                },
                spread: {
                    name: "Busy days",
                    means: "How many of the last seven days it was busy on.",
                },
                trend: {
                    name: "Heating up or cooling down",
                    means: "Whether it is heating up or cooling down.",
                },
                hints: {
                    name: "Due date, priority, Blocked",
                    means: "Its due date, priority and Blocked status (weak hints).",
                },
            },
            levels: {
                off: {
                    name: "Don't count",
                    means: "Genos ignores this signal.",
                },
                low: {
                    name: "Count less",
                    means: "This signal counts half as much.",
                },
                normal: {
                    name: "Normal",
                    means: "The default.",
                },
                high: {
                    name: "Count more",
                    means: "This signal counts twice as much.",
                },
            },
            tuning: {
                heading: "How Genos weighs things",
                description:
                    "Genos ranks your tasks using eight signals. Choose how much each one counts for you in this team. Changes apply to the next ranking.",
                levelAria: "How much “{signal}” counts",
                reset: "Reset to default",
                recordingOff:
                    "Recording is off, so these can't be changed. Turn on “Note my activity” above first.",
                failed: "Couldn't save that. Please try again.",
            },
            remove: {
                heading: "Delete what Genos stored",
                description:
                    "Each button deletes one kind of what Genos saved about you, in all your teams. You'll be asked to confirm first.",
                stays: "Never deleted by these buttons: your tasks, notes, chat, Genos conversations, Inbox, schedules and the recording switch.",
                deleted: "Deleted {count}.",
                nothing: "Nothing was stored, so nothing was deleted.",
                failed: "Couldn't delete. Please try again.",
                ack: "I understand this can't be undone",
                importance: {
                    button: "Delete importance settings",
                    title: "Delete your importance settings?",
                    body: "This deletes the tasks you marked and the levels you set for each signal, in all your teams. Genos goes back to its default ranking. Your daily summaries and activity record stay. This can't be undone.",
                    confirm: "Delete importance settings",
                },
                summaries: {
                    button: "Delete daily summaries",
                    title: "Delete your daily summaries?",
                    body: "This deletes the saved daily counts of how busy each task was, in all your teams. If recording is on, Genos does not rebuild any day up to and including today; it records again from tomorrow. Your marks, levels and activity record stay. This can't be undone.",
                    confirm: "Delete daily summaries",
                },
                events: {
                    button: "Delete activity record",
                    title: "Delete your activity record?",
                    body: "This deletes the record of which items your AI apps opened or changed, and of your own changes that nothing else saves, in all your teams. Your daily summaries, marks and levels stay. This can't be undone.",
                    confirm: "Delete activity record",
                },
                everything: {
                    button: "Delete everything",
                    title: "Delete everything Genos stored?",
                    body: "This deletes your importance settings, daily summaries and activity record, in all your teams. Recording stays as it is, on or off. Your tasks, notes, chat and Genos conversations are not affected. This can't be undone.",
                    confirm: "Delete everything",
                },
            },
        },
        settingsUsed: {
            heading: "Settings Genos uses",
            description: "Genos reads these two settings when it answers you.",
            timezoneLabel: "Time zone",
            // The agent reads `CustomUser.timezone`, which the browser
            // reports on every boot. The profile card's location is a
            // separate column the agent does NOT read, so this deliberately
            // points at the device, not at the profile.
            timezoneHelper:
                "Used to work out what “today” and “this week” mean for you. It's detected from your device and updated automatically; to change it, change the time zone on your device.",
            timezoneUnknown: "Not detected yet",
            languageLabel: "Answer language",
            languageHelper:
                "Your app language is sent with each question so Genos can reply in it.",
            changeLanguage: "Change language",
            languagePath: "You can change it in {settings} › {tab} › {section}.",
        },
    },
    // Genos Skills (MIP-2041): written instructions Genos can follow, kept as a note. The
    // management page lives only in Settings > Genos.
    genosSkills: {
        // The entry card shown in the Genos settings.
        entry: {
            heading: "Skills",
            description:
                "Write step-by-step instructions Genos can follow, edit them like a note, and choose whether your team can use them.",
            open: "Open",
            usage: "{used} of {limit} skills used",
            usageUnlimited: "{used} skills",
        },
        backToSettings: "Genos settings",
        title: "Skills",
        intro: "A skill is a note of instructions with a name. Write the steps once and keep them for yourself or share them with your team.",
        newDefaultTitle: "New skill",
        untitled: "Untitled skill",
        tabs: {
            label: "Skills",
            mine: "My skills",
            team: "Team skills",
            installed: "Installed",
            hub: "Genos Hub",
        },
        newSkill: "New skill",
        newBlank: "Blank skill",
        newTemplate: "From template",
        newFailed: "Couldn't create the skill. Please try again.",
        list: {
            loading: "Loading skills…",
            loadFailed: "Couldn't load your skills.",
            emptyMineTitle: "No skills yet",
            emptyMineBody: "Start from the template, or write your own from a blank page.",
            emptyTeamTitle: "No team skills yet",
            emptyTeamBody:
                "Skills that teammates share with the team appear here. Install one to use it. Share one of yours from its details.",
            emptyInstalledTitle: "No installed skills yet",
            emptyInstalledBody:
                "Skills you install from Team skills or the Genos Hub appear here, and you are told when the author publishes an update.",
            installedUpToDate: "Version {n} · up to date",
            installedBehind: "Version {from} · latest {to}",
            limitReached:
                "Your plan keeps up to {limit} skills and you have {used}. Delete one or upgrade to add more.",
            usage: "{used} of {limit} skills used",
            updated: "Updated {when}",
            by: "By {name}",
            private: "Private",
            team: "Team",
            specific: "Shared",
            notPublished: "Not published yet",
            version: "Version {n}",
            actionsAria: "Actions for {name}",
            edit: "Edit",
            view: "View",
            copy: "Copy to my skills",
            copied: "Copied to your skills.",
            copyFailed: "Couldn't copy the skill. Please try again.",
            report: "Report",
            moderated: {
                in_review: "Held for review",
                reported_hidden: "Hidden after reports",
                taken_down: "Taken down",
            },
            delete: "Delete",
        },
        fields: {
            title: "Title",
            slug: "Name to type",
            slugHelp: "The name after “/” that runs this skill.",
            slugPreview: "Runs as {command}",
            description: "Description",
            descriptionHelp: "One or two sentences shown in lists.",
            counter: "{count}/{max}",
            tags: "Tags",
            tagsHelp: "Up to {max} tags from your list.",
            tagsAdd: "Add a tag",
            tagsNone: "No tags yet.",
            tagsOwnerOnly: "Only the owner can change the tag list.",
            tagsLoadFailed: "Couldn't load the tag list.",
            manageTags: "Manage tags",
            tagsManageTitle: "Manage tags",
            tagsManageHint: "The tags you can put on your skills.",
            tagsNewPlaceholder: "New tag",
            tagsCreate: "Add",
            tagsRename: "Rename tag",
            tagsDelete: "Delete tag",
            tagsDeleteConfirm: "Delete",
            tagsDeleteHint:
                "A deleted tag leaves your skills. Readers keep seeing it on a version you already published until you publish again.",
            tagsClose: "Close",
            tagsEmptyList: "No tags yet. Add the first one below.",
            tagsNameRule: "Lower-case letters, digits and hyphens, up to {max} characters.",
            tagsInvalidName:
                "Use lower-case letters, digits and hyphens (up to {max} characters) in a name you don't have yet.",
            tagsSaveFailed: "Couldn't save the tag. Please try again.",
            tagsDeleteFailed: "Couldn't delete the tag. Please try again.",
            tagsColor: "Tag color",
            removeTag: "Remove tag {tag}",
            icon: "Icon",
            iconChoose: "Choose an emoji",
            iconClear: "Remove the icon",
            argumentHint: "Input hint",
            argumentHintHelp: "Shown after the name, for example [project] [week].",
            toolLevel: "What it may do",
            toolRead: "Read only",
            toolAct: "Read and propose changes",
            effort: "Effort",
            effortAuto: "My setting",
            effortLow: "Low",
            effortMedium: "Medium",
            effortHigh: "High",
            effortCostBase: "{label} · lowest cost",
            effortCost: "{label} · about {n}× Low",
            effortLocked: "{label} · not in your plan",
            effortHelp:
                "A higher level costs more credits per run. When your credits run low, the skill runs one level lower and tells you.",
            effortAutoHelp: "Runs at the level each person has chosen in Settings.",
            visibility: "Who can use it",
            visibilityPrivate: "Only me",
            visibilityTeam: "My team",
            visibilityTeamHelp:
                "Teammates can read and install the published version, and run it once installed. Choosing My team publishes the current text; after that, Save keeps your edits private until you press Publish changes.",
            visibilitySpecific: "Specific people",
            visibilitySpecificHelp: "Only the owner changes who this skill is shared with.",
            owner: "Owner",
            created: "Created",
            updated: "Updated",
            published: "Published",
            you: "You",
        },
        editor: {
            back: "Skills",
            details: "Details",
            save: "Save details",
            saving: "Saving…",
            saved: "Details saved.",
            saveDraft: "Save draft",
            savedDraft: "Draft saved. Only you can see it until you publish.",
            saveHint:
                "Saving keeps your changes private. Teammates use version {n} until you publish.",
            unpublishedChanges: "Unpublished changes",
            publish: "Publish to team",
            publishChanges: "Publish changes",
            publishing: "Publishing…",
            published: "Published version {n}.",
            upToDate: "The team already has this text.",
            publishFailed: "Couldn't publish. Please try again.",
            bodyHeading: "Instructions",
            bodyHint:
                "Write the steps like a note. The text you type after the name, and any @ or # you add, is the input.",
            discardTitle: "Discard unsaved changes?",
            discardBody: "The changes you made to the details will be lost.",
            discardConfirm: "Discard",
            readOnly: "You can read this skill. Copy it to your skills to change it.",
            loadFailed: "Couldn't open this skill.",
            saveFailed: "Couldn't save the details. Please try again.",
            unsavedBody: "The instructions save by themselves. The details need Save.",
            bodyAria: "Skill instructions",
        },
        // Sharing a skill with chosen people, groups and projects (MIP-2212).
        shares: {
            label: "Shared with",
            nobody: "Nobody chosen yet.",
            addPerson: "Add a person",
            addGroup: "Add a group, chat or project",
            noGroups: "No more groups to add",
            everyone: "Everyone on the team is added",
            kindUser: "Person",
            kindMentionGroup: "Mention group",
            kindGroupChat: "Group chat",
            kindProject: "Project",
            peopleNow: "{count} people now",
            unavailable: "A chat or project you can no longer see",
            remove: "Remove {name}",
            problemEmpty: "Choose at least one person or group, or pick Only me.",
            help: "Groups stay linked: people who join one can use the skill, and people who leave lose it. Everyone must be on your team. Save to apply.",
            max: "A skill can be shared with up to {max} people and groups.",
        },

        // Sharing with the team (MIP-2043): who edits a team skill, hiding one from the team, and
        // where a copy came from.
        team: {
            roleEditor: "Editor",
            hiddenChip: "Hidden from team",
            hide: "Hide from team",
            show: "Show to team",
            hiddenToast: "Hidden from your team.",
            shownToast: "Shown to your team again.",
            hideFailed: "Couldn't change this. Please try again.",
            hiddenByOwner:
                "The team owner hid this skill. Your team can't see or run it until they show it again.",
            hiddenByYou:
                "You hid this skill from your team. Teammates can't see or run it until you show it again.",
            editorNote:
                "You edit this skill as an editor: you can change the text and details and publish versions. The owner decides its name, who can use it, and whether it is deleted.",
            copiedFrom: "Copied from “{title}” by {name} (version {n}).",
            copiedFromNoName: "Copied from “{title}” (version {n}).",
            copiedFromGone: "Copied from a skill you can no longer see.",
            makePrivateTitle: "Make this skill private?",
            makePrivateBody:
                "Your team stops seeing and running it right away. Copies teammates already made stay theirs, and the editors you invited keep their access.",
            makePrivateConfirm: "Make private",
            ownerOnly: "Only the owner can change this.",
            editors: "Editors",
            editorsHelp:
                "Editors can change the text and details and publish versions. They can't rename, share or delete the skill.",
            editorsNone: "No editors yet.",
            editorsAdd: "Add an editor",
            editorsChoose: "Choose a teammate",
            editorsEveryone: "Everyone on your team is already an editor.",
            editorRemove: "Remove {name}",
            editorLeave: "Stop editing this skill",
            editorsFailed: "Couldn't change the editors. Please try again.",
            editorLeft: "You no longer edit this skill.",
        },
        hub: {
            searchLabel: "Search the Hub",
            searchPlaceholder: "Search skills",
            sortLabel: "Sort by",
            sort: {
                stars: "Most starred",
                recent: "Recently published",
                uses: "Most used",
            },
            tagsLabel: "Filter by tag",
            loading: "Loading the Hub…",
            loadFailed: "Couldn't load the Hub.",
            emptyTitle: "No public skills yet",
            emptyBody:
                "Skills that people publish appear here. Publish one of yours from its details.",
            emptyFilteredTitle: "No skills match",
            emptyFilteredBody: "Try other words, or clear the tag.",
            showMore: "Show more",
            official: "Genos",
            byHandle: "By @{handle}",
            uses: "Used by {n} (30 days)",
            copies: "Copies: {n}",
            published: "Published {when}",
            version: "Version {n}",
            proposesChanges: "Proposes changes",
            starAria: "Star {name}",
            unstarAria: "Remove your star from {name}",
            starFailed: "Couldn't change the star. Please try again.",
            install: "Install",
            uninstall: "Uninstall",
            installed: "Installed",
            installedToast: "Installed. It is under Installed in your skills.",
            uninstalledToast: "Uninstalled.",
            installFailed: "Couldn't install. Please try again.",
            uninstallFailed: "Couldn't uninstall. Please try again.",
            starsOwn: "Stars: {n}",
            unpublished: "No longer public.",
            unpublishFailed: "Couldn't make it private. Please try again.",
            copiedFromAuthor: "Copied from “{title}” by @{handle} (version {n}).",
            field: {
                label: "Genos Hub",
                public: "Public",
                publish: "Publish to the Hub…",
                unpublish: "Stop sharing publicly",
                publishHelp:
                    "Anyone signed in to Genos can read, run and copy a public skill. You choose when.",
                publicHelp:
                    "Everyone signed in to Genos can read, run and copy this skill. They get the version you publish, never your draft.",
                unpublishTitle: "Stop sharing this skill publicly?",
                unpublishBody:
                    "It leaves the Hub and stops being readable by others right away. Copies people already made stay theirs.",
                unpublishConfirm: "Make private",
            },
            publish: {
                server: {
                    planOk: "Core plan or above",
                    planNeeded: "Publishing needs the Core plan",
                    emailOk: "Email verified",
                    emailNeeded: "Verify your email",
                    ageOk: "Account at least {days} days old",
                    ageNeeded: "Your account must be {days} days old",
                    handleOk: "Public handle chosen",
                    handleNeeded: "Choose a public handle",
                    detailsOk:
                        "Title, description, a tag, and no chips, images or workspace links",
                    privateOk: "No secrets, emails, phone numbers or teammates' names",
                    scanOk: "The automatic safety check found nothing to look at",
                    scanHeld:
                        "The automatic safety check flagged the text: a Genos operator will look at it before it is listed",
                    planProblem: "Publishing needs the Core plan or above.",
                    emailProblem: "Verify your email before you publish.",
                    ageProblem: "Your account must be at least {days} days old to publish.",
                    termsProblem: "Confirm the content terms and the license before you publish.",
                    handleProblem: "Choose a public handle.",
                    addTitle: "Add a title.",
                    addDescription: "Add a description.",
                    addTag: "Add at least one tag.",
                    emptyText: "The skill text is empty.",
                    noChips: "A public skill cannot contain @ and # chips. Remove them.",
                    noMedia: "A public skill cannot contain images and attachments. Remove them.",
                    noLinks:
                        "A public skill cannot contain links into your workspace. Remove them.",
                    secret: "The text looks like it contains a secret (a key, a token or a password).",
                    emailAddress:
                        "The text contains an email address. Remove it before it is public.",
                    phoneNumber:
                        "The text contains a phone number. Remove it before it is public.",
                    teammate: "The text names a person from your team. Remove the name.",
                    dayLimit: "You can publish {count} times a day. Try again tomorrow.",
                    publicLimit: "You can have {count} public skills. Make one private first.",
                },
                title: "Publish to the Genos Hub",
                body: "Everyone signed in to Genos will be able to read, run and copy this skill. Check the list, then confirm.",
                confirm: "Publish",
                checking: "Checking the skill…",
                checkFailed: "Couldn't check the skill. Please try again.",
                checklist: "Publish checklist",
                passed: "Done",
                notYet: "Not yet",
                handleLabel: "Your public handle",
                handleHelp:
                    "Shown as the author. 3 to 30 lower-case letters, digits and hyphens. You can't change it later.",
                handleProblem: {
                    short: "At least 3 characters.",
                    long: "At most 30 characters.",
                    shape: "Use lower-case letters, digits and single hyphens.",
                },
                displayNameLabel: "Display name (optional)",
                terms: "I wrote this skill or may share it, and I agree to the terms for published skills ({link}).",
                termsLink: "Terms, Article 6",
                done: "Published to the Hub.",
                failed: "Couldn't publish the skill.",
            },
        },
        versions: {
            heading: "Versions",
            empty: "Nothing has been published yet.",
            row: "Version {n}",
            loading: "Loading versions…",
            failed: "Couldn't load the versions.",
        },
        delete: {
            button: "Delete skill",
            title: "Delete this skill?",
            body: "The skill and its instructions are deleted for good, for you and for your team.",
            confirm: "Delete skill",
            failed: "Couldn't delete the skill. Please try again.",
        },
        report: {
            action: "Report",
            title: "Report this skill",
            body: "Tell us what is wrong. An operator looks at every report, and three reports from different people hide a skill until then.",
            reasonLabel: "What is wrong?",
            reasons: {
                harmful: "It is harmful or tries to misuse my data",
                spam: "Spam",
                copyright: "Copyright",
                personal_data: "It contains personal data",
                offensive: "Offensive",
                other: "Something else",
            },
            noteLabel: "Anything else we should know? (optional)",
            send: "Send report",
            sent: "Thank you. We will look at it.",
            failed: "Couldn't send the report. Please try again.",
            limit: "You have sent as many reports as you can today. Try again tomorrow.",
        },
        // "Update available" for an installed public skill (MIP-2192).
        updateDiff: {
            title: "Update available",
            loading: "Loading the changes…",
            loadFailed: "Couldn't load the changes. Please try again.",
            upToDate: "You already have the latest version.",
            versions: "From version {from} to version {to}",
            versionShort: "Version {n}",
            changelogsLabel: "What the author says changed",
            noChangelog: "No note from the author.",
            changesLabel: "Changed details",
            none: "none",
            language: "Language",
            becomes: "becomes",
            toolRaisedTitle: "This version can now propose changes",
            toolRaised:
                "Earlier versions could only read. This one may suggest creating tasks, notes or to-do items for you. Each suggestion still needs your approval.",
            needsConfirmation: "You will be asked to confirm before this version runs.",
            diffLabel: "Changes to the text",
            diffEmpty: "The text did not change.",
            truncated: "The changes are too long to show in full. Only the first part is shown.",
            moved: "The author published another version while you were reading. The changes below are the latest.",
            updateFailed: "Couldn't update the skill. Please try again.",
            update: "Update to version {n}",
            updateGeneric: "Update",
            keep: "Keep version {n}",
            close: "Close",
            updated: "Updated to version {n}.",
        },
        // A copy of a skill an operator took down as harmful (MIP-2192): fixed wording, nothing
        // the operator wrote.
        sourceHarmful: {
            chip: "Copied from a removed skill",
            warning: "The skill this was copied from was removed by Genos as harmful.",
        },
        moderation: {
            title: {
                in_review: "This skill is held for review. Nobody else can read or run it yet.",
                reported_hidden:
                    "This skill was hidden after reports. Nobody else can read or run it until an operator has looked.",
                taken_down: "This skill was taken down. Nobody else can read or run it.",
            },
            reason: "Reason: {reason}",
            firstReview:
                "Thanks! New public skills get a short review before they're listed in Genos Hub. We'll list it once it's checked; nothing for you to do.",
        },
        problems: {
            titleEmpty: "A title is required.",
            slugEmpty: "Give it a name to type after “/”.",
            slugLength: "The name must be {min} to {max} characters.",
            slugChars:
                "Use lower-case letters, digits and single hyphens, for example weekly-update.",
            slugReserved: "“{slug}” is reserved. Choose another name.",
            slugTaken: "You already have a skill with this name.",
            tagChars: "A tag uses lower-case letters, digits and hyphens, up to {max} characters.",
            tagsMax: "At most {max} tags.",
            limit: "Your plan keeps up to {limit} skills and you have {used}.",
        },
        // The body of a skill made from the template. Section words are the person's language.
        template: {
            youGet: "You get: the result, in one sentence.",
            input: "Input",
            inputHint:
                "What it uses from the text after the name, and the default when none is given.",
            steps: "Steps",
            stepsHint: "What to read or do, naming the Genos tool when it matters.",
            output: "Output",
            outputHint: "What it leaves: an answer, a note, or tasks you approve.",
            never: "Never",
            neverHint: "What it must not do.",
        },
    },
    llmModel: {
        heading: "AI model",
        description:
            "Choose which LLM Genos uses to answer you. Each model has a separate daily quota that resets at UTC midnight.",
        providerLabel: "Provider",
        providerHelper: "Pick the AI service that should answer your asks.",
        modelLabel: "Model",
        modelHelper: "Models on the selected provider.",
        providerGemini: "Google Gemini",
        providerClaude: "Anthropic Claude",
        providerOpenai: "OpenAI GPT",
        // Shown beside a provider that is temporarily held back in
        // the picker (see HELD_BACK_PROVIDERS in SettingsModal).
        providerComingSoon: "Available soon",
        usageHeading: "Today's usage",
        usageUnlimited: "Unlimited",
        // Aggregate counters shown above per-model rows.
        llmAskLabel: "LLM asks",
        webSearchLabel: "Web searches",
        // Tier badge labels — Free / Pro / Max.
        tierFree: "Free",
        tierCore: "Core",
        tierPro: "Pro",
        tierMax: "Max",
        tierEnterprise: "Enterprise",
        upgradeNote: "Upgrade for higher daily limits on every model.",
        // --- Monthly AI credits (rendered when the backend serves a
        // `credits` block, i.e. credits are the authoritative limit).
        // These REPLACE the daily rows above rather than joining them:
        // showing both would present two limits when only one applies.
        // Always "AI credits", never a bare "credits" — on its own the
        // word raises the question it should answer (credits for what?).
        creditsHeading: "AI credits",
        creditsDescription:
            "Your monthly AI credits. Simple questions use fewer credits; deeper work uses more.",
        creditsRemaining: "{balance} of {limit} AI credits left",
        creditsUnlimited: "Unlimited AI credits on your plan.",
        creditsResets: "Resets {when}",
        creditsResetsToday: "Resets today",
        creditsResetsTomorrow: "Resets tomorrow",
        creditsResetsInDays: "Resets in {days} days",
        creditsWhenToday: "today",
        creditsWhenTomorrow: "tomorrow",
        creditsWhenInDays: "in {days} days",
        // Two distinct states, because the server now treats them
        // differently. Below one request's maximum you can still ask —
        // the run just stops partway if it turns out to be expensive.
        // At zero you cannot ask at all.
        // Shown under the meter when the user holds one-off credits.
        // Separate from the allowance because only one of the two
        // resets, and a single figure would imply both do.
        creditsPurchased: "+{n} bought credits — these don't expire",
        creditsMcpSearch: "{n} used this month on AI searches from connected apps",
        creditsLowWarning:
            "Running low — a long request may stop partway. Your AI credits reset {when}.",
        creditsEmptyWarning:
            "You're out of AI credits. They reset {when}, or upgrade your plan to keep going.",
        creditsUpgradeNote: "Upgrade for more AI credits each month.",
        noModelsConfigured: "No models are configured for your account.",
        // Effort levels (rendered when the backend serves `efforts`).
        // The user picks Low/Medium/High instead of a model; the notes
        // are the "diff of effort" they read to choose.
        effortLabel: "Effort",
        effortHelper: "How hard the AI works on each answer.",
        effortLow: "Low",
        effortMedium: "Medium",
        effortHigh: "High",
        effortLowNote: "Fastest — quick answers for simple questions.",
        effortMediumNote: "Balanced speed and quality — right for most questions.",
        effortHighNote: "Takes longer — deepest reasoning for complex questions.",
        // Rungs above the tier's ceiling render disabled with this hint
        // (the server would clamp them anyway — see max_effort).
        effortLockedHint: "Upgrade to unlock",
    },
    contentLength: {
        heading: "How much Genos writes",
        description:
            "How long the tasks, milestones, notes and plans Genos writes for you are. Chat answers stay concise at every level.",
        shortLabel: "Short",
        shortHelper: "Lean task and note bodies.",
        standardLabel: "Standard",
        standardHelper: "The usual length, as it is today.",
        longLabel: "Long",
        longHelper: "Fuller bodies and plans.",
        saveFailed: "Couldn't save how much Genos writes. Your setting was not changed.",
        loadFailed: "Couldn't load this setting",
    },
    privacy: {
        heading: "Privacy & analytics",
        description:
            "Helps us understand which features get used so we can focus on the right things.",
        shareLabel: "Share usage data",
        shareHelper:
            "Off until you accept. When on, sends your user ID, team ID and role, the pages you visit and a few actions (creating a task or note, sending a message, asking Genos, answering an AI agent's question, connecting an AI app), linked to your account. Nothing you write is sent. Turn off to stop sending and to delete what analytics stored in this browser.",
    },
    autoCloseOnPrMerge: {
        heading: "Auto-close on PR merge",
        description:
            "When a GitHub PR is merged, automatically close the task whose ID is in the PR's head branch name (e.g. branch `feature/GEN-42-foo` closes task GEN-42). Only fires for tasks you are assigned to. If the task has several PRs, it closes once the last open one merges.",
        toggleLabel: "Close my tasks when their PR merges",
        toggleHelper:
            "Disabled by default. Branch must follow the convention `…<TASK-ID>…` for the match to fire.",
    },
    autoSyncCalendar: {
        heading: "Auto-sync to Google Calendar",
        description:
            "Automatically add tasks with due dates to your Google Calendar as all-day events. One-way: deleting an event on Google won't affect your tasks.",
        toggleLabel: "Auto-sync task due dates",
        toggleHelper:
            "Off by default. Only tasks assigned to you sync. Past-due tasks are skipped on backfill.",
        connectPrompt: "Connect Google Calendar in Integrations to enable this.",
        grantPrompt: "Calendar access hasn't been granted yet — grant it to enable auto-sync.",
        grantButton: "Grant Calendar access",
        reconnectPrompt:
            "Your Google Calendar connection expired — reconnect to keep auto-sync working.",
        reconnectButton: "Reconnect Google Calendar",
        backfillButton: "Sync existing tasks now",
        backfillRunning: "Syncing…",
        backfillSuccess: "Synced {total} task(s) ({created} new, {patched} updated).",
        backfillSuccessWithCleared:
            "Synced {total} task(s) ({created} new, {patched} updated). Cleared {cleared} stale link(s) — events deleted on Google were NOT re-created.",
        backfillOnlyCleared:
            "Cleared {cleared} stale link(s) — events were deleted on Google. Per the never-re-create rule, no new events were posted.",
        backfillUpToDate: "Already up to date — no tasks needed syncing.",
        backfillFailed: "Backfill failed. Try again.",
    },
    taskSort: {
        heading: "Task sort",
        description:
            "Pick up to two sort keys for each surface. The primary key sorts first; the secondary key breaks ties. Applies immediately and persists across sessions.",
        sprintBoardLabel: "Board",
        sprintBoardHelper:
            "Cards within each column are sorted by these keys. Default leaves the order as the filter pipeline produced it.",
        tableLabel: "Task table",
        tableHelper:
            "Column-header clicks override the primary key (and toggle direction). The secondary key is preserved.",
        primaryLabel: "Primary",
        secondaryLabel: "Secondary",
        fieldNone: "None",
        directionAsc: "Ascending",
        directionDesc: "Descending",
    },
} as const;
