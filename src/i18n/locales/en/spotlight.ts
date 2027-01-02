export const spotlight = {
    placeholder: {
        askBusy: "Wait for the current answer to finish…",
        aiOff: "Search chats, tasks, notes (AI answers off)",
        followUp: "Ask a follow-up — or click ‘Back to search’ to start over",
        default: "Search chats, tasks, notes — press Enter to ask Genos",
    },
    actions: {
        ask: "Ask",
        cancel: "Cancel",
        approve: "Approve",
        reject: "Reject",
        copyAnswer: "Copy answer",
        copied: "Copied",
        feedbackUp: "Good answer",
        feedbackDown: "Needs work",
        retry: "Ask again",
        showLess: "Show less",
        moreCount: "+{count} more",
        backToSearch: "Back to search",
    },
    states: {
        searching: "Searching…",
        thinking: "Thinking…",
        streaming: "streaming…",
        awaitingApproval: "awaiting your approval",
        archived: "Archived",
        untitled: "(untitled)",
        // A finished turn that has no answer text (cancelled before the first
        // word, or a run that ended on tool steps alone). The turn says so
        // rather than leaving the question hanging.
        noAnswer: "(no answer)",
        cancelledBeforeAnswer: "This ask was cancelled before an answer.",
        notDecided: "This ask was not approved or rejected.",
        approvalExpired: "This ask expired before it was approved or rejected.",
        notAnswered: "This ask couldn't be answered.",
        agentCrashed:
            "Something went wrong while Genos was answering. Please ask again. Reference: {ref}",
        emptyResponse: "Genos returned an empty answer. Please ask again.",
        stepLimit:
            "Genos could not finish within its step limit. Try asking about a smaller part.",
        badToolCall:
            "Genos could not put together a step it needed, even after a second try. Ask again in a simpler or narrower way.",
        modelStopped:
            "Genos stopped without an answer, even after a second try. Please ask again in a moment.",
        promptBlocked:
            "A safety check blocked this question. Word it differently or ask about something more specific.",
        lengthLimit:
            "Genos reached its length limit before it could write an answer. Ask about a smaller part.",
        conversationTooLong:
            "This conversation is too long for Genos to answer in. Start a new conversation or ask about a smaller part.",
        declined:
            "Genos declined to answer this question. Word it differently or ask about something more specific.",
        requestTooLarge:
            "This question needed too much work for Genos to finish. Ask a more specific one.",
        creditsRanOut:
            "You've run out of AI credits, so Genos stopped partway. Your credits reset at the start of next month. To continue now, buy credits or upgrade your plan.",
        writeTooLong:
            "That was too long to write in one go, so nothing was proposed. Ask for it in smaller parts (for example a few tasks or one section at a time), or ask for a shorter version.",
        cutOffNotice:
            "This reply reached the length limit and was cut off. Ask Genos to continue. If you asked it to write something, ask for smaller parts.",
        stoppedNotice:
            "This reply was stopped early, so it may be incomplete. Reason: {check}. Word your question differently, or ask Genos to continue.",
        checkSafety: "safety check",
        checkRepeatedText: "check for copied text",
        checkBlockedTerms: "blocked-terms check",
        checkContentPolicy: "content policy",
        checkPersonalData: "personal-data check",
        checkContentFilter: "content filter",
    },
    // What the server could not use of what an ask pointed at (the `dropped_references` of the
    // `done` event, and of the approval card's event on a run that pauses, MIP-1058, MIP-1585).
    // Calm, and the same for missing, unreadable and deleted: the server says nothing about
    // which, so neither do these. `messages` is for an ask that pointed at more than one message
    // (the server also drops what is past its limit of 3). `task` is the task OR milestone a
    // conversation is about, or a mentioned task, which the server could no longer use at the
    // decision. `note` ... `calendarEvent` (MIP-1590) are the mentions the decision could not use
    // again; each says "a note", "a project", ...: true whether one or several were lost, since the
    // server names each kind once.
    dropped: {
        message: "Genos could not use the message you pointed at, so it answered without it.",
        messages:
            "Genos could not use some of the messages you pointed at, so it answered without them.",
        selection: "Genos could not use the text you selected, so it answered without it.",
        selectedFrom:
            "Genos could not use where the selected text came from, so it used the text alone.",
        task: "Genos could not use the task or milestone you asked about, so it answered without it.",
        note: "Genos could not use a note you asked about, so it answered without it.",
        project: "Genos could not use a project you asked about, so it answered without it.",
        chat: "Genos could not use a chat you asked about, so it answered without it.",
        group: "Genos could not use a group you mentioned, so it answered without it.",
        user: "Genos could not use a person you mentioned, so it answered without them.",
        todo: "Genos could not use a to-do you asked about, so it answered without it.",
        calendarEvent:
            "Genos could not use a calendar event you asked about, so it answered without it.",
    },
    // The passage of text a member selected and pointed "Ask Genos" at (MIP-1058): the card above the input
    // and under the question. `truncated` says how much of a long selection is sent.
    selection: {
        label: "Selected text",
        remove: "Remove the selected text",
        truncated: "Only the first {count} characters will be sent.",
        placeholder: "Ask Genos about the selected text…",
    },
    empty: {
        initial: "Start typing to search across chats, tasks, and notes.",
        noMatches: "No matches yet — try different keywords.",
    },
    // One-click starter questions, shown under the Genos page's empty
    // input. An empty box is a dead end for a first-time visitor: nothing
    // on the page says what Genos can be *asked* (as opposed to searched),
    // so the placeholder's "press Enter to ask" goes unread and the visitor
    // may never ask anything at all.
    //
    // Deliberately generic — no project, person or product name. Unlike
    // `demoPage.spotlight.groups[].prompts`, which are pinned verbatim to
    // the seeded demo content, these fire against whatever workspace the
    // viewer is in, including a brand-new one, and a starter that returns
    // nothing is worse than no starter. Each also demonstrates a different
    // capability — catch-up, retrieval-with-rationale, triage — rather than
    // three rephrasings of "search".
    //
    // `items` is an array, and `deepMerge` replaces arrays wholesale, so a
    // locale may ship any number of starters (including none) without
    // half-translated output. The renderer reads `.length`, so nothing here
    // assumes three.
    starters: {
        label: "Try asking",
        items: [
            "What happened in my projects this week?",
            "What did we decide about our current priorities, and why?",
            "What's blocked right now, and who owns it?",
        ],
    },
    filter: {
        ariaLabel: "Filter results by service",
        label: "Filters",
        chat: "Chats",
        task: "Tasks",
        note: "Notes",
        todo: "To-Do",
        // Filters to the collected past-Genos-answer lane (entity type
        // spotlight_answer); "Genos answers" is the user-facing branding.
        answer: "Genos answers",
        // Project scope picker, sitting right after the service chips.
        // A dropdown rather than more chips — a team can have dozens of
        // projects.
        projectAriaLabel: "Filter results by project",
        projectPlaceholder: "All projects",
        projectScopeLabel: "in",
        // Clears the whole project selection in one click. Shows the
        // count because the picker collapses its tags to "+N".
        projectClear: "{count, plural, one {# project ×} other {# projects ×}}",
        // Shown on Todos / Genos answers while a project is scoped —
        // neither carries a project, so the combination can only ever
        // return nothing.
        projectScopeIncompatible: "Not available when filtering by project",
    },
    mentions: {
        ariaLabel: "Mention suggestions",
    },
    // The `/` menu: a skill you may run, typed at the start of the question (MIP-2042).
    skills: {
        ariaLabel: "Skill suggestions",
        mine: "Yours",
        fromTeammate: "Team skill from {name}",
        installed: "Installed",
        official: "Genos",
        findMore: "Find more skills in the Genos Hub",
        openHub: "Open the Genos Hub",
        openTeam: "Open Team skills",
    },
    errors: {
        noTeam: "No team selected.",
        searchFailed: "Search failed. Please try again.",
        enableAiHint: "Enable AI answers in Settings",
    },
    conversation: {
        header: "AI conversation",
        turnCount: "{count, plural, one {# turn} other {# turns}}",
        backToSearchTooltip: "Clear this conversation and return to the search view",
        turnLabelQ: "Q",
        turnLabelA: "A",
        answeredIn: "Answered in {duration}",
    },
    history: {
        header: "History",
        detailHeader: "Past conversation",
        openTooltip: "View past conversations",
        closeTooltip: "Close history",
        backToList: "All conversations",
        backToListTooltip: "Back to the history list",
        loading: "Loading history…",
        empty: "No past conversations yet.",
        loadFailed: "Couldn’t load this conversation.",
        // The LIST failed to load (shown with a Retry), as opposed to one
        // conversation above. Not `empty`: that says there are none.
        listLoadFailed: "Couldn’t load your past conversations.",
        turnCount: "{count, plural, one {# turn} other {# turns}}",
        relativeJustNow: "just now",
        relativeMinutes: "{count, plural, one {# minute ago} other {# minutes ago}}",
        relativeHours: "{count, plural, one {# hour ago} other {# hours ago}}",
        relativeDays: "{count, plural, one {# day ago} other {# days ago}}",
        readOnlyHint: "Read-only — start a new conversation to ask a follow-up.",
    },
    settings: {
        title: "Genos settings",
        openTooltip: "Genos settings — AI effort & answers",
    },
    approval: {
        titleWithTool: "Approval required: {toolName}",
    },
    entitySubtitle: {
        dm: "Direct message",
        gm: "Group chat",
        mdm: "Multi-DM",
        pm: "Project chat",
        chatFallback: "Chat",
        task: "Task",
        milestone: "Milestone",
        project: "Project",
        previousAnswer: "Previous answer",
        calendarEvent: "Event",
        todo: "To-Do",
        todoWithDate: "To-Do · {date}",
        notePersonal: "My note",
        // Same backend type as notePersonal — the space comes from the
        // sidebar, not the note. See `personalNoteScopes`.
        noteTeam: "Team note",
        noteFolderTeam: "Team folder",
        noteFolderPersonal: "My folder",
        noteShared: "Shared note",
        noteTask: "Task note",
        noteChat: "Chat note",
        noteFallback: "Note",
    },
    badges: {
        thread: "Thread",
        comment: "Comment",
    },
    chip: {
        taskComment: "{subtitle} {id} comment{sep}",
        taskPlain: "{subtitle} {id}{sep}",
        milestone: "{subtitle}{sep}",
        milestoneComment: "{subtitle} comment{sep}",
        chatThread: "{subtitle} thread{sep}",
        chatPlain: "{subtitle}{sep}",
        noteThread: "{subtitle} (thread){sep}",
        notePlain: "{subtitle}{sep}",
        projectPlain: "{subtitle}{sep}",
        todo: "{subtitle}{sep}",
        calendarEvent: "{subtitle}{sep}{when}",
        calendarEventDeleted: "Deleted calendar event",
        calendarEventUntitled: "(no title)",
    },
} as const;
