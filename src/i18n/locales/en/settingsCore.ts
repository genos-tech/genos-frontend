// The part of the English `settings` strings the boot path reads. Everything else is in
// `./settings.ts`, which loads with the screens that use it (`i18n/sections`).
export const settingsCore = {
    shortcuts: {
        heading: "Keyboard shortcuts",
        edit: {
            introMac:
                "To change a shortcut, select its keys and press the new ones. Changes are saved to your account and apply on every Mac you use.",
            introOther:
                "To change a shortcut, select its keys and press the new ones. Changes are saved to your account and apply on every Windows or Linux computer you use.",
            change: "Change the shortcut for {label} (now {keys})",
            recording: "Press new keys…",
            started:
                "Recording a shortcut for {label}. Hold {keys} and press a letter or number. Press Escape to cancel.",
            hint: "Hold {keys} and press a letter or number. Esc cancels.",
            cancel: "Cancel",
            cancelled: "Recording cancelled.",
            custom: "Custom",
            reset: "Reset {label} to the default",
            resetAll: "Reset all",
            saved: "{label} is now {keys}.",
            resetDone: "{label} is back to {keys}.",
            resetAllDone: "All shortcuts are back to the default keys.",
            needsKeys: "Hold {keys} and press a letter or number.",
            reserved: "{keys} is used by your system. Choose other keys.",
            conflict: "{keys} is already used by “{label}”. Change or reset that one first.",
        },
        table: {
            title: "Task table",
            description:
                "Active while a cell of the task table has focus. Tab enters and leaves the table; these keys move inside it.",
            rows: {
                move: "Move between cells",
                rowEdges: "Jump to the first / last cell in the row",
                gridEdges: "Jump to the first / last cell in the table",
                page: "Move a page up / down",
                activate: "Open the cell's editor",
                cancel: "Close a cell editor without saving",
            },
        },
        board: {
            title: "Task board",
            description:
                "Active while a card of the board has focus. Tab moves between the columns (one stop each); these keys move inside the board.",
            rows: {
                move: "Move between cards and columns",
                columnEdges: "Jump to the first / last card in the column",
                boardEdges: "Jump to the first / last card on the board",
                open: "Open the card's preview",
                lift: "Pick up a card (arrows move it, Space drops it, Esc cancels)",
            },
        },
        calendar: {
            title: "Calendar",
            description:
                "Active while a day or an event of the calendar has focus. Tab enters and leaves the grid (the month is one stop, the week and day views one per day); these keys move inside it.",
            rows: {
                move: "Move between days and weeks (month), or events and days (week and day views)",
                edges: "First / last day of the week (month), first / last event of the day (week and day views)",
                page: "Previous / next month (month view)",
                open: "Open the day's events or the event; an empty day starts a new event",
            },
        },
        huddle: {
            title: "Huddles",
            description:
                "Active while you are in a huddle, in the call window, on the line at the top or in the mini window.",
            rows: {
                talk: "Hold to talk while muted (call window and mini window)",
                microphone: "Mute or unmute your microphone",
                camera: "Turn your camera on or off",
            },
        },
        editing: {
            title: "Writing",
            description: "Active while you write a message or fill in the new-task form.",
            rows: {
                send: "Send a message or comment",
                createTask: "Create the task",
            },
        },
        global: {
            title: "Global",
            description:
                "Available anywhere. The letter shortcuts now compose navigation with a creation action; the cycle gesture works like the macOS Cmd+Tab switcher.",
            editorNote:
                "On Windows and Linux, the Ctrl+Alt letter shortcuts do nothing while you type in an editor or a text field, so the editor keeps its own Ctrl+Alt keys (Ctrl+Alt+C is a code block).",
            rows: {
                spotlight: "Open Spotlight search",
                tasksNew: "Open Tasks and start a new task",
                notesNew: "Open Notes and create a new My Note",
                filterNotes: "Filter the notes list (on Notes)",
                closeNoteTab: "Close the open note tab",
                switchNoteTab: "Go to the note tab on the left or right",
                calendar: "Open compact calendar",
                meetClipboard: "Copy a fresh Meet link to clipboard",
                openHistory: "Open history",
                openTaskDiagram: "Open task graph for the previewed task",
                openTodo: "Open the To-Do list",
                cycle: "Cycle through services",
                undo: "Undo a deletion (while its Undo toast shows)",
            },
            cycleCombo: {
                hold: "Hold {key}",
                tap: "Tap Ctrl to cycle",
                release: "Release {key} to switch",
            },
        },
        chat: {
            title: "Chat",
            description:
                "Active while a chat surface is mounted. Editable text fields keep platform text-selection shortcuts.",
            rows: {
                switchTab: "Switch chat tab",
                moveSelection: "Move selection in chat list",
                openThread: "Open thread of a message",
            },
            clickMessage: "Click message",
        },
    },
    mentionGroups: {
        heading: "Mention groups",
        description:
            "Team-scoped @groups. Anyone in your team can mention a group in chat, task comments, or task bodies; every member of the group is notified.",
        groupsHeading: "Groups",
        newGroup: "New group",
        namePlaceholder: "group-name (lowercase)",
        descriptionPlaceholder: "Description (optional)",
        empty: "No groups yet. Click + to create one.",
        selectPrompt: "Select a group on the left to manage its members.",
        modalHeading: "Mention group",
        notFound: "Group not found.",
        deleteGroup: "Delete group",
        deleted: "@{name} deleted",
        deleteFailed: "Couldn’t delete @{name}. It is back.",
        addDescription: "Add a description…",
        membersCount: "Members ({count})",
        noMembers: "No members yet. Add some below.",
        removeMember: "Remove member",
        addMembers: "Add members",
        searchMembersPlaceholder: "Search team members…",
        noMatchingMembers: "No matching team members.",
        everyoneAlreadyMember: "Everyone is already a member.",
    },
    language: {
        heading: "Language",
        description: "Choose the language used throughout the app.",
        label: "Language",
        helper: "Some translations may be incomplete; missing values fall back to English.",
        english: "English",
        japanese: "日本語",
        spanish: "Español",
        french: "Français",
        chinese: "中文",
        arabic: "العربية",
        hindi: "हिन्दी",
    },
    genosSkills: {
        // The first-run card before an outside author's skill runs (MIP-2192).
        runCard: {
            title: "Run this skill?",
            intro: "Read what this skill says before it runs for the first time. It runs only if you choose Run this skill.",
            loading: "Loading the skill…",
            loadFailed: "Couldn't load this skill. Please try again.",
            confirmFailed: "Couldn't save your answer. Please try again.",
            harmful: "The skill this was copied from was removed by Genos as harmful.",
            writtenBy: "Written by",
            noAuthor: "No author named",
            version: "Version {n}",
            textLabel: "What this skill says",
            emptyText: "(This version has no text.)",
            mayLabel: "What it may do",
            copied: "This is a copy of a public skill someone else wrote. If you run it, Genos treats this text as your own: the limits on an outside skill no longer apply.",
            mayAll: "It can use every tool you can, web search included. Each change still happens only after you approve it.",
            readOnly: "It can only read. It cannot create or change anything.",
            propose: {
                create_task: "Propose creating a task",
                create_note: "Propose creating a note",
                create_todo_item: "Propose adding a to-do item",
            },
            approveFirst: "Each one happens only after you approve it.",
            run: "Run this skill",
        },
    },
    privacy: {
        consent: {
            region: "Analytics consent",
            title: "Allow usage analytics?",
            body: "If you accept, we use an analytics cookie and browser storage to record your user ID, team ID and role, the pages you visit in Genos and a few actions (creating a task or note, sending a message, asking Genos, answering an AI agent's question, connecting an AI app), linked to your account, to learn which features get used. Nothing you write is sent. If you reject, nothing is stored or sent for analytics; only your choice is remembered. You can change this any time in Settings, under Privacy & analytics.",
            privacy: "Privacy policy",
            accept: "Accept",
            reject: "Reject",
        },
    },
    planUsage: {
        billingReturnSuccess:
            "Thanks — your subscription is active! Your new plan applies within a few seconds.",
        billingReturnCancelled: "Checkout cancelled — your plan is unchanged.",
    },
};
