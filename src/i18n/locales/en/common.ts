export const common = {
    // The shared SearchField (components/ui/SearchField.tsx).
    // The skip link at the top of the app shell (components/layout/SkipToContent.tsx).
    skipToContent: "Skip to content",
    // The button that hides the list beside Chats, Tasks and Notes, and brings it back.
    listPane: {
        hide: "Hide list",
        show: "Show list",
    },
    searchField: {
        clear: "Clear search",
    },
    feedback: {
        loading: "Loading…",
        imageUploadFailed: "Couldn't upload the image. Try again.",
        loadFailedBody: "Check your connection, then try again.",
        screenLoadFailed: "Couldn't load this page",
        demoSetup: {
            preparing: "Setting up your sample workspace…",
            failed: "Couldn't set up the sample workspace.",
            retry: "Try again",
        },
        sync: {
            banner: "Couldn't sync your workspace.",
            bannerRetrying: "Syncing your workspace…",
            chatsFailed: "Couldn't load your chats",
            activityFailed: "Couldn't load your activity",
            inboxFailed: "Couldn't load your inbox",
            tasksFailed: "Couldn't load your tasks",
            projectsFailed: "Couldn't load your projects",
            notesFailed: "Couldn't load your notes",
            flagsFailed: "Couldn't load your completed flags",
        },
        toast: {
            region: "Notifications",
            // TODO(copy): MIP-1826 draft wording, name of the top alert region (must differ from "region").
            bannerRegion: "Status alerts",
            undo: "Undo",
        },
    },
    actions: {
        save: "Save",
        cancel: "Cancel",
        delete: "Delete",
        confirm: "Confirm",
        ok: "OK",
        close: "Close",
        back: "Back",
        next: "Next",
        edit: "Edit",
        add: "Add",
        remove: "Remove",
        create: "Create",
        submit: "Submit",
        send: "Send",
        retry: "Retry",
        copy: "Copy",
        download: "Download",
        upload: "Upload",
        reset: "Reset",
        apply: "Apply",
        done: "Done",
        loading: "Loading...",
        search: "Search",
        filter: "Filter",
        clear: "Clear",
        signOut: "Sign out",
        leave: "Leave",
    },
    confirm: {
        deleteTitle: "Are you sure?",
        deleteBody: "This action cannot be undone.",
        unsavedTitle: "Discard unsaved changes?",
        unsavedBody: "Your changes will be lost.",
    },
    recentAuth: {
        title: "Confirm it's you",
        description:
            "For your security, enter your password before adding an API key, a webhook or an AI app, or re-enabling a paused one. You won't be asked again for a few minutes.",
        passwordLabel: "Your password",
        confirm: "Continue",
        cancel: "Cancel",
        wrong: "That password is incorrect.",
        tooMany: "Too many attempts. Wait a minute and try again.",
        failed: "Couldn't check your password. Please try again.",
        orUsePasskey: "or use a passkey",
        usePasskey: "Use a passkey",
        signInAgain:
            "For your security, sign out and sign in again, then try within a few minutes.",
    },
    leaveConfirm: {
        leave: "Leave",
        cancel: "Cancel",
        genericError: "Couldn't leave. Please try again.",
        teamTitle: "Leave team?",
        teamDescription:
            "You'll lose access to this team's chats and projects. Direct chats with people you still share a team with stay. You can re-join later.",
        projectTitle: "Leave project?",
        projectDescription:
            "You'll no longer see this project's messages. You can re-join later if it's public.",
        gmTitle: "Leave group?",
        gmDescription:
            "You'll no longer see this group's messages. You can re-join later if it's public.",
    },
    // TODO(copy): MIP-1693 — every string of this block is a DRAFT for a native reader.
    archive: {
        archiveMenuProject: "Archive project",
        unarchiveMenuProject: "Unarchive project",
        archiveMenuChat: "Archive group",
        unarchiveMenuChat: "Unarchive group",
        archiveInstead: "Archive instead",
        archiveInsteadHint: "Keeps everything. It becomes read-only until you unarchive it.",
        ownerOnly: "Only the owner can archive or unarchive.",
        projectBannerTitle: "This project is archived",
        chatBannerTitle: "This group is archived",
        chatBannerProjectTitle: "This project's chat is archived",
        projectBannerBody:
            "It is read-only: no new tasks, edits or comments until it is unarchived. Nothing has been removed.",
        chatBannerBody:
            "It is read-only: no new messages until it is unarchived. Nothing has been removed.",
        archiveProjectTitle: "Archive this project?",
        archiveGroupTitle: "Archive this group?",
        archiveAction: "Archive",
        unarchiveAction: "Unarchive",
        showArchived: "Show archived ({count})",
        hideArchived: "Hide archived",
        archivedSection: "Archived ({count})",
        archivedBadge: "Archived",
        newTaskDisabled: "Unarchive this project to add tasks.",
        deleteDisabled: "Unarchive this project to delete it.",
        composerDisabled: "This group is archived. Unarchive it to send messages.",
        archiveFailed: "Couldn't archive it. Please try again.",
        unarchiveFailed: "Couldn't unarchive it. Please try again.",
    },
    // Deleting a group chat as its owner (MIP-1705).
    deleteChat: {
        button: "Delete group",
        title: "Delete this group?",
        description:
            "The group disappears for everyone in it. Notes written in this chat are kept, either way.",
        softLabel: "Delete",
        softHint:
            "Hides the group from everyone. Nothing is erased, so it can still be recovered.",
        hardLabel: "Delete permanently",
        hardHint:
            "Erases every message, reply, reaction, pin and file in this group. This cannot be undone.",
        confirmSoft: "Delete",
        confirmHard: "Delete permanently",
        typeNameLabel: "Type the group's name to confirm",
        cancel: "Cancel",
        genericError: "Couldn't delete the group. Please try again.",
    },
    // "Delete permanently" of a message, task, comment, note or all of one's messages in a chat
    // (MIP-1584). Immediate and irreversible, so there is no Undo.
    forceDelete: {
        menu: "Delete permanently",
        phrase: "DELETE",
        typeLabel: "Type DELETE to confirm",
        confirm: "Delete permanently",
        cancel: "Cancel",
        failed: "Couldn't delete it. Nothing was removed. Please try again.",
        notAllowed: "Only its creator or the project owner can delete this permanently.",
        notAllowedMessage: "Only the sender or the group owner can delete this permanently.",
        notAllowedComment: "Only its author can delete this permanently.",
        incomplete: "Some of your messages are still there. Try again to remove the rest.",
        hasSubtasks: "Delete or move its sub-tasks first.",
        isMilestone: "A milestone's task is deleted with the milestone.",
        taskLinked: "This message belongs to a task. Delete the task or the comment instead.",
        done: "Deleted permanently.",
        messageTitle: "Delete this message permanently?",
        messageDescription:
            "The text, files, reactions and flags of this message are erased now and cannot be recovered. People who saw it may have copied it.",
        commentTitle: "Delete this comment permanently?",
        commentDescription:
            "The comment, its reactions and its copy in the project chat are erased now and cannot be recovered.",
        taskTitle: "Delete this task permanently?",
        taskDescription:
            "The task, its comments, files, notes, history and search entries are erased now, without the 30 days a deleted task normally keeps. This cannot be undone.",
        myMessagesMenu: "Delete all my messages and remove",
        myMessagesTitle: "Delete all your messages and remove this chat?",
        myMessagesDescription:
            "Every message you wrote here, with its files and reactions, is erased now and cannot be undone or recovered. Only YOUR messages are deleted: the other person's messages stay. The chat is then removed from your sidebar; a new message from them brings it back.",
        myMessagesDone: "Your messages were deleted and the chat was removed from the sidebar.",
        noteTitle: "Delete this note permanently?",
        noteDescription:
            "The note, its history, comments, files and search entries are erased now, and its collaborative copy with them. This cannot be undone. People who saw it may have copied it.",
        notAllowedNote: "Only the note's owner can delete this permanently.",
        hasChildren: "Delete or move its sub-pages first.",
    },
    // Restoring a soft-deleted group chat as its owner (MIP-1715).
    recentlyDeleted: {
        menu: "Recently deleted groups",
        title: "Recently deleted groups",
        description: "Groups you deleted. Restore one to put it back for everyone in it.",
        loadError: "Couldn't load your deleted groups.",
        emptyTitle: "No deleted groups",
        emptyBody:
            "Groups you delete appear here so you can restore them. Groups deleted permanently cannot be restored.",
        meta: "Members: {count} · Deleted {date}",
        restore: "Restore",
        restoreAria: "Restore {name}",
        confirmTitle: "Restore this group?",
        confirmDescription:
            "The group comes back for everyone in it, with its members, messages and files as they were. What it cannot bring back: the access this group's members had to notes written in this chat was removed when it was deleted, so they see those notes again only if someone shares them again.",
        confirm: "Restore",
        cancel: "Cancel",
        restored: '"{name}" was restored.',
        gone: '"{name}" can no longer be restored.',
        restoreError: "Couldn't restore the group. Please try again.",
    },
    groupLinks: {
        placeNote: "note",
        placeFolder: "folder",
        addGroupHeading: "Add a mention group",
        addGroupPlaceholder: "Choose a @group",
        addNowButton: "Add {count} people",
        youAre: "You: {role}",
        roleOwner: "Owner",
        roleManager: "Manager",
        roleAdmin: "Team admin",
        roleMember: "Member",
        roleChangeFailed: "Couldn't change that role. Please try again.",
        noOwner: "No owner: team admins manage this group.",
        membersPolicyTitle: "Who can change members",
        policyAnyone: "Anyone on the team",
        policyManagers: "Owners and managers",
        policyLocked: "Locked: {group} is linked to a private place. Unlink it to choose again.",
        policyOnlyManagers: "Only owners and managers can change this group's members.",
        policyFailed: "Couldn't save that setting. Please try again.",
        linkedToHeading: "Linked to",
        kindProject: "Project",
        kindChat: "Group chat",
        kindNote: "My Note",
        kindFolder: "Team folder",
        hiddenPlace: "1 hidden place",
        keepEveryoneBodyAny: "The people {group} brought in stay as ordinary members.",
        removePeopleBodyAny:
            "People who got access only through {group} lose it. People also added by hand stay.",
        deleteTitle: "Delete {group}?",
        deleteDescription:
            "It is linked to {count} places. Mentions of {group} in old messages stay as text.",
        deleteKeepBody: "People keep the access {group} gave them, as ordinary members.",
        deleteRemove: "Remove the people it brought in",
        deleteRemoveBody: "People also added by hand keep theirs.",
        via: "via {groups}",
        alsoByHand: "also added by hand",
        syncedWith: "Synced with {group} · {count} people",
        unlink: "Unlink",
        unlinkTitle: "Unlink {group} from {place}?",
        unlinkDescription: "New {group} members will no longer get in.",
        unlinkChoiceLabel: "What happens to the people",
        keepEveryone: "Keep everyone",
        keepEveryoneBody: "The {count} people {group} brought in stay as ordinary members.",
        removePeople: "Remove the people {group} brought in",
        removePeopleBody: "{count} people lose access.",
        removePeopleBodyByHand:
            "{count} people lose access. {byHand} who were also added by hand stay.",
        unlinkFailed: "Couldn't unlink {group}. Nothing was changed.",
        searchPlaceholder: "Search people or @groups",
        groupsHeading: "Groups",
        peopleHeading: "People",
        choiceLabel: "How to add the group",
        keepInSync: "Keep in sync",
        keepInSyncBody:
            "People who join {group} later get in too. People who leave {group} lose access that came only from it.",
        addNow: "Add these {count} people now",
        addNowBody: "One time. Later changes to {group} don't change this {place}.",
        onlyOnce:
            "Only the {place}'s managers can keep a group in sync; here the people are added one time.",
        warnTitle: "Check who will decide access here",
        warnManagers:
            "People who can change {group}'s members (owners and managers) will also decide who gets access to this {place}. If you do not want that, add the people once instead.",
        warnPrivate:
            "This {place} is private. People who can change {group}'s members (owners and managers) will also decide who can reach it, and you cannot control that. If you do not want that, add the people once instead.",
        warnAnyone:
            "Anyone on your team can change {group}'s members, so anyone on your team will also decide who gets access to this {place}. If you do not want that, add the people once instead.",
        warnNames: "Right now: {names}.",
        warnNamesMore: "{names} and {count} more",
        warnNoOwner: "Right now {group} has no owner, so team admins manage it.",
        warnAction: "Add the people once instead",
        roleLabel: "Role for people added",
        alreadyIn: "{count} of them are already in",
        linkButton: "Link {group}",
        placeProject: "project",
        placeChat: "chat",
        linkFailed: "Couldn't link {group}. Nothing was changed.",
        groupRowLabel: "{group}, {count} people",
        nothingToAdd: "Everyone in {group} is already here.",
        lockPrivateNamed:
            "Locked: {group} is linked to the private {kind} “{place}”, so only owners and managers change its members.",
        lockWriteNamed:
            "Locked: {group} is linked to the {kind} “{place}” with edit access, so only owners and managers change its members.",
        lockNamed:
            "Locked: {group} is linked to the {kind} “{place}”, so only owners and managers change its members.",
        lockUnnamed:
            "Locked: {group} is linked to a place you cannot see, so only owners and managers change its members.",
        lockUnlinkHint: "Unlink it to choose again.",
        privateTag: "private",
        suspendedTag: "Suspended",
        suspendedLeft: "The person who linked it left the team.",
        suspendedLost: "The person who linked it can no longer manage the place.",
        suspendedNote:
            "{group} adds nobody new through this link until a manager of the place re-confirms it. People already in stay.",
        reconfirm: "Re-confirm",
        reconfirmFailed: "Couldn't re-confirm the link. Only a manager of the place can.",
        whoCanChange: "Can change members now",
        whoAnyone: "Anyone on the team",
        whoOwners: "Owners: {names}",
        whoManagers: "Managers: {names}",
        whoTeamAdmins: "Team admins",
        whoEditorsNot:
            "Team Editors cannot change a locked group unless they are its owner or manager.",
        refusalLocked:
            "This group is locked: it is linked to a private place or gives edit access, so only its owners and managers can change its members.",
        refusalNotOwner: "Only the group's owners can do that.",
    },
    addMembers: {
        openButton: "Add members",
        headingProject: "Add members to {projectName}",
        headingGM: "Add members to {gmName}",
    },
    // Cross-team sharing, shared by chats, projects and note folders. Kept
    // object-neutral ("has access", not "in this chat") because one panel
    // renders all three; a shared string that names one surface is how the
    // copy starts lying on the others.
    externalShares: {
        title: "Teams with access",
        explainer:
            "Each team manages its own participants. You can remove someone from another team, but only their owner or editor can add them.",
        participantCount: "{count, plural, one {# participant} other {# participants}}",
        awaitingTheirApproval: "Waiting for this team to accept",
        ceilingViewer: "Up to viewer",
        ceilingEditor: "Up to editor",
        // Both teams, named, owner first. The row used to say "You shared
        // this" or "They shared this with you" — a claim about the READER,
        // which is wrong for anyone who belongs to both teams and useless
        // to anyone comparing two rows. Two names cannot be wrong.
        sharedFromTo: "{owner} shared this with {guest}",
        sharedDirectionHint: "The team on the left owns it. The team on the right was let in.",
        changeCeiling: "Click to switch what {team} may do here.",
        addFromYourTeam: "Add someone from your team",
        removeParticipant: "Remove {name}",
        everyoneAlreadyIn: "Everyone on your team already has access.",
        endShare: "Stop sharing with this team",
        offerPrompt: "Share with a connected team",
        // What the other team gets. Editing by default: a share exists so
        // two teams can work on the same thing, and read-only-by-default
        // meant every project ever shared arrived as something the guest
        // team could look at and not touch.
        offerCeilingLabel: "They can",
        offerCeilingEditor: "Edit",
        offerCeilingViewer: "View only",
        actionFailed: "That didn't work. Please try again.",
    },
    // The "add a person" autocomplete, wherever people are added.
    personPicker: {
        youSuffix: "(You)",
        noMatches: "No matches",
    },
    // Permission roles shared by Team / Project / GM. Distinct from
    // `admin.role.*`, which labels the user's job title.
    memberRoles: {
        owner: "Owner",
        editor: "Editor",
        viewer: "Viewer",
        guest: "Guest",
        sectionLabel: "Role",
        changeFailed: "Couldn't change that member's role.",
        // `MemberRoleControl` indexes this map by the role string, so a
        // missing key renders `undefined` rather than failing to compile.
        guestHint: "Outside collaborator — sees only this project.",
    },
    // Removing someone ELSE from a team, project or chat (MIP-1371). Leaving is `leaveConfirm`.
    memberRemoval: {
        remove: "Remove",
        removeNamed: "Remove {name}",
        failed: "Couldn't remove that member. Please try again.",
        titleTeam: "Remove {name} from {scope}?",
        titleProject: "Remove {name} from {scope}?",
        titleChat: "Remove {name} from {scope}?",
        // What the person loses. Each says what STAYS true as well, so the manager can see
        // the cost before confirming.
        bodyTeam:
            "{name} loses access to {scope} and to every project and chat in it. Direct chats with people they still share a team with stay. Their team API keys stop working and their connected AI apps lose this team. Their past messages and work stay. You can invite them again later.",
        bodyProject:
            "{name} loses access to {scope} and its chat. They stay in the team and keep their other projects. You can add them back later.",
        bodyChat:
            "{name} will no longer see or get messages from {scope}. Past messages stay. You can add them back later.",
        unassign: "Unassign their open work",
        unassignCount:
            "{tasks, plural, one {# open task} other {# open tasks}} and {milestones, plural, one {# milestone} other {# milestones}}",
        unassignHint: "Closed work keeps its assignee.",
        loadingWork: "Checking their open work…",
        confirm: "Remove",
        cancel: "Cancel",
    },
    // Private and Hidden switches of a project or group chat (MIP-1699).
    privacy: {
        privateLabel: "Private",
        privateHint: "People join by asking the owner. The name shows with a lock.",
        hiddenLabel: "Hidden",
        hiddenHint:
            "Only members can see this exists. It is not listed or searchable, and people join by invitation only.",
        hiddenNeedsPrivate: "Turn on Private to hide it.",
        saveFailed: "Could not change this setting. Try again.",
    },
    profileEdit: {
        rename: "Rename",
        save: "Save",
        cancel: "Cancel",
        nameEmpty: "Name cannot be empty.",
        renameError: "Couldn't rename. Please try again.",
        projectNameTaken: "Another project in this team already uses that name.",
        transferOwner: "Transfer ownership",
        transferTitle: "Transfer ownership?",
        transferTeamDescription:
            "You'll become a regular member. Only owners can rename or transfer ownership again.",
        transferProjectDescription: "You'll become a regular member of this project.",
        transferGMDescription: "You'll become a regular member of this group.",
        transferPickMember: "Pick a member to receive ownership",
        transferConfirm: "Transfer",
        transferError: "Couldn't transfer ownership. Please try again.",
        noOtherMembers: "No other members to transfer ownership to.",
        // Break-glass recovery for a team whose owner is absent. Only an
        // editor sees these. The button is one word with no context, so
        // `claimConfirmWindow` in the confirm modal carries the whole
        // expectation — that this is slow, and that the owner is told.
        // Without it "Request ownership" reads as escalate-now.
        claimConfirmTitle: "Request ownership of this team?",
        claimDescription:
            "Use this when the owner has left or stopped responding. They're notified straight away and can approve or decline.",
        claimConfirmWindow:
            "If they do neither within {days} days, you'll be able to take ownership yourself. Everyone in the team is told when that happens.",
        claimConfirmSend: "Send request",
        claimError: "Couldn't send the request. Please try again.",
        claimRequest: "Request ownership",
        claimPendingTitle: "Ownership request pending",
        claimWaiting:
            "Waiting for the owner. You can take ownership on {date} if they don't reply.",
        claimReady: "The owner didn't reply. You can now take ownership of this team.",
        claimFinalize: "Take ownership",
        claimOtherPending:
            "Another editor has requested ownership of this team. The owner has until {date} to respond.",
        claimCooldown: "The owner declined your request. You can ask again after {date}.",
    },
    empty: {
        noResults: "No results",
    },
    errors: {
        generic: "Something went wrong. Please try again.",
        network: "Network error. Check your connection and try again.",
        unauthorized: "You're not signed in.",
        forbidden: "You don't have permission to do that.",
        notFound: "Not found.",
    },
    validation: {
        required: "This field is required",
        tooShort: "Too short",
        tooLong: "Too long",
        invalid: "Invalid value",
    },
    ui: {
        moreMenu: {
            ariaLabel: "More options",
        },
        colorScheme: {
            switchTheme: "Switch Theme",
        },
        fileUpload: {
            uploadingDefault: "Uploading…",
            pending: "Pending",
            uploading: "Uploading",
            uploadingDroppedFiles: "Uploading dropped files…",
            uploadingFilesOne: "Uploading {count} file…",
            uploadingFilesOther: "Uploading {count} files…",
        },
        fileSize: {
            limitExceededTitle: "File size limit ({label}) exceeded",
            overflowMore: "+ {count} more",
        },
        emoji: {
            reaction: "Emoji Reaction",
            singleReacted: "{names} reacted",
            multipleReacted: "{names} and more reacted",
            moreLabel: "+{count} more",
        },
        // Click-to-copy chips / inline labels (e.g. CopyableTaskId).
        // `copied` swaps in for `clickToCopy` for the brief feedback
        // window after a successful clipboard write.
        copy: {
            clickToCopy: "Click to copy",
            copied: "Copied!",
            copyLabel: "Copy {thing}",
            copyFailed: "Could not copy. Select the text and copy it by hand.",
        },
    },
    initialLoad: {
        loading: "Loading",
        switchingTeam: "Switching team…",
        preparingWorkspace: "Preparing your workspace",
        takingLonger: "Taking longer than expected?",
        // Shown after 5 s on the boot screen while the workspace is still
        // loading. It must not claim the session expired: that is only
        // true when AuthContext signs the user out, and that redirects.
        stillConnecting:
            "Still connecting to the server. On a slow connection this can take a moment.",
        reload: "Reload",
        // Shown instead of the two lines above when the device is
        // offline — blaming the session there is wrong, and sign-in
        // can't submit without a network anyway.
        offlineTitle: "You're offline",
        offlineBody:
            "Genos can't reach the server right now. It will pick up on its own as soon as your connection returns.",
    },
    modalView: {
        // Chrome button beside the preview's ✕: leave the quick-look and
        // open the entity's own page. Only shown when the surface that
        // opened the preview supplied a navigation action.
        openFullPage: "Move to page",
        chatUnavailable: "This chat isn't available.",
        noMessagesYet: "No messages to display yet.",
        threadEmpty: "This thread is empty or unavailable.",
        chatLoadFailed: "Failed to load this chat.",
        loadingChat: "Loading…",
        loadingThread: "Loading thread…",
        taskUnavailable: "This task isn't available.",
        taskLoadFailed: "Failed to load this task.",
        loadingTask: "Loading…",
        noteUnavailable: "This note isn't available.",
        noteLoadFailed: "Failed to load this note.",
        loadingNote: "Loading…",
        milestoneUnavailable: "This milestone isn't available.",
        milestoneLoadFailed: "Failed to load this milestone.",
        loadingMilestone: "Loading…",
        todoUnavailable:
            "This todo couldn't be found — it may have been deleted or belong to another user.",
        loadingTodos: "Loading…",
    },
    sessionSuperseded: {
        title: "Switched to another team",
        // `{team}` is the team now signed in via another browser tab.
        body: "You signed in to {team} in another tab. Only one team can be active per browser, so this tab is out of date. Reload to continue.",
        reload: "Reload",
        fallbackTeam: "another team",
    },
    editor: {
        send: "Send",
        sendAriaLabel: "Send message",
        removeBlock: "Remove block",
        resetType: "Reset Type",
        // The copy button on a code block (MIP-3039); "copied" and "could not copy" reuse `ui.copy`.
        copyCode: "Copy code",
        // A link to ONE block or comment of a note (MIP-146).
        noteLink: {
            copyBlockLink: "Copy link to block",
            copyCommentLink: "Copy link to comment",
            copied: "Link copied",
            copyFailed: "Couldn't copy the link.",
            blockNotFound: "That block is no longer in this note.",
            commentNotFound: "That comment is no longer in this note.",
        },
        placeholderEmpty: "Start typing...",
        placeholderDefault: "Type something...",
        placeholderHeading: "Custom heading placeholder",
        wrapAll: "Wrap all content",
        unwrapAll: "Unwrap all content",
        wrapCode: "Wrap code blocks",
        unwrapCode: "Unwrap code blocks only",
        showComments: "Show comments",
        hideComments: "Hide comments",
        emoji: "Emoji",
        attachFile: "Attach image or file",
        gif: "GIF",
        meetSlashTitle: "Google Meet link",
        meetSlashDescription: "Make a link and put it in the message",
        gifSlashDescription: "Search GIPHY and insert a GIF",
        gifSlashGroup: "Media",
        gifSearchPlaceholder: "Search GIFs…",
        gifNotConfigured: "GIF search isn't configured on this server (missing GIPHY key).",
        gifNoResults: "No GIFs found.",
        gifLoadMore: "Load more",
        gifLoading: "Loading…",
        gifAttribution: "Powered by GIPHY",
        emojiTypingHint: ":+typing",
        // The names a screen reader says for the boxes a person types into (MIP-4136).
        descriptionBoxName: "Description",
        commentBoxName: "Comment",
        askGenosSelection: "Ask Genos about the selected text",
        emojiGroup: "Emoji",
        teamEmojiGroup: "Team Emoji",
        loadingComments: "Loading comments...",
        couldNotLoadComments: "Could not load comments.",
        // Our custom "show all comments" sidebar (opened by the top-right
        // comment button on the note editors). Read-only lens over the
        // editor's existing threads; clicking a row opens that thread's
        // floating card.
        commentsSidebar: {
            title: "Comments",
            titleWithCount: "Comments ({count})",
            empty: "No comments yet. Select text and add a comment to start a thread.",
            emptyComment: "(no text)",
            unknownAuthor: "Unknown",
            resolved: "Resolved",
            replies: "{count, plural, one {# reply} other {# replies}}",
            justNow: "just now",
            minutesAgo: "{count, plural, one {# minute ago} other {# minutes ago}}",
            hoursAgo: "{count, plural, one {# hour ago} other {# hours ago}}",
            daysAgo: "{count, plural, one {# day ago} other {# days ago}}",
        },
        imageAttachment: "Image attachment",
        blockNoteImage: "BlockNote image",
        attachmentUploadFailed: "Attachment Upload Failed",
        taskBodyAttachmentUploadFailed: "Task BodyAttachment Upload Failed",
        fileSizeExceeded: 'File "{name}" exceeds the {label} limit',
        alertType: "Alert Type",
        alertBlock: "Alert",
        alertWarning: "Warning",
        alertError: "Error",
        alertInfo: "Info",
        alertSuccess: "Success",
        aiAppName: "AI app",
        aiAppHint: "Whichever of yours opens this task",
        aiAppHintNote: "Whichever of yours opens this note",
        aiAppHintChat: "Whichever of yours reads this chat",
        aiAppNotAsked: "Your AI app was not asked. Reply with @AI app to try again.",
        mentionYou: "You",
        mentionMemberCount: "{count, plural, one {# member} other {# members}}",
        mentionGroupFallback: "group",
        // Kind subtitles for the agent-input mention dropdown, for the
        // kinds the BlockNote `#` menu has no row for (people, groups as a
        // bare kind word, todos, and DM/MDM chats). The task/note/project/
        // GM-chat subtitles reuse the `hash*` keys below so the two menus
        // read word-for-word alike.
        mentionPerson: "Person",
        mentionGroupLabel: "Group",
        mentionTodo: "Todo",
        mentionDirectMessage: "Direct message",
        mentionMultiDm: "Group DM",
        hashTask: "Task · {id}",
        hashTaskProject: "Task · {id} · {project}",
        hashMilestone: "Milestone · {id}",
        hashMilestoneProject: "Milestone · {id} · {project}",
        hashNote: "Note",
        hashTaskNote: "Task note",
        hashChatNote: "Chat note",
        hashSharedNote: "Shared note",
        hashTeamNote: "Team note",
        hashMyNote: "My note",
        hashGroupChat: "Group chat",
        hashProject: "Project",
        hashNoteFallback: "note",
        hashChatFallback: "chat",
        hashProjectFallback: "project",
        delete: "Delete",
        colors: "Colors",
        download: "Download",
        imagePreviewAlt: "preview",
        imagePreviewTitle: "Image preview",
    },
    featureError: {
        title: "Something went wrong in {feature}.",
        recovery: "Switch to another tab to keep working, or refresh the page.",
    },
    // Shown after an @mention of someone who can't reach the surface.
    nonMemberMention: {
        body: "{names} can't see this — they're not in {scope}.",
        add: "Add them",
        share: "Share it",
        bodyShare: "{names} can't see this — {scope} isn't shared with them.",
        notNotified: "{names} weren't notified: they're not in {scope}.",
        addToChannel: "Add to channel",
        addToProject: "Add to project",
        thisChat: "this chat",
        dismiss: "Dismiss",
    },
} as const;
