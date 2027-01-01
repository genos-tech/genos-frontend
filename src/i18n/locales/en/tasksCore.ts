// The part of the English `tasks` strings the boot path reads. Everything else is in
// `./tasks.ts`, which loads with the screens that use it (`i18n/sections`).
export const tasksCore = {
    filters: {
        all: "All",
        open: "Open",
        wip: "WIP",
        blocked: "Blocked",
        pending: "Pending",
        closed: "Closed",
        rejected: "Rejected",
        expired: "Expired",
        deleted: "Deleted",
        ongoing: "Ongoing",
        minimal: "Minimal",
        low: "Low",
        normal: "Normal",
        moderate: "Moderate",
        high: "High",
        critical: "Critical",
        extensive: "Extensive",
    },

    // Strings injected into BlockNote-format chat messages by
    // utils/TaskMessageTemplate.ts (non-React, uses getMessages()).
    messageTemplate: {
        statusLabel: "Status: ",
        priorityLabel: "Priority: ",
        effortLabel: "Effort: ",
        assigneeLabel: "Assignee: ",
        reporterLabel: "Reporter: ",
        dueLabel: "Due: ",
        sprintLabel: "Sprint: ",
        assigneesLabel: "Assignees: ",
        unassigned: "Unassigned",
        // A person whose account row is gone (the reporter is NULL after a hard delete): the
        // same words the server writes on the same card (genos-api `task_card.DELETED_USER`).
        deletedUser: "Deleted user",
    },
    moveNotice: {
        notesNarrowed:
            "{count, plural, one {# person lost their} other {# people lost their}} Owner role on task notes because they are not on the destination project. Moving back restores the role.",
        reportersOutsideDestination:
            "{count, plural, one {# person who filed these tasks is} other {# people who filed these tasks are}} not on the destination project or its team.",
    },
    activity: {
        // The mark on a change made through a connected AI app or an API key (MIP-1376).
        via: {
            mcp: "via MCP",
            apiKey: "via API key",
            mcpHint: "Made through a connected AI app (MCP), not typed in Genos",
            mcpHintNamed: "Made through your connected app “{name}” (MCP), not typed in Genos",
            apiKeyHint: "Made with an API key, not typed in Genos",
            apiKeyHintNamed: "Made with your API key “{name}”, not typed in Genos",
            // Which official AI app a connected-app change came through (MIP-1568): the
            // app's small mark replaces the chip, these words are its name and tooltip.
            // Brand names are not translated.
            apps: { claude: "Claude", chatgpt: "ChatGPT", cursor: "Cursor", windsurf: "Windsurf" },
            viaApp: "via {app}",
            presence: {
                otherApp: "AI app",
                yours: "your agent",
                theirs: "{name}'s agent",
                teammate: "a teammate's agent",
                justNow: "just now",
                minutesAgo: "{count} min ago",
                hint: "A hint, not a lock. It may have stopped: ask the person if unsure.",
                aria: "{app} worked on this {ago}",
            },
            appHint: "Made through {app}, a connected AI app, not typed in Genos",
            appHintNamed: "Made through {app} (your connected app “{name}”), not typed in Genos",
            // The card opened from the AI app mark on a history row (MIP-2833).
            card: {
                before: "Before this change it had read:",
                earlierOne: "and {count} more item earlier in the session",
                earlierMany: "and {count} more items earlier in the session",
                onlyYou: "Only you see what your apps read.",
                onThisTask: "On this task:",
                threadIn: "Thread in {name}",
                thread: "Chat thread",
                chat: "Chat",
                untitled: "Untitled note",
            },
        },
    },
    modals: {
        deleteProject: {
            heading: "Delete Project?",
            body: "This action cannot be undone",
            // Every line below is verified against what the API actually does
            // (see the delete-scope tests in genos-api `test_project_views`).
            // A warning users rely on before an irreversible action has to be
            // exactly true — not reassuring, and not vague.
            destroyedTitle: "Permanently deleted:",
            destroyedMilestones: "All milestones",
            destroyedTasks: "All tasks, with their comments, attachments and notes",
            destroyedSprints: "All sprints and the sprint schedule",
            destroyedMembersTags: "Project members and tags",
            // The PM channel is soft-deleted, so the messages are not erased —
            // but nobody can reach them again. Saying "kept" would imply the
            // history is still readable; saying "deleted" would be untrue.
            chatNote:
                "The project chat disappears for everyone. Its messages aren't erased, but nobody can open them again.",
            cancelButton: "Cancel",
            confirmButton: "Delete Project",
            unexpectedError: "Unexpected error",
        },
    },
    projects: {
        sharedByTeam: "Shared with your team by {team}",
        sharedByAnotherTeam: "Shared with your team by another team",
    },
    errors: {
        collaboratorNotOnProject:
            "{name} can't be a collaborator: they are not a member of this project, so they could not open the task. Add them to the project first.",
    },
    projectStatuses: {
        ready: "Ready",
    },
};
