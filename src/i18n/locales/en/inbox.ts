export const inbox = {
    title: "Inbox",
    empty: "Your inbox is empty",
    types: {
        joinTeamRequest: "Join team request",
        newActivity: "New activity",
        newInboxItem: "New inbox item",
    },
    actions: {
        markRead: "Mark as read",
        markUnread: "Mark as unread",
        archive: "Archive",
    },
    header: {
        title: "Inbox",
        subtitle: "Stay on top of notifications",
    },
    // The Sync button in the header: fetch what arrived without a socket event to announce it
    // (a report a schedule filed, a reminder).
    sync: {
        label: "Sync inbox",
        upToDate: "Inbox is up to date",
        added: "{count, plural, one {# new item} other {# new items}}",
        failed: "Couldn't sync the inbox. Try again.",
    },
    // "Mark all as read" on the Activities tab, and the unread dot on a card (MIP-1627).
    markAll: {
        label: "Mark all as read",
        done: "{count, plural, one {# activity marked as read} other {# activities marked as read}}",
        failed: "Couldn't mark the activities as read. Try again.",
        toggleFailed: "Couldn't change the read status. Try again.",
        unread: "Unread",
    },
    tabs: {
        ariaLabel: "Inbox sections",
        agentWork: "Agent work",
        requests: "Requests",
        questionsWaiting:
            "{count, plural, one {# question waiting for your answer} other {# questions waiting for your answer}}",
        activities: "Activities",
    },
    requestTypes: {
        teamRequest: "Team request",
        projectRequest: "Project request",
        gmRequest: "Group chat request",
        noteAccessRequest: "Note access",
        ownershipClaim: "Ownership claim",
        agentQuestion: "Question",
        digest: "Genos digest",
        teamConnection: "Team connection",
        externalShare: "Shared with your team",
        messageReminder: "Reminder",
        todoReminder: "To-do reminder",
        genosReport: "Genos report",
        trialNotice: "Free trial",
        taskRepeat: "Repeating task",
        reportResult: "Your report",
        contentDeleted: "Deleted content",
    },
    // The join requests, said once in the reader's language. `{name}` is set bold
    // wherever the language puts it (MIP-2175).
    card: {
        joinTeam: "{name} wants to join the team",
        joinProject: "{name} wants to join the project",
        joinGm: "{name} wants to join the group chat",
        noteAccess: "{name} wants access to your note",
    },
    // The rich card of a typed report (item_body.version 2, MIP-1208). Section headings and
    // the lines in them come from the server; this is only the card's own chrome.
    report: {
        showMore: "Show {count} more",
        showLess: "Show less",
        emptyTitle: "All clear",
        emptyBody: "Nothing needs your attention right now.",
        daysLate: "{days}d late",
        statComments: "Comments",
        statItems: "Items",
        statUnchanged: "unchanged since your last report",
        statQuieted: "quieted by you",
        answersFor: "Answers for {task}",
        answerOnIt: "On it",
        answerNotImportant: "Not important",
        answerOnItNamed: "On it: {task}",
        answerNotImportantNamed: "Mark {task} as not important",
        answerOnItTip: "On it: quiet in reports for 7 days",
        answerNotImportantTip:
            "Not important: out of top items until you clear it. Back in reports if it changes.",
        answerQuietedOnIt: "Quiet for 7 days.",
        answerQuietedNotImportant: "Marked not important.",
        answerUndo: "Undo",
        answerUndoNamed: "Undo the answer for {task}",
        answerRecordingOff: "Genos isn't noting your activity, so it can't remember this.",
        answerGone: "That task is gone.",
        answerFailed: "Couldn't save that. Try again.",
        answerUndoFailed: "Couldn't undo that. Try again.",
        statTidySame: "same work",
        statTidyStatus: "status",
        statTidyDates: "dates",
        statTidyQuiet: "quiet",
        statTidyNoPlace: "no place",
        tidyPair: "{task} and {other}",
        tidySameWork: "Likely the same work",
        tidyNotSame: "Not the same",
        tidyNotSameNamed: "Not the same: {task} and {other}",
        tidyNotSameTip: "Genos won't pair these two again. Neither task changes.",
        tidyNotSameDone: "Noted. Genos won't pair these two again.",
        tidyUndoNamed: 'Undo "Not the same" for {task} and {other}',
        tidyDeeper: "Look deeper (uses AI credits)",
        tidyDeeperCost: "About {from} to {to} AI credits",
        tidyDeeperBody:
            "Genos reads the tasks and suggests more fixes. It opens with the question written: nothing is spent until you send it, and nothing changes without your yes.",
        tidyDeeperOpen: "Open Genos",
        tidyDeeperCancel: "Not now",
        tidyFixSet: "Set {status}",
        tidyFixBack: "Back to {status}",
        tidyFixPut: "Put under {place}",
        tidyFixDoneStatus: "Set to {status}.",
        tidyFixDonePut: "Put under {place}.",
        tidyFixUndone: "Undone.",
        tidyFixUndoNamed: "Undo for {task}",
        tidyFixAskStatus: "This is {name}'s task. Set it to {status}?",
        tidyFixAskPut: "This is {name}'s task. Put it under {place}?",
        tidyFixCancel: "Cancel",
        tidyFixChanged: "Changed since this report. Nothing was done.",
        tidyFixUndoChanged: "It changed since. Nothing was undone.",
        tidyFixArchived: "The project is archived. Nothing was done.",
        tidyFixViewOnly: "You can only view this project. Nothing was done.",
        tidyFixMembers: "Only project members can change a milestone.",
        tidyReview: "Review",
        tidyReviewNamed: "Review: {task} and {other}",
        tidySameTitle: "Same work?",
        tidyKeep: "Keep",
        tidyReject: "Reject",
        tidyLinkChip: "Link",
        tidySwap: "Swap",
        tidyMarkSame: "Mark as the same",
        tidyLinkTwo: "Link the two",
        tidyComments: "Comments: {n}",
        tidySubTasks: "Sub-tasks: {n}",
        tidyMoveSubTasks: "Sub-tasks that move to {task}: {n}",
        tidyMoveWaiting: "Tasks that will wait for {task} instead: {n}",
        tidyMoveBlockers: "Tasks that {task} will also wait for: {n}",
        tidyMovePrs: "Pull requests also linked to {task}: {n}",
        tidyCommentBoth: "Both get a comment with a link.",
        tidyTheirs: "{task} is {name}'s task.",
        tidyLinkOtherProject:
            "They are in two projects and one has open sub-tasks, so they are only linked. Neither changes.",
        tidyLinkFinished:
            "{task} is finished and the other has open sub-tasks, so they are only linked. Neither changes.",
        tidyLinkLoop:
            "Moving them would leave a task waiting for its own parent, so they are only linked. Neither changes.",
        tidyFreed: "Tasks that will no longer wait for {task}: {n}",
        tidyLinkHidden:
            "Part of what would move is not open to you, so they are only linked. Neither changes.",
        tidySameReading: "Reading both tasks…",
        tidySameUnread: "Couldn't read the two tasks. Close this and try again.",
        tidyMarked: "Marked as the same. {task} is rejected.",
        tidyLinked: "Linked. Neither task changed.",
    },
    // What an AI-made item cost and its off switch (MIP-1227). The unit is the one Plan & usage
    // uses: "AI credits". The digest and a report each say what was turned off, in the member's
    // words; the server's own sentence is English-only and is not shown.
    aiUsage: {
        used: "AI credits used: {credits}",
        usedAtLeast: "AI credits used: at least {credits}",
        usedTiny: "AI credits used: less than 0.01",
        unmeasured: "Genos used AI for this. The amount wasn't measured.",
        noAiUsed: "No AI used",
        noAiNoCredits: "No AI used: you have no AI credits left this month",
        noAiMonthlyLimit: "No AI used: Genos AI has reached its monthly limit",
        deductedNone: "None deducted from your balance",
        deducted: "{credits} deducted from your balance",
        scheduleFallback: "This schedule",
        turnOff: "Turn this off",
        turnOffNamed: "Turn this off: {name}",
        turnBackOn: "Turn back on",
        turnBackOnNamed: "Turn back on: {name}",
        undo: "Undo",
        undoNamed: "Undo: turn {name} back on",
        offSchedule: "{name} is off. It won't run or use AI credits until you turn it back on.",
        offScheduleNoAi: "{name} is off. It won't run until you turn it back on.",
        alreadyOff: "{name} is already off.",
        restingOff: "{name} is turned off.",
        onAgain: "{name} is on again.",
        gone: "The schedule that made this report no longer exists, so there is nothing to turn off.",
        failed: "That didn't work. Try again in a moment.",
        planNeeded: "Turning this on needs the Core plan or higher.",
    },
    // A reminder that has come due (item_type 9). The card is written from
    // the reader's side — they asked for this, so it says so.
    messageReminder: {
        headline: "Reminder for this message",
        headlineFrom: "Reminder for {name}'s message",
        openMessage: "Open message",
        openInNamed: "Open in {chat}",
        // A reminder about a task comment (item_optionals.subject "task_comment", MIP-1444).
        // It is a message underneath, but nobody calls it that.
        headlineComment: "Reminder for this comment",
        headlineCommentFrom: "Reminder for {name}'s comment",
        openComment: "Open comment",
    },
    // The other kind of item_type 9, told apart by `item_optionals.kind`.
    // Same card, different subject: a to-do of the reader's own, quoted
    // under the same preview block.
    todoReminder: {
        headline: "Reminder for this to-do",
        openTodo: "Open to-do",
    },
    // A repeat paused itself, or its new tasks have no assignee (item type 0).
    taskRepeat: {
        pausedTitle: "A repeating task was paused",
        noAssigneeTitle: "A repeating task has no assignee",
        tooManyOpen:
            "“{title}” has 10 open tasks, so no new one was created. Close some of them, then resume it.",
        noTasks: "All tasks of “{title}” were deleted or moved, so there is nothing to copy.",
        plan: "Your plan does not include repeating tasks. “{title}” is kept and goes on when it does.",
        noAssignee:
            "The assignee of “{title}” left. New tasks have no assignee until you choose one.",
    },
    taskReminder: {
        headline: "Reminder for this task",
        headlineMilestone: "Reminder for this milestone",
        openTask: "Open task",
        openMilestone: "Open milestone",
    },
    crossTeam: {
        // Both of these are answered from the card, so the card is where
        // the consequence has to be stated. A connection request states it
        // in its own body (approving grants nothing), so only a share has
        // a footnote: accepting puts the item in your workspace and lets
        // you bring colleagues in afterwards.
        shareHint: "Accept to open it, then add your own people to it.",
        failed: "Couldn’t respond. Please try again.",
        // WHERE the thing you just accepted now is. Approving used to leave
        // no trace anywhere a person would look, which made a working
        // feature indistinguishable from a broken one.
        acceptedIn: {
            channel: "It’s in your chat list now.",
            project: "It’s in your project list now.",
            note_folder: "It’s in “Shared with me” now.",
        },
        // Fallback chip label when the offered object has no name to show.
        objectKinds: {
            channel: "Chat",
            project: "Project",
            note_folder: "Note folder",
        },
    },
    ownershipClaim: {
        // The card's body already says how many days. This is the date,
        // because the consequence of ignoring THIS request is losing the
        // team — the one inbox item where doing nothing is the decision.
        respondBy: "Respond by {date}, or they can take ownership",
    },
    // The "Agent work" tab (MIP-4201): the person's own AI apps' work.
    agentWork: {
        counts: "Agent work at a glance",
        needsYou: "Needs you",
        activeNow: "Active now",
        finished: "Finished",
        finishedToday: "Finished today",
        planned: "Planned",
        notConfirmed: "Not confirmed",
        justNow: "Just now",
        minutesAgo: "{count} min ago",
        reportedDone: "Reported done {time}",
        dueToday: "Due today",
        due: "Due {date}",
        ready: "Ready",
        notStarted: "Not started",
        lastSign: "Last sign {time}",
        apiKey: "API key",
        otherApp: "AI app",
        showMore: "Show {count} more",
        notListed: "{count} more are not listed here.",
        status: "Status: {status}",
        saved: "Saved: {answer}. Your AI app finds it the next time it opens the task.",
        quiet: "No agent work to show right now.",
        loadFailed: "Couldn't load agent work.",
        retry: "Try again",
        introTitle: "See what Claude works on, without asking",
        introBody:
            "Connect Claude once. Then work with it as usual: the tasks, progress and decisions it records show up here.",
        introButton: "Connect Claude",
        introTrial: "Free until {date}. No card needed.",
    },
    agentQuestion: {
        hintLabel: "About this question",
        hint: "Answer here, in chat or in your AI app: it closes everywhere. Ignoring it changes nothing.",
        due: "Due {date}",
        // MIP-4196: "saved" is all this says; "picked up" only once an AI app has it.
        answered: "Saved: {answer}",
        pickedUpBy: "Picked up by {app} {time}",
        pickedUpByApp: "Picked up by your AI app {time}",
        already: "Already answered: {answer}",
        closedWithTask: "Closed with the task",
        alreadyWhere: "Already answered in {where}: {answer}",
        // MIP-3352: the same question under a task comment, read by people who may not answer it.
        answeredBy: "by {name}",
        waitingFor: "Waiting for {name}",
        failed: "Couldn't save. You can answer anywhere else.",
        recommendedOption: "{option} (recommended)",
        answerPlaceholder: "Your answer",
        send: "Send answer",
    },
    noteAccess: {
        openNote: "Open note",
        openNoteNamed: "Open “{title}”",
    },
    bubble: {
        approve: "Approve",
        reject: "Reject",
        approved: "Approved",
        rejected: "Rejected",
    },
    section: {
        defaultEmptyTitle: "All caught up!",
        defaultEmptySubtitle: "Pick a task to work on, or take a break.",
    },
    // The "Unread" filter's empty state (MIP-2597); its chip is `chat.sidebar.unreadFilter`.
    unreadFilter: {
        emptyTitle: "No unread items",
        showAll: "Show all",
    },
    emptyStates: {
        activitiesTitle: "No activities yet",
        activitiesSubtitle: "Get assigned a task or @mentioned and updates land here.",
        requestsTitle: "No pending requests",
        requestsSubtitle:
            "Approve or decline here when someone asks to join your team or project.",
    },
    notification: {
        approvalBody: "Your request to join the {target} was approved: ",
    },
    requestTargets: {
        team: "team",
        project: "project",
    },
} as const;
