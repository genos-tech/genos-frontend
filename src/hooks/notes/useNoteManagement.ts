import {
    Dispatch,
    SetStateAction,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { NoteService } from "../../db/services/note.service";
import { DatabaseUtils } from "../../db/utils/database";
import type { NoteChangedDetail } from "../../features/agentQA/noteWriteTools";
import { createEmptyChatNote } from "../../features/notes/chat-notes/services/createEmptyChatNote";
import { deleteChatNote } from "../../features/notes/chat-notes/services/deleteChatNote";
import { loadChatNoteMeta } from "../../features/notes/chat-notes/services/loadChatNoteMeta";
import { loadChatNotesByChatId } from "../../features/notes/chat-notes/services/loadChatNotesByChatId";
import { moveChatNote as moveChatNoteApi } from "../../features/notes/chat-notes/services/moveChatNote";
import { addNote } from "../../features/notes/common/services/addNote";
import { bumpVersionsHead } from "../../features/notes/common/services/bumpVersionsHead";
// NOTE: `applyNoteBodyToYjs` is imported DYNAMICALLY at its single call
// site below, not here. Its module statically pulls @blocknote/core,
// @blocknote/core/yjs, @hocuspocus/provider and yjs — i.e. the whole
// ~724 kB gzip vendor-editor chunk — and this hook is reachable from
// App.tsx through useServiceInitialization, so a static import puts
// that chunk in the entry's critical path for every page load,
// including signin. See vite.config.ts' manualChunks comments.
import { deleteNoteRole } from "../../features/notes/common/services/deleteNoteRole";
import {
    dataImageWarnings,
    externalizeDataUriImages,
    withoutDataUriImages,
    type DataUriImageReport,
} from "../../features/notes/common/services/importDataUriImages";
import { loadNoteRoles } from "../../features/notes/common/services/loadNoteRoles";
import { loadNoteVersions } from "../../features/notes/common/services/loadNoteVersions";
import { loadSharedNotesMeta } from "../../features/notes/common/services/loadSharedNotesMeta";
import { loadSpecificNote } from "../../features/notes/common/services/loadSpecificNote";
import { noteEditedKey } from "../../features/notes/common/services/noteEditedAt";
import {
    putNoteBody,
    uploadNoteAsset,
    type NoteWriteTarget,
} from "../../features/notes/common/services/noteImportWrites";
import { restoreNoteVersion as restoreNoteVersionApi } from "../../features/notes/common/services/restoreNoteVersion";
import { updateNoteRole } from "../../features/notes/common/services/updateNoteRole";
import { folderChain } from "../../features/notes/common/utils/folderChain";
import { emitNoteDeleted } from "../../features/notes/common/utils/noteDeleted";
import { isNotePaneVisible } from "../../features/notes/common/utils/notePaneVisibility";
import { bumpNoteResync, NoteResyncCounts } from "../../features/notes/common/utils/noteResync";
import {
    bucketFromNoteType,
    noteTypeFromBucket,
    toBackendNoteType,
} from "../../features/notes/common/utils/noteTypeAlias";
import { requestSidebarReveal } from "../../features/notes/common/utils/sidebarReveal";
import {
    addNoteFavorite,
    FavoriteNotesMetaResponse,
    loadFavoriteNotesMeta,
    removeNoteFavorite,
    setFolderFavorite,
} from "../../features/notes/favorite-notes/services";
import { createEmptyMyNote } from "../../features/notes/my-notes/services/createEmptyMyNote";
import { createMyNoteFolder as createMyNoteFolderApi } from "../../features/notes/my-notes/services/createMyNoteFolder";
import { deleteMyNote } from "../../features/notes/my-notes/services/deleteMyNote";
import { deleteMyNoteFolder as deleteMyNoteFolderApi } from "../../features/notes/my-notes/services/deleteMyNoteFolder";
import { loadMyNoteFolders } from "../../features/notes/my-notes/services/loadMyNoteFolders";
import { loadMyNoteMeta } from "../../features/notes/my-notes/services/loadMyNoteMeta";
import { moveMyNoteToFolder as moveMyNoteToFolderApi } from "../../features/notes/my-notes/services/moveMyNoteToFolder";
import { updateMyNoteFolder as updateMyNoteFolderApi } from "../../features/notes/my-notes/services/updateMyNoteFolder";
import {
    loadRecentNotesMeta,
    RecentNotesMetaResponse,
    recordNoteOpen as recordNoteOpenApi,
} from "../../features/notes/recent-notes/services";
import { createEmptyTaskNote } from "../../features/notes/task-notes/services/createEmptyTaskNote";
import { deleteTaskNote } from "../../features/notes/task-notes/services/deleteTaskNote";
import { loadTaskNoteMeta } from "../../features/notes/task-notes/services/loadTaskNoteMeta";
import { moveTaskNote as moveTaskNoteApi } from "../../features/notes/task-notes/services/moveTaskNote";
import {
    CreateTeamFolderInput,
    createTeamNoteFolder as createTeamNoteFolderApi,
} from "../../features/notes/team-notes/services/createTeamNoteFolder";
import {
    DeleteTeamFolderResult,
    deleteTeamNoteFolder as deleteTeamNoteFolderApi,
} from "../../features/notes/team-notes/services/deleteTeamNoteFolder";
import { loadTeamNoteFolders } from "../../features/notes/team-notes/services/loadTeamNoteFolders";
import { loadTeamNotesMeta } from "../../features/notes/team-notes/services/loadTeamNotesMeta";
import { updateTeamNoteFolder as updateTeamNoteFolderApi } from "../../features/notes/team-notes/services/updateTeamNoteFolder";
import { onTaskTouched } from "../../features/tasks/services/taskEvents";
import { fmt, getMessages } from "../../i18n";
import type { ToolResultNoteFolderRef } from "../../services/agentApi";
import { forceDeleteNote } from "../../services/forceDelete";
import { trackOnce } from "../../services/pending/inFlightStore";
import { syncStatus, type NoteListScope } from "../../services/syncStatus";
import { UserProps } from "../../types/admin";
import {
    ChatNoteMetaProps,
    ChatNoteMetaTreeNode,
    ChatNoteProps,
    MyNoteFolderForest,
    MyNoteFolderProps,
    MyNoteMetaProps,
    MyNoteMetaTreeNode,
    MyNoteProps,
    NoteFolderVisibility,
    NoteRoleMember,
    NoteVersionMeta,
    SharedNoteMetaProps,
    SharedNoteMetaTreeNode,
    TaskNoteMetaProps,
    TaskNoteMetaTreeNode,
    TaskNoteProps,
    TeamNoteFolderForest,
    TeamNoteFolderProps,
    TeamNoteMetaProps,
} from "../../types/notes";
import { coalesceInFlight } from "../../utils/coalesceInFlight";
import { keepIfEqual } from "../../utils/keepIfEqual";
import { smoothScrollBehavior } from "../../utils/motion";
import {
    buildChatNoteTree,
    buildMyNoteFolderForest,
    buildMyNoteTree,
    buildSharedNoteTree,
    buildTaskNoteTree,
    collectDescendantFolderIds,
    collectFolderAncestorIds,
    collectNoteDescendantIds,
    parentAfterMove,
} from "../../utils/note";
import { initCurrentChatNoteChain, updataChatNoteChain } from "./chatNote";
import { initCurrentMyNoteChain, updataMyNoteChain } from "./myNote";
import { updataTaskNoteChain } from "./taskNote";
import { ChatPanelNoteApi, useChatPanelNote } from "./useChatPanelNote";
import {
    cacheFetchedNote,
    fillNoteCache,
    getCachedNote,
    removeFromNoteCache,
    upsertNoteCache,
} from "./useNoteData";
import { NoteBucket, NoteTabsApi, noteToTab, tabIdFor, useNoteTabs } from "./useNoteTabs";

// The note families the agent's write tools report (`note_type` on a
// create_note / update_note result). Team and shared notes come back as
// "personal": they are personal-table rows.
type AgentWrittenNoteType = "personal" | "task" | "chat";
const isAgentWrittenNoteType = (t: unknown): t is AgentWrittenNoteType =>
    t === "personal" || t === "task" || t === "chat";

/** Optional overrides for the create-note handlers. Used by markdown
 *  import: `title` replaces the auto-numbered "New … Note (n)" name and
 *  `body` seeds the note with parsed blocks instead of the empty
 *  placeholder paragraph. */
type NoteTabItem = { noteId: number; noteType: number; title: string };

export interface NoteCreateOverrides {
    title?: string;
    body?: unknown[];
    /** Skip opening a notes-page tab for the created note. Used by the
     *  modal-hosted task preview's "New Note" button, which shows the
     *  note by re-targeting the hosting UrlLinkModal instead — a page
     *  tab opened underneath the dialog would just be surprise state
     *  the next time the user visits the notes page. Cache/sidebar
     *  bookkeeping still runs. */
    skipOpenTab?: boolean;
    /** Markdown import (MIP-1946; task and chat notes MIP-1952): after the note is
     *  created and BEFORE its tab opens, upload the body's `data:` images
     *  as note files and rewrite the stored body to point at them, so a
     *  Google Docs export does not leave a multi-MB body behind. Writing
     *  before the editor first opens is what makes the REST write enough:
     *  a never-opened note's Yjs doc is still empty and seeds from it. */
    dataImages?: {
        uploadLimitBytes: number | null;
        onReport?: (report: DataUriImageReport) => void;
    };
}

/**
 * A note the route (or a click) asked for that could not be opened while nothing
 * else is open (MIP-1307). The toast for it lasts 8 s; this is what the note
 * pane keeps saying afterwards instead of "No Note Selected".
 */
export type NoteOpenFailure = {
    /** The type as the caller passed it (1 my, 2 task, 3 chat, 4 shared, 8 team). */
    noteType: number;
    noteId: number;
    /** `not_found`: the API answered 404, so Retry could never succeed. `forbidden`: 403, the
     *  note exists and the user has no role on it: the pane offers the access request
     *  (MIP-1330), which no tab can because none opens for a note that could not be read. */
    reason: "failed" | "not_found" | "forbidden";
    /** A Retry is in flight. */
    retrying: boolean;
};

/** The lists loaded on demand, one request each. */
export type NoteListName =
    | "my"
    | "myFolders"
    | "task"
    | "chat"
    | "shared"
    | "teamFolders"
    | "team";
const OWN_NOTE_LISTS: readonly NoteListName[] = ["my", "myFolders", "task", "chat"];
const SHARED_NOTE_LISTS: readonly NoteListName[] = ["shared", "teamFolders", "team"];
/** A personal note link says "my", "shared" or "team": any of those lists may hold it. */
const PERSONAL_NOTE_LISTS: readonly NoteListName[] = ["my", "shared", "team"];

/** How long after a failed note-list load the one retry goes out. */
export const NOTE_LIST_RETRY_MS = 5000;

/** The same function, with the top bar up while its promise is unsettled (MIP-2765 / MIP-2919),
 *  and never twice at once for the same arguments: a double click made two notes (MIP-4239). */
const oneNoteAtATime =
    <A extends unknown[], R>(kind: string, fn: (...args: A) => Promise<R>) =>
    (...args: A): Promise<R> =>
        trackOnce(`note-create:${kind}:${JSON.stringify(args)}`, () => fn(...args));

export interface NoteManagementState {
    // New tab strip API (synchronous; replaces the legacy
    // tabItems/selectedTabIndex/loadNote dance).
    tabsApi: NoteTabsApi;
    // Isolated chat-page note panel state (used by ChatNotePanel and
    // ThreadChatPaneHeader; never touches notes-home tabs).
    chatPanelApi: ChatPanelNoteApi;

    // Note type and tabs
    currentNoteType: number;
    setCurrentNoteType: (type: number) => void;
    tabItems: NoteTabItem[];
    setTabItems: (items: NoteTabItem[]) => void;
    selectedTabIndex: number;
    setSelectedTabIndex: (index: number) => void;

    // Chat notes
    currentChatNote: ChatNoteProps | null;
    setCurrentChatNote: Dispatch<SetStateAction<ChatNoteProps | null>>;
    chatNoteMeta: ChatNoteMetaProps[];
    setChatNoteMeta: Dispatch<SetStateAction<ChatNoteMetaProps[]>>;
    currentChatNoteChain: ChatNoteMetaTreeNode[] | undefined;
    setCurrentChatNoteChain: (chain: ChatNoteMetaTreeNode[]) => void;
    getChatNoteMeta: () => Promise<boolean>;

    // Task notes
    currentTaskNote: TaskNoteProps | null;
    setCurrentTaskNote: Dispatch<SetStateAction<TaskNoteProps | null>>;
    taskNoteMeta: TaskNoteMetaProps[];
    setTaskNoteMeta: Dispatch<SetStateAction<TaskNoteMetaProps[]>>;
    currentTaskNoteChain: TaskNoteMetaTreeNode[] | undefined;
    setCurrentTaskNoteChain: (chain: TaskNoteMetaTreeNode[]) => void;
    getTaskNoteMeta: () => Promise<boolean>;

    // My notes
    currentMyNote: MyNoteProps | null;
    setCurrentMyNote: (note: MyNoteProps | null) => void;
    myNoteMeta: MyNoteMetaProps[];
    setMyNoteMeta: (meta: MyNoteMetaProps[]) => void;
    // Title/timestamp sync for a personal-backed note, applied to
    // whichever of the My / Shared / Team lists holds it.
    patchPersonalNoteMeta: (noteId: number, title: string, tsUpdated: string) => void;
    currentMyNoteChain: MyNoteMetaTreeNode[] | undefined;
    setCurrentMyNoteChain: (chain: MyNoteMetaTreeNode[]) => void;
    getMyNoteMeta: () => Promise<boolean>;

    // My-note sidebar folders (user-created organization layer).
    // Folders never appear in tabs/search/recents — they only shape
    // the My Notes sidebar section.
    myNoteFolders: MyNoteFolderProps[];
    myNoteFolderForest: MyNoteFolderForest;
    getMyNoteFolders: () => Promise<void>;
    /** Load the note lists once per team, when something is about to read them (MIP-2725). */
    ensureNoteLists: (options?: { withShared?: boolean }) => Promise<void>;
    /** Open this task's note, or make one when it has none. Asks the server which. */
    openOrCreateTaskNote: (projectId: number, taskId: number, title?: string) => Promise<void>;
    /** The lists were asked for, so the change refresh keeps them current. */
    /** Loads the list(s) a link to a note of this kind is looked up in. */
    ensureLinkedNoteList: (noteKind: string) => Promise<void>;
    noteListWanted: (name: NoteListName) => boolean;
    createMyNoteFolder: (name: string, parentFolderId: number | null) => Promise<void>;
    renameMyNoteFolder: (folderId: number, name: string) => Promise<void>;
    // Returns false when the move was rejected (e.g. into own descendant).
    moveMyNoteFolder: (folderId: number, newParentFolderId: number | null) => Promise<boolean>;
    deleteMyNoteFolder: (folderId: number) => Promise<void>;
    moveMyNoteToFolder: (noteId: number, folderId: number | null) => Promise<void>;
    isFolderExpanded: (folderId: number) => boolean;
    toggleFolderExpanded: (folderId: number) => void;
    expandFolder: (folderId: number) => void;

    // Sidebar DnD re-anchors: move a task/chat note (and its descendant
    // subtree, cascaded server-side) to a different task / channel.
    moveTaskNoteToTask: (noteId: number, projectId: number, taskId: number) => Promise<void>;
    moveChatNoteToChat: (
        noteId: number,
        chatType: number,
        channelId: string | number
    ) => Promise<void>;

    // Note deletion by id: the sidebar "⋯" row menu and the note header both use these.
    // Resolves to false when blocked because the note still has child notes, or when the
    // server did not delete it. `onHasSubNotes` is called when the server says it has sub-notes.
    deleteMyNoteById: (noteId: number, onHasSubNotes?: () => void) => Promise<boolean>;
    deleteTaskNoteById: (noteId: number, onHasSubNotes?: () => void) => Promise<boolean>;
    deleteChatNoteById: (noteId: number, onHasSubNotes?: () => void) => Promise<boolean>;
    /** "Delete permanently" (MIP-1584/1937): the owner's real delete, no recovery. Rejects with
     *  `ForceDeleteError` (403 not the owner, 409 `has_children`) so the dialog can say why. */
    forceDeleteNoteById: (family: AgentWrittenNoteType, noteId: number) => Promise<void>;

    // Favorite notes
    favoriteNotes: FavoriteNotesMetaResponse | null;
    setFavoriteNotes: (notes: FavoriteNotesMetaResponse | null) => void;
    favoriteNoteIds: Set<string>;
    getFavoriteNotesMeta: () => Promise<void>;
    // Starred note folders (MIP-747).
    isFolderFavorited: (folderId: number) => boolean;
    toggleFolderFavorite: (folderId: number) => Promise<void>;
    // Open a folder's sidebar space, unfold its ancestors and flash it.
    revealFolder: (folderId: number, space: "my" | "team") => void;
    highlightedFolderId: number | null;
    toggleFavorite: (noteId: number, noteType: number) => Promise<boolean>;
    isNoteFavorited: (noteId: number, noteType: number) => boolean;

    // Recent notes
    recentNotes: RecentNotesMetaResponse | null;
    setRecentNotes: (notes: RecentNotesMetaResponse | null) => void;
    getRecentNotesMeta: () => Promise<void>;
    recordNoteOpen: (noteId: number, noteType: number) => Promise<void>;

    // Note role management (sharing)
    currentNoteMembers: NoteRoleMember[];
    setCurrentNoteMembers: (members: NoteRoleMember[]) => void;
    loadNoteMembers: (noteType: number, noteId: number) => Promise<void>;
    grantNoteRole: (
        noteType: number,
        noteId: number,
        targetUserId: string,
        roleId: number
    ) => Promise<void>;
    revokeNoteRole: (noteType: number, noteId: number, targetUserId: string) => Promise<void>;

    // Note version history
    currentNoteVersions: NoteVersionMeta[];
    /** Which note that list is (`noteEditedKey`), or null. */
    currentNoteVersionsKey?: string | null;
    /** The latest version-list request failed (so `currentNoteVersions` may be empty or stale). */
    currentNoteVersionsFailed?: boolean;
    setCurrentNoteVersions: (versions: NoteVersionMeta[]) => void;
    loadNoteVersionsFor: (noteType: number, noteId: number) => Promise<void>;
    // Optimistic head update after the local user saves. If the head is
    // by `myself` and within the coalesce window, bumps its tsUpdatedAt;
    // otherwise prepends a synthetic head so the chip flips to "just now
    // by me" without waiting for the next full refresh.
    bumpNoteVersionsHead: (noteType: number, noteId: number) => void;
    restoreNoteVersion: (noteType: number, noteId: number, versionNo: number) => Promise<boolean>;
    // Bumped by `restoreNoteVersion` to force `useNoteEditorCore`'s
    // identity-based resync branch to fire even though the note's
    // noteType/noteId didn't change. Counted PER NOTE: consumers pass
    // `noteResyncSignal(noteResync, note)` as the `resyncSignal` prop of
    // that note's editor hook and editor.
    noteResync: NoteResyncCounts;

    // Shared-with-me personal notes (drives the noteType=4 sidebar bucket)
    // Team Notes — the shared "general" space. Notes here are personal
    // notes (noteType 1) whose FOLDER carries the ACL, so they open
    // through the same tabs/editor path as My Notes; only the sidebar
    // bucket differs.
    teamNoteFolders: TeamNoteFolderProps[];
    teamNoteFolderForest: TeamNoteFolderForest;
    teamNoteMeta: TeamNoteMetaProps[];
    teamNoteMetaTree: MyNoteMetaTreeNode[];
    getTeamNoteFolders: () => Promise<boolean>;
    getTeamNoteMeta: () => Promise<boolean>;
    createTeamNoteFolder: (input: CreateTeamFolderInput) => Promise<TeamNoteFolderProps | null>;
    renameTeamNoteFolder: (folderId: number, name: string) => Promise<void>;
    setTeamNoteFolderVisibility: (
        folderId: number,
        visibility: NoteFolderVisibility | null
    ) => Promise<void>;
    moveTeamNoteFolder: (folderId: number, newParentFolderId: number | null) => Promise<boolean>;
    deleteTeamNoteFolder: (folderId: number) => Promise<DeleteTeamFolderResult>;

    sharedNoteMeta: SharedNoteMetaProps[];
    setSharedNoteMeta: (meta: SharedNoteMetaProps[]) => void;
    sharedNoteMetaTree: SharedNoteMetaTreeNode[];
    getSharedNoteMeta: () => Promise<boolean>;

    // Visibility states
    isTaskNoteVisible: boolean;
    setIsTaskNoteVisible: (visible: boolean) => void;
    // What the task page should ACTUALLY render: the flag above is the
    // user's intent, this is intent AND a note to show. Every task-page
    // host must gate its note pane on this one — see `isNotePaneVisible`
    // for why an empty pane is unclosable.
    isTaskNotePaneVisible: boolean;
    isTaskVisibleInNote: boolean;
    setIsTaskVisibleInNote: (visible: boolean) => void;

    // Note metadata trees (derived from the meta arrays — no setters)
    myNoteMetaTree: MyNoteMetaTreeNode[];
    taskNoteMetaTree: TaskNoteMetaTreeNode[];
    chatNoteMetaTree: ChatNoteMetaTreeNode[];
    allNoteIdChains: Record<string, number[]>;
    setAllNoteIdChains: (chains: Record<string, number[]>) => void;

    // Note tree expand/collapse state, lifted out of NoteTreeRenderer so we
    // don't pay one useState + useEffect per rendered node. Chain-driven
    // auto-expand is additive — once opened (auto or manual) a node stays
    // open until the user explicitly collapses it.
    expandNode: (noteType: number, noteId: number) => void;
    isNodeExpanded: (noteType: number, noteId: number) => boolean;
    toggleNodeExpanded: (noteType: number, noteId: number) => void;

    // Note creation functions. `handleCreateNewChatNote` returns the
    // freshly created note so the chat-page panel (which mirrors a
    // separate `chatPanelApi.note` instead of `useNM.currentChatNote`)
    // can pipe it into `chatPanelApi.setNote(...)` — otherwise creating
    // a child note from the chat-page header doesn't repoint the panel
    // at the new note.
    handleCreateNewChatNote: (
        parentNoteId: number | null,
        chatType: number,
        chatId: number,
        isThread: boolean,
        threadId: number,
        chatName?: string,
        opts?: NoteCreateOverrides
    ) => Promise<ChatNoteProps | null>;

    handleCreateNewChatNoteIfNotExist: (
        chatType: number,
        chatId: number,
        isThread: boolean,
        threadId: number,
        chatName?: string
    ) => Promise<void>;

    // Resolves to the created note (mirrors handleCreateNewChatNote) so
    // callers that show it themselves — the modal-hosted task preview —
    // can build its URL; null when creation failed or was skipped.
    handleCreateNewTaskNote: (
        parentNoteId: number | null,
        projectId: number,
        taskId: number | null,
        title?: string,
        opts?: NoteCreateOverrides
    ) => Promise<TaskNoteProps | null>;

    handleCreateNewMyNote: (
        parentNoteId: number | null,
        folderId?: number | null,
        opts?: NoteCreateOverrides
    ) => Promise<boolean>;

    // Note loading function
    loadNote: (noteType: number, noteId: number, nextTabIndex: number) => Promise<void>;
    // The last open that failed with no tab to show (MIP-1307), its Retry, and its reset.
    noteOpenFailure: NoteOpenFailure | null;
    // The note a click is waiting on: it was not in IndexedDB, so it is being fetched, and no tab
    // is open for it yet (MIP-1675). Null the rest of the time, and for an open that resolves from
    // IndexedDB, which is too fast to say anything about.
    openingNote: { noteType: number; noteId: number } | null;
    retryNoteOpen: () => void;
    clearNoteOpenFailure: () => void;

    // Initialize note states
    initializeNoteStates: () => void;
    resetNoteStates: () => void;
    popInitialNote: () => Promise<void>;
}

export const useNoteManagement = (
    myself: UserProps,
    accessToken: string | null
): NoteManagementState => {
    // Initialize NoteService
    const noteService = new NoteService();
    // Note type and tabs
    const [currentNoteType, setCurrentNoteType] = useState<number>(() => {
        const stored = Number(localStorage.getItem("currentNoteType") || "1");
        // 0 was the Home dashboard, which no longer exists. Anyone whose
        // last session ended there has it persisted, and would otherwise
        // boot into a section that renders nothing.
        return stored === 0 ? 1 : stored;
    });
    // New tab API — synchronous tab operations + persistence-driven
    // rehydrate. This is the source of truth going forward; the legacy
    // `tabItems`/`selectedTabIndex` above are kept temporarily for
    // unmigrated consumers and will be removed in a follow-up cleanup.
    const tabsApi = useNoteTabs({ myself, accessToken });

    // Legacy mirrors of the tab strip (`tabItems`, `selectedTabIndex`), DERIVED from `tabsApi` in
    // the same render instead of synced by an effect: the effect cost a second commit of the
    // whole Notes page on every tab change (MIP-1678). Nothing writes them any more, so the
    // setters kept on the returned object are no-ops for the few callers that still hold them.
    const tabItems = useMemo<NoteTabItem[]>(
        () =>
            tabsApi.tabs.map((t): NoteTabItem & Record<string, unknown> => {
                if (t.kind === "my") {
                    return { noteType: 1, noteId: t.noteId, title: t.title };
                }
                if (t.kind === "task") {
                    return {
                        noteType: 2,
                        noteId: t.noteId,
                        projectId: t.projectId,
                        taskId: t.taskId,
                        title: t.title,
                    };
                }
                return {
                    noteType: 3,
                    noteId: t.noteId,
                    chatType: t.chatType,
                    chatId: t.chatId,
                    isThread: t.isThread,
                    threadId: t.threadId,
                    title: t.title,
                };
            }),
        [tabsApi.tabs]
    );
    const selectedTabIndex = useMemo(() => {
        const idx = tabsApi.activeTabId
            ? tabsApi.tabs.findIndex((t) => t.id === tabsApi.activeTabId)
            : -1;
        return idx === -1 ? 0 : idx;
    }, [tabsApi.tabs, tabsApi.activeTabId]);
    const setTabItems = useCallback((_items: NoteTabItem[]) => {}, []);
    const setSelectedTabIndex = useCallback((_index: number) => {}, []);
    // MIP-1307: with a tab open the toast is enough (the pane still shows a note);
    // with none, the failure has to outlive the toast or the pane reads as "nothing
    // was asked for". The ref lets `loadNote` (a plain closure) see the live count.
    const [noteOpenFailure, setNoteOpenFailure] = useState<NoteOpenFailure | null>(null);
    const tabCountRef = useRef(0);
    tabCountRef.current = tabsApi.tabs.length;
    useEffect(() => {
        if (tabsApi.tabs.length > 0) setNoteOpenFailure(null);
    }, [tabsApi.tabs.length]);
    // Every open (and every clear) bumps this; a result only reports if it is still the
    // latest ask, so a slow request for a note the user has since left cannot put an
    // error up for it.
    const openSeqRef = useRef(0);
    const [openingNote, setOpeningNote] = useState<{ noteType: number; noteId: number } | null>(
        null
    );
    const clearNoteOpenFailure = useCallback(() => {
        openSeqRef.current += 1;
        setNoteOpenFailure(null);
        // The request still in flight is no longer the one being waited on.
        setOpeningNote(null);
    }, []);

    // Chat notes
    const [currentChatNote, setCurrentChatNote] = useState<ChatNoteProps | null>(null);
    const [chatNoteMeta, setChatNoteMeta] = useState<ChatNoteMetaProps[]>([]);

    // Isolated chat-panel state. Decoupled from the notes-home tab strip
    // so opening/saving a chat note from a thread chat header never
    // touches `tabsApi.tabs` (root cause of the "snap-back" / "click does
    // nothing" bugs in the legacy architecture).
    const chatPanelApi = useChatPanelNote({
        myself,
        accessToken,
        onMetaRefreshed: (meta) => setChatNoteMeta(meta),
    });
    const [currentChatNoteChain, setCurrentChatNoteChain] = useState<
        ChatNoteMetaTreeNode[] | undefined
    >(undefined);
    const [newlyCreatedChatNotes, setNewlyCreatedChatNotes] = useState<ChatNoteProps[]>([]);

    // Task notes
    const [currentTaskNote, setCurrentTaskNote] = useState<TaskNoteProps | null>(null);
    const [taskNoteMeta, setTaskNoteMeta] = useState<TaskNoteMetaProps[]>([]);
    const [currentTaskNoteChain, setCurrentTaskNoteChain] = useState<
        TaskNoteMetaTreeNode[] | undefined
    >(undefined);
    const [newlyCreatedTaskNotes, setNewlyCreatedTaskNotes] = useState<TaskNoteProps[]>([]);

    // My notes
    const [currentMyNote, setCurrentMyNote] = useState<MyNoteProps | null>(null);
    const [myNoteMeta, setMyNoteMeta] = useState<MyNoteMetaProps[]>([]);
    const [currentMyNoteChain, setCurrentMyNoteChain] = useState<MyNoteMetaTreeNode[] | undefined>(
        undefined
    );
    const [newlyCreatedMyNotes, setNewlyCreatedMyNotes] = useState<MyNoteProps[]>([]);

    // My-note sidebar folders. Empty against an older backend (the
    // loader resolves to []), which degrades the sidebar to the flat
    // folder-less tree.
    const [myNoteFolders, setMyNoteFolders] = useState<MyNoteFolderProps[]>([]);

    // Favorite notes
    const [favoriteNotes, setFavoriteNotes] = useState<FavoriteNotesMetaResponse | null>(null);
    const [favoriteNoteIds, setFavoriteNoteIds] = useState<Set<string>>(new Set());

    // Recent notes
    const [recentNotes, setRecentNotes] = useState<RecentNotesMetaResponse | null>(null);

    // Role members on the currently-opened note
    const [currentNoteMembers, setCurrentNoteMembers] = useState<NoteRoleMember[]>([]);

    // Version history of the currently-opened note. Latest version sits
    // at index 0 (matches the backend's ordering).
    const [currentNoteVersions, setCurrentNoteVersions] = useState<NoteVersionMeta[]>([]);
    const [currentNoteVersionsFailed, setCurrentNoteVersionsFailed] = useState(false);
    // Which note `currentNoteVersions` belongs to, so a failed refresh never keeps another note's list.
    const versionsOfRef = useRef<string | null>(null);
    const [currentNoteVersionsKey, setCurrentNoteVersionsKey] = useState<string | null>(null);
    // The state copy is for readers of the newest row, so a note with no rows needs none: it
    // would only be a re-render that shows nothing.
    const setVersionsOf = (key: string | null, hasRows: boolean) => {
        versionsOfRef.current = key;
        setCurrentNoteVersionsKey(hasRows ? key : null);
    };

    // Monotonic per-note counters that force `useNoteEditorCore` to re-seed
    // local `title`/`body` from `currentNote` even when the note identity
    // hasn't changed — used after a restore, where noteType/noteId stay the
    // same but the body is rewritten under us.
    const [noteResync, setNoteResync] = useState<NoteResyncCounts>({});

    // Shared-with-me personal notes (drives the noteType=4 sidebar bucket)
    const [teamNoteFolders, setTeamNoteFolders] = useState<TeamNoteFolderProps[]>([]);
    const [teamNoteMeta, setTeamNoteMeta] = useState<TeamNoteMetaProps[]>([]);
    const [sharedNoteMeta, setSharedNoteMeta] = useState<SharedNoteMetaProps[]>([]);

    // Visibility states
    const [isTaskNoteVisible, setIsTaskNoteVisible] = useState(false);
    const [isTaskVisibleInNote, setIsTaskVisibleInNote] = useState(false);

    // Note metadata trees — derived from the meta arrays. Previously stored in
    // their own `useState` and re-built by a `useEffect` keyed on the meta
    // dep, which cost an extra commit per meta update (render → effect →
    // setState → re-render). The `useMemo` form computes the tree in the
    // same render, with the same identity stability since meta is mutated
    // via fresh-array setters (`[...prev, item]` / `loadXxxMeta` returns).
    const myNoteMetaTree = useMemo<MyNoteMetaTreeNode[]>(
        () => buildMyNoteTree(myNoteMeta),
        [myNoteMeta]
    );
    // Folder forest for the My Notes sidebar section: nested folders
    // with their filed root notes, plus the unfiled root notes.
    const myNoteFolderForest = useMemo<MyNoteFolderForest>(
        () => buildMyNoteFolderForest(myNoteFolders, myNoteMetaTree),
        [myNoteFolders, myNoteMetaTree]
    );
    const taskNoteMetaTree = useMemo<TaskNoteMetaTreeNode[]>(
        () => buildTaskNoteTree(taskNoteMeta),
        [taskNoteMeta]
    );
    const chatNoteMetaTree = useMemo<ChatNoteMetaTreeNode[]>(
        () => buildChatNoteTree(chatNoteMeta),
        [chatNoteMeta]
    );
    // Team notes reuse the personal builders wholesale: a team note IS a
    // personal note, and `buildMyNoteFolderForest` already surfaces a
    // folder whose parent is missing from the input at the root — which
    // is exactly what a subfolder shared with you but whose parent isn't
    // needs.
    const teamNoteMetaTree = useMemo<MyNoteMetaTreeNode[]>(
        () => buildMyNoteTree(teamNoteMeta),
        [teamNoteMeta]
    );

    const teamNoteFolderForest = useMemo<TeamNoteFolderForest>(
        () =>
            buildMyNoteFolderForest(
                teamNoteFolders,
                teamNoteMetaTree
            ) as unknown as TeamNoteFolderForest,
        [teamNoteFolders, teamNoteMetaTree]
    );

    const sharedNoteMetaTree = useMemo<SharedNoteMetaTreeNode[]>(
        () => buildSharedNoteTree(sharedNoteMeta),
        [sharedNoteMeta]
    );
    const [allNoteIdChains, setAllNoteIdChains] = useState<Record<string, number[]>>({});

    // Lifted note-tree open/closed state. Set of `${noteType}-${noteId}` keys
    // for currently-expanded nodes. Replaces per-row `useState(open)` +
    // `useEffect` in NoteTreeRenderer, which were running once per visible
    // tree node (typically hundreds at heavy scale).
    const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());

    const isNodeExpanded = useCallback(
        (noteType: number, noteId: number) => expandedNodeIds.has(`${noteType}-${noteId}`),
        [expandedNodeIds]
    );

    const toggleNodeExpanded = useCallback((noteType: number, noteId: number) => {
        const key = `${noteType}-${noteId}`;
        setExpandedNodeIds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const expandNode = useCallback((noteType: number, noteId: number) => {
        const key = `${noteType}-${noteId}`;
        setExpandedNodeIds((prev) => {
            if (prev.has(key)) return prev;
            const next = new Set(prev);
            next.add(key);
            return next;
        });
    }, []);

    // Folder expansion shares `expandedNodeIds` under a `folder-` key
    // namespace — folder ids can't collide with the `${noteType}-` note
    // keys, and the sticky auto-expand effect below can add folder keys
    // the same way it adds note keys.
    const isFolderExpanded = useCallback(
        (folderId: number) => expandedNodeIds.has(`folder-${folderId}`),
        [expandedNodeIds]
    );

    const toggleFolderExpanded = useCallback((folderId: number) => {
        const key = `folder-${folderId}`;
        setExpandedNodeIds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const expandFolder = useCallback((folderId: number) => {
        const key = `folder-${folderId}`;
        setExpandedNodeIds((prev) => {
            if (prev.has(key)) return prev;
            const next = new Set(prev);
            next.add(key);
            return next;
        });
    }, []);

    // Chat Note related
    /**
     * Markdown import (MIP-1946/1952): the note was just created WITHOUT its
     * `data:` images; upload them as files of that note (the endpoint of its
     * own kind, so its own ACL applies) and rewrite the stored body to point
     * at them. Mutates `newNote.body`; reports per image through `onReport`.
     */
    const moveImportedImages = async (
        newNote: { noteId: number; body?: unknown },
        noteTitle: string,
        opts: NoteCreateOverrides | undefined,
        target: NoteWriteTarget
    ): Promise<void> => {
        if (!opts?.dataImages || !opts.body || !accessToken) return;
        try {
            const moved = await externalizeDataUriImages({
                body: opts.body,
                uploadLimitBytes: opts.dataImages.uploadLimitBytes,
                placeholderText: (n) =>
                    fmt(getMessages().notes.importMd.imagePlaceholder, { index: n }),
                upload: (file) =>
                    uploadNoteAsset({
                        noteId: newNote.noteId,
                        file,
                        uploaderId: myself.userId,
                        accessToken,
                        target,
                    }),
            });
            if (moved.body !== opts.body) {
                await putNoteBody({
                    myself,
                    noteId: newNote.noteId,
                    title: noteTitle,
                    body: moved.body,
                    accessToken,
                    target,
                });
                newNote.body = moved.body;
            }
            opts.dataImages.onReport?.(moved.report);
        } catch (error) {
            // The note exists, but its images are still the blank
            // placeholders it was created with: say so, per image.
            console.error("Moving imported images out of the note body failed:", error);
            opts.dataImages.onReport?.({
                uploaded: 0,
                bytesBefore: 0,
                bytesAfter: 0,
                warnings: dataImageWarnings(opts.body, "upload-failed"),
            });
        }
    };

    const handleCreateNewChatNote = async (
        parentNoteId: number | null,
        chatType: number,
        chatId: number,
        isThread: boolean,
        threadId: number,
        chatName?: string,
        opts?: NoteCreateOverrides
    ): Promise<ChatNoteProps | null> => {
        if (!accessToken) return null;
        await ensureNoteLists({ withShared: false });

        try {
            const templates = getMessages().notes.create.templates;
            const title =
                opts?.title ??
                fmt(parentNoteId ? templates.childChatNote : templates.newChatNote, {
                    count: newlyCreatedChatNotes.length + 1,
                });
            const newNote = await createEmptyChatNote(
                myself,
                parentNoteId,
                chatType,
                chatId,
                isThread,
                threadId,
                title,
                accessToken,
                opts?.dataImages && opts.body ? withoutDataUriImages(opts.body) : opts?.body
            );

            if (newNote?.noteId) {
                await moveImportedImages(newNote, title, opts, {
                    kind: "chat",
                    chatType,
                    chatId,
                    isThread,
                    threadId,
                });
            }

            if (newNote) {
                const chatNote: ChatNoteProps = { noteType: 3, ...newNote };
                setNewlyCreatedChatNotes([...newlyCreatedChatNotes, chatNote]);
                setCurrentChatNote(chatNote);
                addNote(3, chatNote);
                upsertNoteCache(chatNote);
                tabsApi.openTab(noteToTab(chatNote, myself.teamId));
                recordNoteOpen(chatNote.noteId, 3);

                const freshMeta: ChatNoteMetaProps[] = await loadChatNoteMeta(myself, accessToken);
                if (freshMeta.length > 0) {
                    setChatNoteMeta(freshMeta);
                }
                return chatNote;
            }
            return null;
        } catch (error) {
            console.error("Error creating chat note:", error);
            return null;
        }
    };

    const handleCreateNewChatNoteIfNotExist = async (
        chatType: number,
        chatId: number,
        isThread: boolean,
        threadId: number,
        chatName?: string
    ) => {
        if (!accessToken) return;

        try {
            const chatNotes: ChatNoteProps[] = await loadChatNotesByChatId(
                myself,
                chatType,
                chatId,
                isThread,
                threadId,
                accessToken
            );

            if (chatNotes.length > 0) {
                const newNote = chatNotes[0];
                setCurrentChatNote(newNote);
                addNote(3, newNote);
                upsertNoteCache(newNote);
                tabsApi.openTab(noteToTab(newNote, myself.teamId));
                recordNoteOpen(newNote.noteId, 3);

                const freshMeta: ChatNoteMetaProps[] = await loadChatNoteMeta(myself, accessToken);
                if (freshMeta.length > 0) {
                    setChatNoteMeta(freshMeta);
                }
            } else {
                await handleCreateNewChatNote(
                    null,
                    chatType,
                    chatId,
                    isThread,
                    threadId,
                    chatName
                );
            }
        } catch (error) {
            console.error("Error loading or creating chat note:", error);
        }
    };

    // Before a member has picked a team (a reload or a deep link on a notes URL, signed in but not
    // yet on a team) there is nothing to list: the note endpoints answer `team_id=` with a 400, and
    // the sidebar then showed that as "Couldn't load your notes" (MIP-1651). So the getters below ask
    // for nothing and report nothing, and `useServiceInitialization` loads again when a team appears.
    // They answer `false`, "not loaded", so a change refresh never records a "nothing new" token for
    // a read that did not happen.
    const noTeamYet = !myself.teamId;

    const getChatNoteMeta = async () => {
        if (noTeamYet) return false;
        const loadedNotes: ChatNoteMetaProps[] = await loadChatNoteMeta(myself, accessToken);
        // The loader resolves undefined when the request fails (or there is no
        // token), so a failed refresh keeps the list it has instead of throwing.
        // An EMPTY array is a real answer, not a failure: the endpoint is a full
        // load (team + user only, no `since` checkpoint), so [] means "no notes".
        // A `length > 0` guard here left the last note in the sidebar after its
        // delete (it dates from a first version that read `loadedNotes[0]`).
        // The write keeps the previous array for an equal answer: this runs on
        // the 60 s `#`-mention refresh, and a fresh identity rebuilds the meta
        // tree and re-renders the whole sidebar for nothing.
        // The return value says whether the list was LOADED (even if empty), for the
        // change-driven refresh: it records a "nothing new" token only for a load that
        // worked. Existing callers ignore it.
        if (!Array.isArray(loadedNotes)) return false;
        setChatNoteMeta((prev) => keepIfEqual(prev, loadedNotes));
        return true;
    };

    initCurrentChatNoteChain({
        chatNoteMeta: chatNoteMeta,
        currentChatNoteChain: currentChatNoteChain,
        setCurrentChatNoteChain: setCurrentChatNoteChain,
    });

    updataChatNoteChain({
        currentChatNote: currentChatNote,
        chatNoteMetaTree: chatNoteMetaTree,
        currentChatNoteChain: currentChatNoteChain,
        setCurrentChatNoteChain: setCurrentChatNoteChain,
        allNoteIdChains: allNoteIdChains,
        setAllNoteIdChains: setAllNoteIdChains,
        tabItems: tabItems,
        selectedTabIndex: selectedTabIndex,
    });

    // Task Note related
    const handleCreateNewTaskNote = async (
        parentNoteId: number | null,
        projectId: number,
        taskId: number | null,
        title?: string,
        opts?: NoteCreateOverrides
    ): Promise<TaskNoteProps | null> => {
        if (!accessToken) return null;
        // A list load still in flight would replace the row added below (MIP-2725).
        await ensureNoteLists({ withShared: false });

        try {
            const templates = getMessages().notes.create.templates;
            const noteTitle =
                opts?.title ??
                fmt(parentNoteId ? templates.childTaskNote : templates.newTaskNote, {
                    count: newlyCreatedTaskNotes.length + 1,
                });
            const newNote = await createEmptyTaskNote(
                myself,
                parentNoteId,
                projectId,
                taskId,
                noteTitle,
                accessToken,
                opts?.dataImages && opts.body ? withoutDataUriImages(opts.body) : opts?.body
            );

            if (newNote?.noteId) {
                await moveImportedImages(newNote, noteTitle, opts, { kind: "task" });
            }

            if (newNote) {
                const taskNote: TaskNoteProps = { noteType: 2, ...newNote };
                setNewlyCreatedTaskNotes([...newlyCreatedTaskNotes, newNote]);
                setCurrentTaskNote(taskNote);
                addNote(2, taskNote);
                upsertNoteCache(taskNote);
                if (!opts?.skipOpenTab) {
                    tabsApi.openTab(noteToTab(taskNote, myself.teamId));
                }
                recordNoteOpen(taskNote.noteId, 2);

                // Carry the new Project → Milestone → Task → Subtask
                // hierarchy fields from the create response (now populated
                // by the backend) so the sidebar's `groupTaskNotes` can
                // slot the note into its correct folder immediately —
                // including the human-readable `taskTitle` / `projectName`
                // labels (without these the sidebar falls back to
                // "Task #<id>" / "Project <id>" until the next meta refetch).
                // `title` (the caller-supplied task title) is the last-
                // resort fallback used by the in-task "New Note" button.
                const created = newNote as Partial<TaskNoteMetaProps>;
                setTaskNoteMeta((prev) => [
                    {
                        noteType: taskNote.noteType,
                        noteId: taskNote.noteId,
                        parentNoteId: taskNote.parentNoteId,
                        projectId: taskNote.projectId,
                        taskId: taskNote.taskId,
                        projectName: created.projectName,
                        taskTitle: created.taskTitle ?? title,
                        // Carry the human-readable id so the sidebar's
                        // task-folder label renders "<code>-<n>"
                        // immediately. Falls back via
                        // `formatTaskDisplayId` to "#<taskId>" when the
                        // create response didn't populate it.
                        displayId: created.displayId,
                        title: taskNote.title,
                        tsUpdated: taskNote.tsUpdated,
                        parentTaskId: created.parentTaskId,
                        parentTaskTitle: created.parentTaskTitle,
                        parentTaskDisplayId: created.parentTaskDisplayId,
                        parentTaskIsMilestone: created.parentTaskIsMilestone,
                        // Every task above the note's own, root first (MIP-1667): the sidebar nests
                        // the new note's folder inside its parent's with it.
                        ancestors: created.ancestors,
                        isMilestone: created.isMilestone,
                        milestoneId: created.milestoneId,
                        milestoneTitle: created.milestoneTitle,
                    },
                    ...prev,
                ]);
                return taskNote;
            }
        } catch (error) {
            console.error("Error creating task note:", error);
        }
        return null;
    };

    // "Open note" on a task. The list may not be loaded yet (MIP-2725), and an empty one
    // must not read as "this task has no note": that would make a second note.
    const openOrCreateTaskNote = async (projectId: number, taskId: number, title?: string) => {
        if (noTeamYet) return;
        const loaded: TaskNoteMetaProps[] = await loadTaskNoteMeta(myself, accessToken);
        if (!Array.isArray(loaded)) return;
        const own = loaded.filter((n) => Number(n.taskId) === Number(taskId));
        const note = own.find((n) => !n.parentNoteId) ?? own[0];
        if (!note) {
            await handleCreateNewTaskNote(null, projectId, taskId, title);
            return;
        }
        tabsApi.openTab({
            kind: "task",
            noteType: 2,
            noteId: note.noteId,
            projectId: note.projectId,
            taskId: note.taskId,
            id: `task-${note.noteId}`,
            title: note.title,
            teamId: myself.teamId,
        });
    };

    const getTaskNoteMeta = async () => {
        if (noTeamYet) return false;
        const loadedNotes: TaskNoteMetaProps[] = await loadTaskNoteMeta(myself, accessToken);
        // See getChatNoteMeta: undefined on a failed request, [] is a real answer.
        // Returns whether the list was loaded, as `getChatNoteMeta` does.
        if (!Array.isArray(loadedNotes)) return false;
        setTaskNoteMeta((prev) => keepIfEqual(prev, loadedNotes));
        return true;
    };

    updataTaskNoteChain({
        currentTaskNote: currentTaskNote,
        taskNoteMetaTree: taskNoteMetaTree,
        currentTaskNoteChain: currentTaskNoteChain,
        setCurrentTaskNoteChain: setCurrentTaskNoteChain,
        allNoteIdChains: allNoteIdChains,
        setAllNoteIdChains: setAllNoteIdChains,
        tabItems: tabItems,
        selectedTabIndex: selectedTabIndex,
    });

    // My Note related
    const handleCreateNewMyNote = async (
        parentNoteId: number | null,
        folderId: number | null = null,
        opts?: NoteCreateOverrides
    ): Promise<boolean> => {
        if (!accessToken) return false;
        await ensureNoteLists({ withShared: false });

        // Which sidebar space the note belongs to. A folder id alone
        // can't tell us — a My Notes folder id and a Team Notes folder
        // id are drawn from the same sequence — so ask the loaded team
        // folder list. Without this the note lands in My Notes state
        // locally even though the server filed it in the team space,
        // and it only appears in the right section after a reload.
        // A sub-note carries no folder: it is in the space its parent is in (MIP-2872).
        const isTeam =
            (folderId != null && teamNoteFolders.some((f) => f.folderId === folderId)) ||
            (parentNoteId != null && teamNoteMeta.some((n) => n.noteId === parentNoteId));
        const bucket: NoteBucket = isTeam ? "team" : "my";

        try {
            const templates = getMessages().notes.create.templates;
            const defaultTitleTemplate = isTeam
                ? parentNoteId
                    ? templates.childTeamNote
                    : templates.newTeamNote
                : parentNoteId
                  ? templates.childMyNote
                  : templates.newMyNote;
            const noteTitle =
                opts?.title ??
                fmt(defaultTitleTemplate, {
                    count: newlyCreatedMyNotes.length + 1,
                });
            const newNote = await createEmptyMyNote(
                myself,
                parentNoteId,
                noteTitle,
                accessToken,
                folderId,
                // The API refuses a request body over ~2.5 MB, so the note
                // is created without the pixels and given them as files.
                opts?.dataImages && opts.body ? withoutDataUriImages(opts.body) : opts?.body
            );

            if (newNote?.noteId) {
                await moveImportedImages(newNote, noteTitle, opts, { kind: "personal" });
            }

            if (newNote) {
                const myNote: MyNoteProps = { noteType: 1, ...newNote };
                setNewlyCreatedMyNotes([...newlyCreatedMyNotes, newNote]);
                setCurrentMyNote(newNote);
                addNote(1, newNote);
                upsertNoteCache(myNote);
                tabsApi.openTab(noteToTab(myNote, myself.teamId, bucket));
                recordNoteOpen(myNote.noteId, 1);

                const metaRow = {
                    noteType: newNote.noteType,
                    noteId: newNote.noteId,
                    parentNoteId: newNote.parentNoteId,
                    // Server-confirmed placement, falling back to the
                    // requested folder for older backends that don't
                    // echo folderId.
                    folderId: newNote.folderId ?? folderId ?? null,
                    title: newNote.title,
                    tsUpdated: newNote.tsUpdated,
                };

                // Route the optimistic row to the section the note
                // actually belongs to. `/note/personal/meta/` excludes
                // team-folder notes server-side, so putting a team note
                // in `myNoteMeta` made it appear under My Notes until
                // the next reload — and never under Team Notes.
                if (isTeam) {
                    setTeamNoteMeta((prev) => [
                        { ...metaRow, ownerId: myself.userId, ownerName: null, roleId: 1 },
                        ...prev,
                    ]);
                    setCurrentNoteType(8);
                } else {
                    setMyNoteMeta((prev) => [metaRow, ...prev]);
                }
                if (folderId != null) expandFolder(folderId);
                return true;
            }
            return false;
        } catch (error) {
            console.error("Error creating my note:", error);
            return false;
        }
    };

    // Patch a personal-backed note's title/timestamp wherever it lives.
    //
    // My, Shared and Team notes all render through `MyNoteEditorPanel`,
    // but each sidebar section reads its OWN meta list. The panel used to
    // patch `myNoteMeta` alone, so a rename in the Team (or Shared)
    // section updated the tab strip and never the sidebar row — the note
    // simply kept its old title until a reload.
    //
    // Patching by noteId across all three lists keeps that from having to
    // be rediscovered every time a new personal-backed bucket appears:
    // the row is updated in whichever list actually holds it, and the
    // others are left untouched.
    const patchPersonalNoteMeta = (noteId: number, title: string, tsUpdated: string) => {
        const patch = <T extends { noteId: number; title: string; tsUpdated: string }>(
            rows: T[]
        ): T[] => {
            let hit = false;
            const next = rows.map((r) => {
                if (r.noteId !== noteId) return r;
                hit = true;
                return { ...r, title, tsUpdated };
            });
            // Preserve identity when this list doesn't hold the note, so
            // the other sections' memoized trees don't rebuild.
            return hit ? next : rows;
        };
        setMyNoteMeta(patch);
        setSharedNoteMeta(patch);
        setTeamNoteMeta(patch);
    };

    // Same "whichever list holds it" treatment for the other two
    // mutations a personal-backed note undergoes. Each preserves array
    // identity when the note isn't in that list, so unrelated sections
    // don't rebuild their memoized trees.
    const removePersonalNoteMeta = (noteIds: Set<number>) => {
        const drop = <T extends { noteId: number }>(rows: T[]): T[] =>
            rows.some((r) => noteIds.has(r.noteId))
                ? rows.filter((r) => !noteIds.has(r.noteId))
                : rows;
        setMyNoteMeta(drop);
        setSharedNoteMeta(drop);
        setTeamNoteMeta(drop);
    };

    const setPersonalNoteFolderMeta = (noteId: number, folderId: number | null) => {
        const move = <T extends { noteId: number }>(rows: T[]): T[] =>
            rows.some((r) => r.noteId === noteId)
                ? rows.map((r) =>
                      r.noteId === noteId ? { ...r, folderId, parentNoteId: null } : r
                  )
                : rows;
        setMyNoteMeta(move);
        setSharedNoteMeta(move);
        setTeamNoteMeta(move);
    };

    // A note blocks deletion when it still has children, wherever it
    // lives — checking `myNoteMeta` alone let a team parent be deleted
    // and orphan its children.
    const personalNoteHasChildren = (noteId: number): boolean =>
        myNoteMeta.some((n) => n.parentNoteId === noteId) ||
        sharedNoteMeta.some((n) => n.parentNoteId === noteId) ||
        teamNoteMeta.some((n) => n.parentNoteId === noteId);

    const getMyNoteMeta = async () => {
        if (noTeamYet) return false;
        const loadedNotes: MyNoteMetaProps[] = await loadMyNoteMeta(myself, accessToken);
        // See getChatNoteMeta: undefined on a failed request, [] is a real answer.
        // Returns whether the list was loaded, as `getChatNoteMeta` does.
        if (!Array.isArray(loadedNotes)) return false;
        setMyNoteMeta((prev) => keepIfEqual(prev, loadedNotes));
        return true;
    };

    // Recents live apart from the three meta lists, so a delete or a rename
    // has to reach them on its own. Rows are per family, like the lists.
    const updateRecents = (
        family: AgentWrittenNoteType,
        fn: <T extends { noteId: number; title: string }>(rows: T[]) => T[]
    ) =>
        setRecentNotes((prev) =>
            !prev
                ? prev
                : family === "personal"
                  ? { ...prev, personalNotes: fn(prev.personalNotes) }
                  : family === "task"
                    ? { ...prev, taskNotes: fn(prev.taskNotes) }
                    : { ...prev, chatNotes: fn(prev.chatNotes) }
        );

    // LOCAL-ONLY cleanup for notes the server has ALREADY deleted: the ONE place every delete
    // ends (MIP-1435), whether it came from the sidebar menu, a note header, a folder or an
    // approved agent delete_note / delete_note_folder. The by-id deletes can't be reused for
    // the agent path: they call the delete endpoint first and refuse a note with children.
    // This closes the tab / chat pane, drops the in-memory, IndexedDB and Yjs copies, and
    // filters the note out of its meta list, Recents and Favorites, then tells the history
    // and unread lists (`noteDeleted`).
    // The list filter is what clears the LAST note of a list without waiting on
    // a refetch. `currentXNote` is left to closeTab and the active-tab sync
    // effect (see deleteMyNoteById). The Yjs name is spelled out rather than
    // taken from noteDocumentName: that module is the editor chunk.
    const dropDeletedNotesLocally = async (family: AgentWrittenNoteType, noteIds: number[]) => {
        const ids = new Set(noteIds);
        if (ids.size === 0) return;
        const kind = family === "personal" ? "my" : family;
        const without = <T extends { noteId: number }>(rows: T[]) =>
            rows.filter((r) => !ids.has(r.noteId));
        for (const id of ids) {
            tabsApi.closeTab(tabIdFor(kind, id));
            if (family === "chat") chatPanelApi.closeTab(id);
            removeFromNoteCache(kind, id);
        }
        if (family === "personal") removePersonalNoteMeta(ids);
        else if (family === "task") setTaskNoteMeta(without);
        else setChatNoteMeta(without);
        updateRecents(family, without);
        // Favorites live apart from the meta lists too, in two places: the rows the sidebar
        // renders and the set of ids the star reads (keyed by BACKEND type).
        const backendType = family === "personal" ? 1 : family === "task" ? 2 : 3;
        setFavoriteNotes((prev) => {
            if (!prev) return prev;
            const rowsKey =
                family === "personal"
                    ? "personalNotes"
                    : family === "task"
                      ? "taskNotes"
                      : "chatNotes";
            const rows: { noteId: number }[] = prev[rowsKey];
            return rows.some((r) => ids.has(r.noteId))
                ? { ...prev, [rowsKey]: rows.filter((r) => !ids.has(r.noteId)) }
                : prev;
        });
        setFavoriteNoteIds((prev) => {
            const next = new Set(prev);
            for (const id of ids) next.delete(`${backendType}-${id}`);
            return next.size === prev.size ? prev : next;
        });
        // The history list and the unread-mention list keep ids of their own.
        emitNoteDeleted({ noteType: backendType, noteIds: [...ids] });
        await Promise.all(
            [...ids].map(async (id) => {
                try {
                    if (family === "personal") await noteService.deletePersonalNote(id);
                    else if (family === "task") await noteService.deleteTaskNote(id);
                    else await noteService.deleteChatNote(id);
                    await DatabaseUtils.deleteYjsDatabase(`${kind}-note:${id}`);
                } catch {
                    // Local cache cleanup is best-effort.
                }
            })
        );
    };

    // delete_note_folder: every note it destroyed is personal-family (My and
    // Team Notes both), and so are the folders. `ids_truncated` means the
    // lists were capped, not that the ones given are wrong, so they are still
    // cleaned up here and the lists the `noteChanged` listener reloads for
    // every event (note meta, My + Team folders) settle the rest.
    const dropDeletedFolderLocally = (ref: ToolResultNoteFolderRef) => {
        const folderIds = new Set(ref.deleted_folder_ids);
        setMyNoteFolders((prev) => prev.filter((f) => !folderIds.has(f.folderId)));
        setTeamNoteFolders((prev) => prev.filter((f) => !folderIds.has(f.folderId)));
        void dropDeletedNotesLocally("personal", ref.deleted_note_ids);
    };

    // External invalidator: the Spotlight / thread / note agent's
    // create_note & update_note tools mutate notes outside this hook, so
    // the sidebar meta wouldn't reflect an agent-written note until a
    // manual reload. Those tools dispatch a `noteChanged` window event
    // (mirrors the `todoChanged` pattern in useTodoGroups); we refetch the
    // personal + task meta on it — the `myNoteMetaTree` /
    // `taskNoteMetaTree` memos then flow the new note into the sidebar.
    // Refs keep the listener subscribed once while always calling the
    // latest fetchers (which are re-created each render).
    //
    // When the event's detail carries the backend's note ref with a BODY
    // change (an approved agent update_note), the sidebar refetch isn't
    // enough: the REST row changed but the note's collaborative Yjs doc
    // did not, and the editors seed from REST only while the Yjs doc is
    // empty — an ever-collaborated note would silently revert the agent's
    // edit on next open. So we also refetch the fresh body (cache-
    // bypassing, same as the version-restore flow), write it through the
    // caches, and push it into the Yjs doc via a short headless collab
    // session. If that push fails (collab down), fall back to the restore
    // flow's resync signal so a mounted editor of the note writes the fresh
    // body into Yjs itself on reconnect.
    //
    // The ref never carries the body, only the id: the note is ALWAYS
    // re-read, so a restore_note_version (no proposed body in the call) takes
    // this same path. `titleChanged` (a restore, or a rename inside an update)
    // also pushes the new title to the surfaces that hold their own copy of
    // it: the tab label, the Recents row and the open note's version list.
    const applyAgentNoteUpdate = async (ref: {
        note_id: number;
        note_type: AgentWrittenNoteType;
        titleChanged?: boolean;
    }) => {
        if (!accessToken) return;
        const typeCode = ref.note_type === "task" ? 2 : ref.note_type === "chat" ? 3 : 1;
        const fetched = await loadSpecificNote(myself, typeCode, ref.note_id, accessToken);
        if (!fetched || fetched.error) return;
        addNote(typeCode, fetched);
        upsertNoteCache(fetched);
        const isCurrent =
            typeCode === 1
                ? currentMyNote?.noteId === ref.note_id
                : typeCode === 2
                  ? currentTaskNote?.noteId === ref.note_id
                  : currentChatNote?.noteId === ref.note_id;
        if (isCurrent) {
            if (typeCode === 1) setCurrentMyNote(fetched as MyNoteProps);
            else if (typeCode === 2) setCurrentTaskNote(fetched as TaskNoteProps);
            else setCurrentChatNote(fetched as ChatNoteProps);
        }
        // The chat page's notes panel keeps its own copy of the open note.
        if (typeCode === 3 && chatPanelApi.note?.noteId === ref.note_id) {
            chatPanelApi.setNote(fetched as ChatNoteProps);
        }
        if (ref.titleChanged && typeof fetched.title === "string") {
            const kind = ref.note_type === "personal" ? "my" : ref.note_type;
            tabsApi.updateTabTitle(ref.note_id, kind, fetched.title);
            updateRecents(ref.note_type, (rows) =>
                rows.map((n) => (n.noteId === ref.note_id ? { ...n, title: fetched.title } : n))
            );
            // The version list is one slot that follows the active tab.
            const active = tabsApi.activeTab;
            if (active?.kind === kind && active.noteId === ref.note_id) {
                void loadNoteVersionsFor(typeCode, ref.note_id);
            }
        }
        // Loaded on demand — this is a rare, already-async path (an
        // approved agent note write), so paying a chunk fetch here is
        // free next to keeping the editor stack out of every page load.
        const { applyNoteBodyToYjs, noteDocumentName } = await import(
            "../../features/notes/common/services/applyNoteBodyToYjs"
        );
        const status = await applyNoteBodyToYjs({
            documentName: noteDocumentName(ref.note_type, ref.note_id),
            blocks: fetched.body ?? [],
            accessToken,
        });
        if (status !== "applied") {
            // Not only for the current note: a background tab has a mounted editor too, and
            // its next edit would save the old document over this write (MIP-2474). With no
            // mounted editor nothing listens, and the collab doc lags until a later apply.
            console.warn("noteChanged: Yjs apply failed; REST body saved.", ref);
            setNoteResync((counts) => bumpNoteResync(counts, typeCode, ref.note_id));
        }
    };
    const getMyNoteMetaRef = useRef(getMyNoteMeta);
    getMyNoteMetaRef.current = getMyNoteMeta;
    const getTaskNoteMetaRef = useRef(getTaskNoteMeta);
    getTaskNoteMetaRef.current = getTaskNoteMeta;
    const getChatNoteMetaRef = useRef(getChatNoteMeta);
    getChatNoteMetaRef.current = getChatNoteMeta;
    // Assigned below, after each of them is declared.
    const getTeamNoteMetaRef = useRef<() => Promise<boolean>>(async () => false);
    const getMyNoteFoldersRef = useRef<() => Promise<void>>(async () => {});
    const getTeamNoteFoldersRef = useRef<() => Promise<boolean>>(async () => false);
    const getFavoriteNotesMetaRef = useRef<() => Promise<void>>(async () => {});
    const applyAgentNoteUpdateRef = useRef(applyAgentNoteUpdate);
    applyAgentNoteUpdateRef.current = applyAgentNoteUpdate;
    const dropDeletedNotesLocallyRef = useRef(dropDeletedNotesLocally);
    dropDeletedNotesLocallyRef.current = dropDeletedNotesLocally;
    const dropDeletedFolderLocallyRef = useRef(dropDeletedFolderLocally);
    dropDeletedFolderLocallyRef.current = dropDeletedFolderLocally;

    // Keep the task-note sidebar's FOLDERS honest after a task's relations
    // change.
    //
    // The sidebar groups task notes by Project → Milestone → Task, and those
    // ancestry fields (`milestoneId` / `milestoneTitle` / `parentTaskId`)
    // are SERVER fields on the note meta — not joined client-side from
    // `allTasks`. So re-parenting a task (new milestone, new parent, moved
    // sprint) left its note filed under the old folder until a page reload,
    // because nothing re-fetched the meta.
    //
    // Subscribing to the shared task-touched bus covers every surface that
    // saves through `useSendUpdatedTask` — preview, modal, inline table
    // edits — rather than patching one call site. The `taskNoteMeta` guard
    // keeps this rare: only a task that actually HAS a note can move a
    // folder, so an ordinary task edit costs one in-memory scan and no
    // request.
    const taskNoteMetaRef = useRef(taskNoteMeta);
    taskNoteMetaRef.current = taskNoteMeta;
    useEffect(() => {
        return onTaskTouched(({ taskId, kind }) => {
            if (kind !== "update") return;
            const hasNote = taskNoteMetaRef.current.some(
                (n) => Number(n.taskId) === Number(taskId)
            );
            if (!hasNote) return;
            void getTaskNoteMetaRef.current();
        });
    }, []);
    useEffect(() => {
        const handler = (e: Event) => {
            const { note: ref, noteFolder } = ((e as CustomEvent).detail ??
                {}) as NoteChangedDetail;
            // What the server deleted goes first, so the sidebar and the open
            // tabs don't wait on the re-reads below.
            if (ref?.deleted && ref.note_id && isAgentWrittenNoteType(ref.note_type)) {
                void dropDeletedNotesLocallyRef.current(ref.note_type, [ref.note_id]);
            }
            if (noteFolder) dropDeletedFolderLocallyRef.current(noteFolder);
            void getMyNoteMetaRef.current();
            void getTaskNoteMetaRef.current();
            void getChatNoteMetaRef.current();
            void getTeamNoteMetaRef.current();
            // The folder lists and the Favorites list are separate calls
            // from the note meta, and the agent's folder and favorite tools
            // (manage_note_folder, favorite_note) change only those. A
            // sidebar click updates them from its own response, so nothing
            // else re-reads them after an approved agent write.
            void getMyNoteFoldersRef.current();
            void getTeamNoteFoldersRef.current();
            void getFavoriteNotesMetaRef.current();
            if (
                ref?.note_id &&
                isAgentWrittenNoteType(ref.note_type) &&
                Array.isArray(ref.changed_fields) &&
                ref.changed_fields.includes("body")
            ) {
                void applyAgentNoteUpdateRef.current({
                    note_id: ref.note_id,
                    note_type: ref.note_type,
                    titleChanged: ref.changed_fields.includes("title"),
                });
            }
        };
        window.addEventListener("noteChanged", handler);
        return () => window.removeEventListener("noteChanged", handler);
    }, []);

    // ------------------------------------------------------------------
    // My-note sidebar folders
    // ------------------------------------------------------------------

    const getMyNoteFolders = async () => {
        if (noTeamYet) return;
        const loaded = await loadMyNoteFolders(myself, accessToken);
        setMyNoteFolders(loaded);
    };
    getMyNoteFoldersRef.current = getMyNoteFolders;

    const createMyNoteFolderAction = async (name: string, parentFolderId: number | null) => {
        if (!accessToken) return;
        const created = await createMyNoteFolderApi(myself, name, parentFolderId, accessToken);
        if (created) {
            setMyNoteFolders((prev) => [...prev, created]);
            // Reveal the new folder immediately.
            if (parentFolderId != null) expandFolder(parentFolderId);
            expandFolder(created.folderId);
        }
    };

    const renameMyNoteFolder = async (folderId: number, name: string) => {
        if (!accessToken) return;
        // Optimistic rename; refetch restores server truth on failure.
        setMyNoteFolders((prev) =>
            prev.map((f) => (f.folderId === folderId ? { ...f, name } : f))
        );
        const updated = await updateMyNoteFolderApi(myself, folderId, { name }, accessToken);
        if (!updated) {
            await getMyNoteFolders();
        }
    };

    const moveMyNoteFolder = async (
        folderId: number,
        newParentFolderId: number | null
    ): Promise<boolean> => {
        if (!accessToken) return false;
        // Client-side cycle pre-check (the picker already disables the
        // subtree; the backend re-validates authoritatively).
        if (newParentFolderId != null) {
            const descendants = collectDescendantFolderIds(myNoteFolders, folderId);
            if (descendants.has(newParentFolderId)) return false;
        }
        setMyNoteFolders((prev) =>
            prev.map((f) =>
                f.folderId === folderId ? { ...f, parentFolderId: newParentFolderId } : f
            )
        );
        const updated = await updateMyNoteFolderApi(
            myself,
            folderId,
            { parentFolderId: newParentFolderId },
            accessToken
        );
        if (!updated) {
            await getMyNoteFolders();
            return false;
        }
        if (newParentFolderId != null) expandFolder(newParentFolderId);
        return true;
    };

    const deleteMyNoteFolderAction = async (folderId: number) => {
        if (!accessToken) return;
        // DESTRUCTIVE (product spec): the backend hard-deletes the whole
        // subtree — descendant folders, notes filed in them, and those
        // notes' child-note chains. Mirror that locally: compute the
        // doomed set, drop it from state, close its tabs, purge local
        // storage. Nothing is re-parented.
        const folderIds = collectDescendantFolderIds(myNoteFolders, folderId);
        const noteIds = new Set<number>(
            myNoteMeta
                .filter((n) => n.folderId != null && folderIds.has(n.folderId))
                .map((n) => n.noteId)
        );
        // Child-note chains hang off parent_note_id with folderId null —
        // BFS them into the doomed set.
        let frontier = new Set<number>(noteIds);
        while (frontier.size > 0) {
            const next = new Set<number>();
            for (const n of myNoteMeta) {
                if (
                    n.parentNoteId != null &&
                    frontier.has(n.parentNoteId) &&
                    !noteIds.has(n.noteId)
                ) {
                    noteIds.add(n.noteId);
                    next.add(n.noteId);
                }
            }
            frontier = next;
        }

        const purgeLocal = async (ids: Iterable<number>) => {
            for (const id of ids) {
                const tab = tabsApi.tabs.find((t) => t.kind === "my" && t.noteId === id);
                if (tab) tabsApi.closeTab(tab.id);
                try {
                    await noteService.deletePersonalNote(id);
                    await DatabaseUtils.deleteYjsDatabase(`my-note:${id}`);
                } catch {
                    // Local cache cleanup is best-effort.
                }
            }
        };

        setMyNoteFolders((prev) => prev.filter((f) => !folderIds.has(f.folderId)));
        setMyNoteMeta((prev) => prev.filter((n) => !noteIds.has(n.noteId)));
        if (currentMyNote && noteIds.has(currentMyNote.noteId)) {
            setCurrentMyNote(null);
        }
        await purgeLocal(noteIds);

        const result = await deleteMyNoteFolderApi(myself, folderId, accessToken);
        if (!result) {
            // Server refused/failed — restore truth.
            await Promise.all([getMyNoteFolders(), getMyNoteMeta()]);
            return;
        }
        // Server may have destroyed rows this client's meta didn't know
        // about (stale list) — sweep any extras too.
        // Rows the server destroyed that this client's meta did not know about (a stale
        // list) are swept here too. The notes are gone for good: out of the lists, Recents,
        // Favorites, the note cache and the history, which `purgeLocal` above does not reach.
        await dropDeletedNotesLocally("personal", [
            ...new Set([...noteIds, ...result.deletedNoteIds]),
        ]);
    };

    const moveMyNoteToFolderAction = async (noteId: number, folderId: number | null) => {
        if (!accessToken) return;
        // Optimistic meta patch. The backend re-roots the note (folders
        // own ROOT notes), so parentNoteId flips to null too.
        setPersonalNoteFolderMeta(noteId, folderId);
        // Cache write-through — keeps every consumer of the open note
        // (and the next autosave snapshot) on post-move truth. Autosave
        // no longer sends parent_note_id at all, so this is
        // belt-and-suspenders rather than load-bearing.
        if (currentMyNote && currentMyNote.noteId === noteId) {
            setCurrentMyNote({ ...currentMyNote, parentNoteId: null, folderId: folderId });
        }
        const cached = getCachedNote("my", noteId);
        if (cached) {
            upsertNoteCache({
                ...(cached as MyNoteProps),
                parentNoteId: null,
                folderId: folderId,
            });
        }
        try {
            const idbNote = await noteService.getPersonalNote(noteId);
            if (idbNote) {
                await noteService.savePersonalNote({
                    ...idbNote,
                    parentNoteId: null,
                    folderId: folderId,
                });
            }
        } catch {
            // IDB failure is non-fatal — server + in-memory cache are
            // already consistent.
        }
        const moved = await moveMyNoteToFolderApi(myself, noteId, folderId, accessToken);
        if (!moved) {
            await getMyNoteMeta();
            return;
        }
        if (folderId != null) expandFolder(folderId);
    };

    // ------------------------------------------------------------------
    // Sidebar DnD re-anchors (task/chat notes)
    // ------------------------------------------------------------------

    const moveTaskNoteToTask = async (noteId: number, projectId: number, taskId: number) => {
        if (!accessToken) return;
        // The backend cascades the re-anchor to the whole
        // parent_note_id subtree — mirror that optimistically so the
        // sidebar re-groups the entire chain at once.
        const affected = collectNoteDescendantIds(taskNoteMeta, noteId);
        // The moved note itself leaves a parent that is not on the target task; the notes under
        // it keep theirs (they move along).
        const rootParent = parentAfterMove(taskNoteMeta, noteId, (n) => n.taskId === taskId);
        const withParent = <T extends { noteId: number; parentNoteId: number | null }>(
            n: T,
            parentNoteId: number | null
        ): T => (n.noteId === noteId ? { ...n, parentNoteId } : n);
        setTaskNoteMeta((prev) =>
            prev.map((n) =>
                affected.has(n.noteId) ? withParent({ ...n, projectId, taskId }, rootParent) : n
            )
        );
        if (currentTaskNote && affected.has(currentTaskNote.noteId)) {
            setCurrentTaskNote(withParent({ ...currentTaskNote, projectId, taskId }, rootParent));
        }
        const cached = getCachedNote("task", noteId);
        if (cached) {
            upsertNoteCache({
                ...(cached as TaskNoteProps),
                projectId,
                taskId,
                parentNoteId: rootParent,
            });
        }
        try {
            const idbNote = await noteService.getTaskNote(noteId);
            if (idbNote) {
                await noteService.saveTaskNote({
                    ...idbNote,
                    projectId,
                    taskId,
                    parentNoteId: rootParent,
                });
            }
        } catch {
            // IDB failure is non-fatal.
        }
        const moved = await moveTaskNoteApi(myself, noteId, taskId, accessToken);
        if (!moved) {
            await getTaskNoteMeta();
            return;
        }
        // The server's word on the moved note's parent, when it gives one.
        const serverParent: number | null =
            moved && "parentNoteId" in moved ? (moved.parentNoteId ?? null) : rootParent;
        // Merge the response's enriched hierarchy labels into every
        // affected row — they all anchor to the same target task now,
        // so one label set applies to the whole chain. Saves a full
        // meta refetch.
        setTaskNoteMeta((prev) =>
            prev.map((n) =>
                affected.has(n.noteId)
                    ? {
                          ...withParent(n, serverParent),
                          projectId,
                          taskId,
                          projectName: moved.projectName,
                          taskTitle: moved.taskTitle,
                          displayId: moved.displayId,
                          parentTaskId: moved.parentTaskId,
                          parentTaskTitle: moved.parentTaskTitle,
                          parentTaskDisplayId: moved.parentTaskDisplayId,
                          parentTaskIsMilestone: moved.parentTaskIsMilestone,
                          // The old task's chain would put the moved note under the old parent.
                          ancestors: moved.ancestors,
                          isMilestone: moved.isMilestone,
                          milestoneId: moved.milestoneId,
                          milestoneTitle: moved.milestoneTitle,
                      }
                    : n
            )
        );
    };

    const moveChatNoteToChat = async (
        noteId: number,
        chatType: number,
        channelId: string | number
    ) => {
        if (!accessToken) return;
        const affected = collectNoteDescendantIds(chatNoteMeta, noteId);
        // The moved note leaves a parent that is not in the chat it lands in (outside any thread).
        const rootParent = parentAfterMove(
            chatNoteMeta,
            noteId,
            (n) => String(n.chatId) === String(channelId) && !n.isThread
        );
        const parentPatch = (id: number, parentNoteId: number | null) =>
            id === noteId ? { parentNoteId } : {};
        // PUNCH LIST (v3 chatId migration): ChatNoteMetaProps declares
        // chatId:number / threadId:number, but post-flip chatId carries
        // the channel UUID string and a moved note's threadId is null
        // (thread anchoring is cleared — the old thread root lives in
        // the old channel). Cast at the patch site like the existing
        // stringify-at-comparison call sites do.
        setChatNoteMeta((prev) =>
            prev.map((n) =>
                affected.has(n.noteId)
                    ? {
                          ...n,
                          chatType,
                          chatId: channelId as unknown as number,
                          isThread: false,
                          threadId: null as unknown as number,
                          // Clear the stale label so groupChatNotes
                          // re-resolves the name from allChats.
                          chatName: undefined,
                          ...parentPatch(n.noteId, rootParent),
                      }
                    : n
            )
        );
        if (currentChatNote && affected.has(currentChatNote.noteId)) {
            setCurrentChatNote({
                ...currentChatNote,
                chatType,
                chatId: channelId as unknown as number,
                isThread: false,
                threadId: null as unknown as number,
                ...parentPatch(currentChatNote.noteId, rootParent),
            });
        }
        const cached = getCachedNote("chat", noteId);
        if (cached) {
            upsertNoteCache({
                ...(cached as ChatNoteProps),
                chatType,
                chatId: channelId as unknown as number,
                isThread: false,
                threadId: null as unknown as number,
                parentNoteId: rootParent,
            });
        }
        try {
            const idbNote = await noteService.getChatNote(noteId);
            if (idbNote) {
                await noteService.saveChatNote({
                    ...idbNote,
                    chatType,
                    chatId: channelId as unknown as number,
                    isThread: false,
                    threadId: null as unknown as number,
                    parentNoteId: rootParent,
                });
            }
        } catch {
            // IDB failure is non-fatal.
        }
        const moved = await moveChatNoteApi(myself, noteId, chatType, channelId, accessToken);
        if (!moved) {
            await getChatNoteMeta();
            return;
        }
        // The server's word on the moved note's parent, when it gives one.
        if ("parentNoteId" in moved && (moved.parentNoteId ?? null) !== rootParent) {
            const serverParent: number | null = moved.parentNoteId ?? null;
            setChatNoteMeta((prev) =>
                prev.map((n) => (n.noteId === noteId ? { ...n, parentNoteId: serverParent } : n))
            );
        }
    };

    // ------------------------------------------------------------------
    // Delete a note by id from the sidebar "⋯" row menu (no need to open
    // it first). Each mirrors its ModalDelete*Note cleanup exactly —
    // guard → backend → tab close → IDB → Yjs → meta filter → clear the
    // open-note slot if it was the one deleted. The child-note guard
    // matches the header flow (a parent note can't be deleted until its
    // children are gone); we resolve false so the caller keeps the modal
    // open with the "child note(s) exist" message.
    // ------------------------------------------------------------------
    // Each resolves true once the note is gone from the server AND from every client list;
    // false when it has children or the server did not delete it (then nothing local changes).
    // `closeTab` + the active-tab sync effect own `currentXNote`: a stray null-write here
    // would blank the pane over a surviving neighbour tab (see dropDeletedNotesLocally).
    const deleteMyNoteById = async (
        noteId: number,
        onHasSubNotes?: () => void
    ): Promise<boolean> => {
        if (!accessToken) return false;
        if (personalNoteHasChildren(noteId)) return false;
        if (!(await deleteMyNote(myself, noteId, accessToken, onHasSubNotes))) return false;
        await dropDeletedNotesLocally("personal", [noteId]);
        return true;
    };

    const deleteTaskNoteById = async (
        noteId: number,
        onHasSubNotes?: () => void
    ): Promise<boolean> => {
        if (!accessToken) return false;
        if (taskNoteMeta.some((n) => n.parentNoteId === noteId)) return false;
        if (!(await deleteTaskNote(myself, noteId, accessToken, onHasSubNotes))) return false;
        await dropDeletedNotesLocally("task", [noteId]);
        return true;
    };

    const deleteChatNoteById = async (
        noteId: number,
        onHasSubNotes?: () => void
    ): Promise<boolean> => {
        if (!accessToken) return false;
        if (chatNoteMeta.some((n) => n.parentNoteId === noteId)) return false;
        if (!(await deleteChatNote(myself, noteId, accessToken, onHasSubNotes))) return false;
        await dropDeletedNotesLocally("chat", [noteId]);
        return true;
    };

    const forceDeleteNoteById = async (
        family: AgentWrittenNoteType,
        noteId: number
    ): Promise<void> => {
        await forceDeleteNote(accessToken, family, noteId);
        await dropDeletedNotesLocally(family, [noteId]);
    };

    // Tell the app-wide sync status whether a sidebar list loaded, so its empty state can
    // say "couldn't load" instead of "No favorites yet" (MIP-1323). Without a token the
    // loaders resolve undefined by design: not a failure.
    const reportNoteList = (list: NoteListScope, ok: boolean) => {
        if (accessToken) syncStatus.report(`notes:${list}`, ok);
    };

    // Favorite notes functions
    const getFavoriteNotesMeta = async () => {
        if (noTeamYet) return;
        const loadedFavorites = await loadFavoriteNotesMeta(myself, accessToken);
        reportNoteList("favorites", !!loadedFavorites);
        if (loadedFavorites) {
            setFavoriteNotes(loadedFavorites);
            // Build a set of favorited note IDs for quick lookup
            const ids = new Set<string>();
            loadedFavorites.personalNotes.forEach((note) => ids.add(`1-${note.noteId}`));
            loadedFavorites.taskNotes.forEach((note) => ids.add(`2-${note.noteId}`));
            loadedFavorites.chatNotes.forEach((note) => ids.add(`3-${note.noteId}`));
            setFavoriteNoteIds(ids);
        }
    };
    getFavoriteNotesMetaRef.current = getFavoriteNotesMeta;

    const favoriteFolderIds = useMemo(
        () => new Set((favoriteNotes?.folders ?? []).map((f) => f.folderId)),
        [favoriteNotes]
    );
    // `useCallback`: the sidebar's stars call it while rendering, so it cannot sit behind a
    // latest-ref wrapper; it changes only when the favorites do (MIP-2379).
    const isFolderFavorited = useCallback(
        (folderId: number): boolean => favoriteFolderIds.has(folderId),
        [favoriteFolderIds]
    );

    const toggleFolderFavorite = async (folderId: number): Promise<void> => {
        if (!accessToken) return;
        const result = await setFolderFavorite(
            myself,
            folderId,
            !favoriteFolderIds.has(folderId),
            accessToken
        );
        // The meta carries the folder's name and space, which the star
        // alone doesn't know.
        if (result !== null) await getFavoriteNotesMeta();
    };

    const [highlightedFolderId, setHighlightedFolderId] = useState<number | null>(null);
    const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const revealFolder = (folderId: number, space: "my" | "team") => {
        for (const id of folderChain(
            folderId,
            space === "team" ? teamNoteFolders : myNoteFolders
        )) {
            expandFolder(id);
        }
        setCurrentNoteType(space === "team" ? 8 : 1);
        // The section itself, which the folders above say nothing about (MIP-3418).
        requestSidebarReveal({ space: space === "team" ? 8 : 1, groupKeys: [] });
        setHighlightedFolderId(folderId);
        if (highlightTimer.current) clearTimeout(highlightTimer.current);
        highlightTimer.current = setTimeout(() => setHighlightedFolderId(null), 2500);
        // After the section and the ancestors have rendered open.
        setTimeout(() => {
            document
                .querySelector(`[data-note-folder-id="${folderId}"]`)
                ?.scrollIntoView({ block: "center", behavior: smoothScrollBehavior() });
        }, 200);
    };

    // Favorites are keyed by the BACKEND note type. The sidebar hands us
    // a bucket code, so 4 (shared) and 8 (team) must be normalized first
    // — otherwise a team note's star writes an unknown `note_type: 8`
    // the server rejects, and the local key never matches the one the
    // favorites list is built from.
    const isNoteFavorited = useCallback(
        (noteId: number, noteType: number): boolean =>
            favoriteNoteIds.has(`${toBackendNoteType(noteType)}-${noteId}`),
        [favoriteNoteIds]
    );

    const toggleFavorite = async (noteId: number, bucketNoteType: number): Promise<boolean> => {
        if (!accessToken) return false;

        const noteType = toBackendNoteType(bucketNoteType);
        const isFavorited = isNoteFavorited(noteId, noteType);

        try {
            if (isFavorited) {
                const result = await removeNoteFavorite(myself, noteId, noteType, accessToken);
                if (result && !result.isFavorited) {
                    // Remove from local state
                    setFavoriteNoteIds((prev) => {
                        const newSet = new Set(prev);
                        newSet.delete(`${noteType}-${noteId}`);
                        return newSet;
                    });
                    // Remove from favoriteNotes
                    if (favoriteNotes) {
                        if (noteType === 1) {
                            setFavoriteNotes({
                                ...favoriteNotes,
                                personalNotes: favoriteNotes.personalNotes.filter(
                                    (n) => n.noteId !== noteId
                                ),
                            });
                        } else if (noteType === 2) {
                            setFavoriteNotes({
                                ...favoriteNotes,
                                taskNotes: favoriteNotes.taskNotes.filter(
                                    (n) => n.noteId !== noteId
                                ),
                            });
                        } else if (noteType === 3) {
                            setFavoriteNotes({
                                ...favoriteNotes,
                                chatNotes: favoriteNotes.chatNotes.filter(
                                    (n) => n.noteId !== noteId
                                ),
                            });
                        }
                    }
                    return false;
                }
            } else {
                const result = await addNoteFavorite(myself, noteId, noteType, accessToken);
                if (result && result.isFavorited) {
                    // Add to local state
                    setFavoriteNoteIds((prev) => {
                        const newSet = new Set(prev);
                        newSet.add(`${noteType}-${noteId}`);
                        return newSet;
                    });
                    // Refresh favorites to get full metadata
                    await getFavoriteNotesMeta();
                    return true;
                }
            }
        } catch (error) {
            console.error("Error toggling favorite:", error);
        }

        return isFavorited;
    };

    // Note role management (sharing) functions
    const loadNoteMembers = async (noteType: number, noteId: number) => {
        // Equal content keeps the array that is there: replacing an empty list with another empty
        // list was a commit of the whole app each time a note opened (MIP-1677).
        if (!accessToken) {
            setCurrentNoteMembers((prev) => (prev.length > 0 ? [] : prev));
            return;
        }
        const members = await loadNoteRoles(myself, noteType, noteId, accessToken);
        setCurrentNoteMembers((prev) => keepIfEqual(prev, members));
    };

    const grantNoteRole = async (
        noteType: number,
        noteId: number,
        targetUserId: string,
        roleId: number
    ) => {
        if (!accessToken) return;
        await updateNoteRole(myself, noteType, noteId, targetUserId, roleId, accessToken);
        await loadNoteMembers(noteType, noteId);
    };

    const revokeNoteRole = async (noteType: number, noteId: number, targetUserId: string) => {
        if (!accessToken) return;
        const ok = await deleteNoteRole(myself, noteType, noteId, targetUserId, accessToken);
        if (ok) {
            await loadNoteMembers(noteType, noteId);
        }
    };

    // Note version history
    const loadNoteVersionsFor = async (noteType: number, noteId: number) => {
        if (!accessToken) {
            setCurrentNoteVersions((prev) => (prev.length > 0 ? [] : prev));
            return;
        }
        const versions = await loadNoteVersions(myself, noteType, noteId, accessToken);
        const key = noteEditedKey(noteType, noteId);
        setCurrentNoteVersionsFailed(versions === null);
        if (versions) {
            setVersionsOf(key, versions.length > 0);
            setCurrentNoteVersions((prev) => keepIfEqual(prev, versions));
        } else if (versionsOfRef.current !== key) {
            // Nothing of this note's to keep; a failure for the same note keeps its list.
            setVersionsOf(null, false);
            setCurrentNoteVersions((prev) => (prev.length > 0 ? [] : prev));
        }
    };

    // Optimistic head bump after a local save (rules: `bumpVersionsHead`).
    const bumpNoteVersionsHead = (noteType: number, noteId: number) => {
        // A save that lands after the member moved on must not stamp the next note's list.
        const key = noteEditedKey(noteType, noteId);
        if (versionsOfRef.current !== null && versionsOfRef.current !== key) return;
        setVersionsOf(key, true);
        setCurrentNoteVersions((prev) => bumpVersionsHead(prev, myself));
    };

    const restoreNoteVersion = async (
        noteType: number,
        noteId: number,
        versionNo: number
    ): Promise<boolean> => {
        if (!accessToken) return false;
        const res = await restoreNoteVersionApi(myself, noteType, noteId, versionNo, accessToken);
        if (!res) return false;

        // Bypass both caches (IDB and the in-memory `useNoteData` map) and
        // fetch directly from the backend. The IDB row + the in-memory
        // cache row still hold the pre-restore body, so `loadNote`'s
        // cache-first path would short-circuit and leave the editor
        // showing stale content. Shared (4) and team (8) notes live on
        // the personal note table on the backend, so we alias.
        const backendNoteType = toBackendNoteType(noteType);
        const fetched = await loadSpecificNote(myself, backendNoteType, noteId, accessToken);
        if (fetched && !fetched.error) {
            // Write through every cache layer so the next tab open / data
            // hook sees the restored body, not the pre-restore one.
            addNote(backendNoteType, fetched);
            upsertNoteCache(fetched);
            if (backendNoteType === 1) {
                setCurrentMyNote(fetched as MyNoteProps);
            } else if (backendNoteType === 2) {
                setCurrentTaskNote(fetched as TaskNoteProps);
            } else if (backendNoteType === 3) {
                setCurrentChatNote(fetched as ChatNoteProps);
                // Chat-page panel keeps an isolated copy; refresh it too
                // when the active note matches so the panel reflects the
                // restored body without a tab-switch round-trip.
                const panelNote = chatPanelApi.note;
                if (panelNote && panelNote.noteId === noteId) {
                    chatPanelApi.setNote(fetched as ChatNoteProps);
                }
            }

            // Only bump the resync signal when we have fresh body data to
            // push into Yjs. Bumping on a fetch failure would replay the
            // stale pre-restore `currentNote.body` into the collab doc
            // and desync the client from the master row.
            setNoteResync((counts) => bumpNoteResync(counts, backendNoteType, noteId));
        }

        // Refresh the version list so the new restore marker shows up.
        await loadNoteVersionsFor(noteType, noteId);
        return true;
    };

    // ------------------------------------------------------------------
    // Team Notes — the shared "general" space
    // ------------------------------------------------------------------

    // Both loaders are now on a poll, so they keep the PREVIOUS array
    // when nothing changed. Without that, every tick hands back a fresh
    // array identity, which invalidates the `useMemo` trees built on it
    // and re-renders the whole sidebar on a timer for no reason.
    const getTeamNoteFolders = async () => {
        if (noTeamYet) return false;
        const loaded = await loadTeamNoteFolders(myself, accessToken);
        // See getChatNoteMeta: undefined on a failed request keeps the list, [] is a
        // real answer ("no team folders") and empties it.
        // Returns whether the list was loaded, as `getChatNoteMeta` does.
        reportNoteList("teamFolders", Array.isArray(loaded));
        if (!Array.isArray(loaded)) return false;
        setTeamNoteFolders((prev) => keepIfEqual(prev, loaded));
        return true;
    };
    getTeamNoteFoldersRef.current = getTeamNoteFolders;

    const getTeamNoteMeta = async () => {
        if (noTeamYet) return false;
        const loaded = await loadTeamNotesMeta(myself, accessToken);
        // See getChatNoteMeta: undefined on a failed request keeps the list, [] is a
        // real answer ("no team notes") and empties it.
        // Returns whether the list was loaded, as `getChatNoteMeta` does.
        if (!Array.isArray(loaded)) return false;
        setTeamNoteMeta((prev) => keepIfEqual(prev, loaded));
        return true;
    };
    getTeamNoteMetaRef.current = getTeamNoteMeta;

    const createTeamNoteFolderAction = async (
        input: CreateTeamFolderInput
    ): Promise<TeamNoteFolderProps | null> => {
        if (!accessToken) return null;
        const created = await createTeamNoteFolderApi(myself, input, accessToken);
        if (!created) return null;
        setTeamNoteFolders((prev) => [...prev, created]);
        if (input.parentFolderId != null) expandFolder(input.parentFolderId);
        expandFolder(created.folderId);
        return created;
    };

    const renameTeamNoteFolder = async (folderId: number, name: string) => {
        if (!accessToken) return;
        setTeamNoteFolders((prev) =>
            prev.map((f) => (f.folderId === folderId ? { ...f, name } : f))
        );
        const updated = await updateTeamNoteFolderApi(myself, folderId, { name }, accessToken);
        if (!updated) await getTeamNoteFolders();
    };

    const setTeamNoteFolderVisibility = async (
        folderId: number,
        visibility: NoteFolderVisibility | null
    ) => {
        if (!accessToken) return;
        const updated = await updateTeamNoteFolderApi(
            myself,
            folderId,
            { visibility },
            accessToken
        );
        // Always refetch: changing one folder's visibility re-resolves
        // `effectiveVisibility` (and possibly reachability) for its whole
        // subtree, which a local patch can't compute.
        await getTeamNoteFolders();
        if (!updated) await getTeamNoteMeta();
    };

    const moveTeamNoteFolder = async (
        folderId: number,
        newParentFolderId: number | null
    ): Promise<boolean> => {
        if (!accessToken) return false;
        if (newParentFolderId != null) {
            const descendants = collectDescendantFolderIds(teamNoteFolders, folderId);
            if (newParentFolderId === folderId || descendants.has(newParentFolderId)) {
                return false;
            }
        }
        const updated = await updateTeamNoteFolderApi(
            myself,
            folderId,
            { parentFolderId: newParentFolderId },
            accessToken
        );
        // Re-parenting changes inherited access down the subtree.
        await getTeamNoteFolders();
        return Boolean(updated);
    };

    const deleteTeamNoteFolderAction = async (
        folderId: number
    ): Promise<DeleteTeamFolderResult> => {
        if (!accessToken) return { ok: false, blocked: false };
        const result = await deleteTeamNoteFolderApi(myself, folderId, accessToken);
        if (result.ok) {
            // Every destroyed note leaves the tabs, the caches, the lists, Recents and
            // Favorites. Team notes are personal notes, so they live under the "my" tab
            // kind and the `my-note:` Yjs room.
            await dropDeletedNotesLocally("personal", result.deletedNoteIds);
            const deletedFolders = new Set(result.deletedFolderIds);
            const deletedNotes = new Set(result.deletedNoteIds);
            setTeamNoteFolders((prev) => prev.filter((f) => !deletedFolders.has(f.folderId)));
            setTeamNoteMeta((prev) => prev.filter((n) => !deletedNotes.has(n.noteId)));
        }
        return result;
    };

    // Heal tab buckets once the meta lists can disambiguate them.
    //
    // A tab opened from an activity click, a push URL or a history row
    // is created with bucket "my" — those surfaces only know backend
    // note types, and the team/shared meta may not have loaded yet when
    // the tab is born. Without this, such a tab keeps the My Notes
    // header and highlights the wrong sidebar section for its whole
    // life, surviving even a reload (the bucket is persisted).
    // `updateTabBucket` no-ops when already correct, so this converges
    // instead of looping.
    useEffect(() => {
        for (const tab of tabsApi.tabs) {
            if (tab.kind !== "my" || (tab.bucket ?? "my") !== "my") continue;
            if (teamNoteMeta.some((n) => n.noteId === tab.noteId)) {
                tabsApi.updateTabBucket(tab.noteId, "team");
            } else if (sharedNoteMeta.some((n) => n.noteId === tab.noteId)) {
                tabsApi.updateTabBucket(tab.noteId, "shared");
            }
        }
    }, [tabsApi.tabs, teamNoteMeta, sharedNoteMeta, tabsApi]);

    // Shared-with-me personal notes
    const getSharedNoteMeta = async () => {
        if (noTeamYet) return false;
        const loaded = await loadSharedNotesMeta(myself, accessToken);
        // See getChatNoteMeta: undefined on a failed request keeps the list.
        // Returns whether the list was loaded, as `getChatNoteMeta` does.
        if (!Array.isArray(loaded)) return false;
        setSharedNoteMeta((prev) => keepIfEqual(prev, loaded));
        return true;
    };

    // Recent notes functions
    const getRecentNotesMeta = async () => {
        if (noTeamYet) return;
        const loadedRecents = await loadRecentNotesMeta(myself, accessToken);
        reportNoteList("recents", !!loadedRecents);
        if (loadedRecents) {
            setRecentNotes(loadedRecents);
        }
    };

    // Record that the current user just opened a note. Optimistically
    // promote any locally-known matching meta row to the top of its
    // array with a fresh `tsOpenedAt` so the sidebar / home cards
    // reorder immediately, then POST to the backend. If the row isn't
    // already in local state (newly-created note, or a note that had
    // dropped out of the cap), refetch the full meta so the new entry
    // appears with full title/parent/etc.
    const recordNoteOpen = async (noteId: number, noteType: number) => {
        if (!accessToken) return;

        const nowIso = new Date().toISOString();
        let alreadyKnown = false;
        if (recentNotes) {
            if (noteType === 1) {
                alreadyKnown = recentNotes.personalNotes.some((n) => n.noteId === noteId);
            } else if (noteType === 2) {
                alreadyKnown = recentNotes.taskNotes.some((n) => n.noteId === noteId);
            } else if (noteType === 3) {
                alreadyKnown = recentNotes.chatNotes.some((n) => n.noteId === noteId);
            }
        }

        if (alreadyKnown && recentNotes) {
            const promote = <T extends { noteId: number; tsOpenedAt: string }>(arr: T[]): T[] => {
                const idx = arr.findIndex((n) => n.noteId === noteId);
                if (idx === -1) return arr;
                const updated = { ...arr[idx], tsOpenedAt: nowIso };
                return [updated, ...arr.slice(0, idx), ...arr.slice(idx + 1)];
            };
            if (noteType === 1) {
                setRecentNotes({
                    ...recentNotes,
                    personalNotes: promote(recentNotes.personalNotes),
                });
            } else if (noteType === 2) {
                setRecentNotes({
                    ...recentNotes,
                    taskNotes: promote(recentNotes.taskNotes),
                });
            } else if (noteType === 3) {
                setRecentNotes({
                    ...recentNotes,
                    chatNotes: promote(recentNotes.chatNotes),
                });
            }
        }

        try {
            const result = await recordNoteOpenApi(myself, noteId, noteType, accessToken);
            if (result && !alreadyKnown) {
                await getRecentNotesMeta();
            }
        } catch (error) {
            console.error("Error recording note open:", error);
        }
    };

    initCurrentMyNoteChain({
        myNoteMeta: myNoteMeta,
        currentMyNoteChain: currentMyNoteChain,
        setCurrentMyNoteChain: setCurrentMyNoteChain,
    });

    updataMyNoteChain({
        currentMyNote: currentMyNote,
        myNoteMetaTree: myNoteMetaTree,
        currentMyNoteChain: currentMyNoteChain,
        setCurrentMyNoteChain: setCurrentMyNoteChain,
        allNoteIdChains: allNoteIdChains,
        setAllNoteIdChains: setAllNoteIdChains,
        tabItems: tabItems,
        selectedTabIndex: selectedTabIndex,
    });

    // Sticky auto-expand: whenever a chain extends (selecting a deeper note,
    // opening a new tab, etc.), make sure every ancestor is in the expanded
    // set. Never removes — matches the legacy "only auto-expand, don't
    // auto-collapse" rule the per-renderer useEffect enforced.
    //
    // ANCESTORS ONLY. A chain runs root → … → the open note, so its last
    // element is the note itself; expanding that would unfold the open
    // note's own child notes, which is not what "reveal the note I just
    // opened" means. The user still opens them from the row's chevron.
    useEffect(() => {
        setExpandedNodeIds((prev) => {
            let changed = false;
            const next = new Set(prev);
            const addKey = (key: string) => {
                if (!next.has(key)) {
                    next.add(key);
                    changed = true;
                }
            };
            const ancestors = <T>(chain: T[] | undefined): T[] => chain?.slice(0, -1) ?? [];
            ancestors(currentMyNoteChain).forEach((n) => addKey(`1-${n.noteId}`));
            ancestors(currentTaskNoteChain).forEach((n) => addKey(`2-${n.noteId}`));
            ancestors(currentChatNoteChain).forEach((n) => addKey(`3-${n.noteId}`));
            // Deep-link reveal for foldered notes: the note-ancestor
            // chain alone can't open the CONTAINING sidebar folders, so
            // a note deep inside collapsed folders would stay hidden.
            // The chain's first element is the root note, which carries
            // folderId — expand its whole folder-ancestor chain.
            const chainRoot = currentMyNoteChain?.[0];
            if (chainRoot) {
                collectFolderAncestorIds(myNoteFolders, chainRoot.folderId ?? null).forEach(
                    (fid) => addKey(`folder-${fid}`)
                );
            }

            // Team notes get none of the above for free. They aren't in
            // `myNoteMeta`, so `currentMyNoteChain` is empty for them and
            // neither the note-ancestor keys nor the folder reveal above
            // ever fire — which is why opening one from a tab left the
            // Team Notes tree collapsed and nothing highlighted.
            //
            // Resolve the note's own row instead: expand its containing
            // TEAM folder chain, and key its note ancestors on bucket 8,
            // which is the noteType the team rows render with.
            const activeTab = tabsApi.activeTab;
            if (activeTab?.kind === "my" && activeTab.bucket === "team") {
                const row = teamNoteMeta.find((n) => n.noteId === activeTab.noteId);
                if (row) {
                    // Walk up the note-parent chain so a sub-note reveals
                    // its parents, then the folder chain of the root.
                    let cursor: TeamNoteMetaProps | undefined = row;
                    const seen = new Set<number>();
                    while (cursor && !seen.has(cursor.noteId)) {
                        seen.add(cursor.noteId);
                        const parentId: number | null = cursor.parentNoteId;
                        if (parentId == null) break;
                        addKey(`8-${parentId}`);
                        cursor = teamNoteMeta.find((n) => n.noteId === parentId);
                    }
                    collectFolderAncestorIds(
                        teamNoteFolders,
                        cursor?.folderId ?? row.folderId ?? null
                    ).forEach((fid) => addKey(`folder-${fid}`));
                }
            }
            for (const tabKey in allNoteIdChains) {
                const dash = tabKey.indexOf("-");
                if (dash <= 0) continue;
                const typePrefix = tabKey.slice(0, dash);
                const ids = allNoteIdChains[tabKey];
                if (!ids) continue;
                // Same ancestors-only rule: the last id is the tab's own
                // note.
                for (const id of ids.slice(0, -1)) addKey(`${typePrefix}-${id}`);
            }
            return changed ? next : prev;
        });
    }, [
        currentMyNoteChain,
        currentTaskNoteChain,
        currentChatNoteChain,
        allNoteIdChains,
        myNoteFolders,
        // Team reveal depends on the active tab plus both team lists —
        // the folder list often arrives AFTER the tab opens, so this has
        // to re-run when it lands or the reveal is silently skipped.
        tabsApi.activeTab,
        teamNoteMeta,
        teamNoteFolders,
    ]);

    // Initialize note states
    // The note lists are not loaded at boot (MIP-2725): whatever is about to read them
    // calls `ensureNoteLists`. Four of them (my notes and folders, task notes, chat notes)
    // and, unless the notes sidebar loads those itself, the shared and team ones. A note
    // LINK reads one family only, so it calls `ensureLinkedNoteList` (MIP-2999). Until
    // a list is asked for, the change refresh leaves it alone (`noteListWanted`).
    const noteListsWantedRef = useRef(false);
    const linkedNoteListsRef = useRef(new Set<NoteListName>());
    const noteListTeamsRef = useRef(new Map<NoteListName, string>());
    const teamIdRef = useRef(myself.teamId);
    teamIdRef.current = myself.teamId;
    const noteListLoadersRef = useRef({} as Record<NoteListName, () => Promise<boolean>>);
    noteListLoadersRef.current = {
        my: getMyNoteMeta,
        myFolders: async () => {
            await getMyNoteFolders();
            return true;
        },
        task: getTaskNoteMeta,
        chat: getChatNoteMeta,
        shared: getSharedNoteMeta,
        teamFolders: getTeamNoteFolders,
        team: getTeamNoteMeta,
    };
    const loadNoteLists = useCallback(async (names: readonly NoteListName[]) => {
        const teamId = teamIdRef.current;
        if (!teamId) return;
        const load = async (name: NoteListName, retry = true): Promise<void> => {
            const loaded = () => noteListTeamsRef.current.get(name) === teamId;
            if (loaded()) return;
            await coalesceInFlight(`note-list-${name}:${teamId}`, async () => {
                if (await noteListLoadersRef.current[name]()) {
                    noteListTeamsRef.current.set(name, teamId);
                }
            });
            // The tokens were recorded at boot, so no change tick would ask again: one
            // retry here, and a later reader asks again too.
            if (!retry || loaded()) return;
            setTimeout(() => {
                if (teamIdRef.current === teamId) void load(name, false);
            }, NOTE_LIST_RETRY_MS);
        };
        await Promise.all(names.map((name) => load(name)));
    }, []);
    const ensureNoteLists = useCallback(
        async (options?: { withShared?: boolean }) => {
            if (!teamIdRef.current) return;
            noteListsWantedRef.current = true;
            await loadNoteLists(
                options?.withShared === false
                    ? OWN_NOTE_LISTS
                    : [...OWN_NOTE_LISTS, ...SHARED_NOTE_LISTS]
            );
        },
        [loadNoteLists]
    );
    const ensureLinkedNoteList = useCallback(
        async (noteKind: string) => {
            if (!teamIdRef.current) return;
            const names: readonly NoteListName[] =
                noteKind === "task" || noteKind === "chat" ? [noteKind] : PERSONAL_NOTE_LISTS;
            names.forEach((name) => linkedNoteListsRef.current.add(name));
            await loadNoteLists(names);
        },
        [loadNoteLists]
    );
    const noteListWanted = useCallback(
        (name: NoteListName) => noteListsWantedRef.current || linkedNoteListsRef.current.has(name),
        []
    );

    const initializeNoteStates = () => {
        // The lists below are emptied, so the next reader loads them again.
        noteListTeamsRef.current.clear();
        // Reset all note states to initial values
        setCurrentChatNote(null);
        setChatNoteMeta([]);
        setCurrentTaskNote(null);
        setTaskNoteMeta([]);
        setCurrentMyNote(null);
        setMyNoteMeta([]);
        setMyNoteFolders([]);
        setIsTaskNoteVisible(false);
        setIsTaskVisibleInNote(false);
        setCurrentChatNoteChain(undefined);
        setCurrentMyNoteChain(undefined);
        setCurrentTaskNoteChain(undefined);
        // metaTree state is derived from the meta arrays via useMemo —
        // clearing meta above is sufficient; no separate tree reset needed.
        setNewlyCreatedMyNotes([]);
        setNewlyCreatedTaskNotes([]);
        setNewlyCreatedChatNotes([]);
        setAllNoteIdChains({});
        setRecentNotes(null);
    };

    // Reset note states (for service switching)
    const resetNoteStates = () => {
        setIsTaskNoteVisible(false);
        setIsTaskVisibleInNote(false);
        setCurrentChatNote(null);
        setCurrentTaskNote(null);
        setCurrentMyNote(null);
    };

    // Note loading entry point. Now synchronous in spirit: it opens (or
    // focuses) the tab immediately via `tabsApi.openTab`, and the
    // active-tab effect below fetches the body and populates
    // `currentXxxNote` for legacy consumers. The optional fetch here is
    // only needed when we don't yet know enough about the note to build a
    // tab (no project/task/chat ids), e.g. when called from URL routing.
    const loadNote = async (noteType: number, noteId: number, _nextTabIndex: number) => {
        if (!accessToken) return;
        // A click on a note whose body is not cached and whose request FAILED used
        // to do nothing at all (MIP-1276): no tab, no message. `loadSpecificNote`
        // resolves undefined on a failed request; a 403 is `{ error: "forbidden" }` and, with no
        // tab open, ends on the pane's access-request panel (MIP-1330).
        const requestedType = noteType;
        const openSeq = ++openSeqRef.current;
        // A new open supersedes whatever the last one was waiting on.
        setOpeningNote(null);
        // The click is about to wait on the network (an IndexedDB hit opens at once, below, and
        // never says so): the pane says a note is opening instead of "No Note Selected".
        const beginFetch = () => {
            if (openSeq === openSeqRef.current)
                setOpeningNote({ noteType: requestedType, noteId });
        };
        // `loadSpecificNote`: undefined = request failed, { error: "not_found" } = 404,
        // { error: "forbidden" } = 403.
        const reportOpenFailed = (fetched: { error?: string } | undefined) => {
            if (openSeq !== openSeqRef.current) return;
            if (fetched && fetched.error !== "not_found" && fetched.error !== "forbidden") {
                // Some other answer that is not this note: nothing to report; a Retry in
                // flight is over.
                setNoteOpenFailure(null);
                return;
            }
            const reason = !fetched
                ? "failed"
                : fetched.error === "forbidden"
                  ? "forbidden"
                  : "not_found";
            if (tabCountRef.current === 0) {
                setNoteOpenFailure({
                    noteType: requestedType,
                    noteId,
                    reason,
                    retrying: false,
                });
                return;
            }
            const msgs = getMessages();
            // A note is open already, so the pane keeps showing it; the toast says why this
            // click did nothing. 403 has no Retry (a new request, not a retry, gets access).
            toast.error(
                reason === "forbidden"
                    ? msgs.notes.accessRequest.heading
                    : reason === "not_found"
                      ? msgs.notes.placeholder.noteNotFoundTitle
                      : msgs.notes.editor.loadFailed,
                {
                    id: `note-open-failed-${requestedType}-${noteId}`,
                    action:
                        reason !== "failed"
                            ? undefined
                            : {
                                  label: msgs.common.actions.retry,
                                  onClick: () =>
                                      void loadNote(requestedType, noteId, _nextTabIndex),
                              },
                }
            );
        };
        setNoteOpenFailure((f) =>
            f && f.noteType === requestedType && f.noteId === noteId ? { ...f, retrying: true } : f
        );
        try {
            // Shared (4) and team (8) notes live in note_type=1 on the
            // backend; those codes exist only to drive the sidebar bucket
            // and the route, so alias to the personal load path here.
            // Capture which SECTION the click came from before the type
            // is normalized — the tab has to carry the bucket from here.
            //
            // A caller saying "my" is a DEFAULT, not knowledge: activity
            // clicks, push URLs and history rows all say 1 because the
            // backend only has three types. Verify it against the loaded
            // meta lists, or a team note opened from any of those paths
            // lands under the My Notes header with no sidebar row. An
            // explicit "shared"/"team" from the sidebar is trusted as-is.
            let bucket = bucketFromNoteType(noteType);
            if (bucket === "my") {
                if (teamNoteMeta.some((n) => n.noteId === noteId)) bucket = "team";
                else if (sharedNoteMeta.some((n) => n.noteId === noteId)) bucket = "shared";
            }
            noteType = toBackendNoteType(noteType);
            if (noteType === 1) {
                const cached = await noteService.getPersonalNote(noteId);
                if (cached) {
                    const myNote = fillNoteCache<MyNoteProps>({ ...cached, noteType: 1 });
                    tabsApi.openTab(noteToTab(myNote, myself.teamId, bucket));
                    return;
                }
                beginFetch();
                const fetched: MyNoteProps = await loadSpecificNote(
                    myself,
                    1,
                    noteId,
                    accessToken
                );
                if (fetched && !fetched.error && fetched.noteType === 1) {
                    // Use the note the cache kept, not the row we read: if a
                    // rename landed while this fetch was in flight, `fetched`
                    // is already stale and would put the old title on the tab.
                    tabsApi.openTab(noteToTab(cacheFetchedNote(fetched), myself.teamId, bucket));
                } else {
                    reportOpenFailed(fetched);
                }
                return;
            }
            if (noteType === 2) {
                const cached = await noteService.getTaskNote(noteId);
                if (cached) {
                    const taskNote = fillNoteCache<TaskNoteProps>({ ...cached, noteType: 2 });
                    tabsApi.openTab(noteToTab(taskNote, myself.teamId));
                    return;
                }
                beginFetch();
                const fetched: TaskNoteProps = await loadSpecificNote(
                    myself,
                    2,
                    noteId,
                    accessToken
                );
                if (fetched && !fetched.error && fetched.noteType === 2) {
                    tabsApi.openTab(noteToTab(cacheFetchedNote(fetched), myself.teamId));
                } else {
                    reportOpenFailed(fetched);
                }
                return;
            }
            const cached = await noteService.getChatNote(noteId);
            if (cached) {
                const chatNote = fillNoteCache<ChatNoteProps>({ ...cached, noteType: 3 });
                tabsApi.openTab(noteToTab(chatNote, myself.teamId));
                return;
            }
            beginFetch();
            const fetched: ChatNoteProps = await loadSpecificNote(myself, 3, noteId, accessToken);
            if (fetched && !fetched.error && fetched.noteType === 3) {
                tabsApi.openTab(noteToTab(cacheFetchedNote(fetched), myself.teamId));
            } else {
                reportOpenFailed(fetched);
            }
        } catch (error) {
            console.error("Error loading note:", error);
            setNoteOpenFailure((f) => (f ? { ...f, retrying: false } : f));
        } finally {
            // Only the latest open ends the wait: an older one finishing must not clear the newer's.
            if (openSeq === openSeqRef.current) setOpeningNote(null);
        }
    };

    const retryNoteOpen = () => {
        if (noteOpenFailure) void loadNote(noteOpenFailure.noteType, noteOpenFailure.noteId, -1);
    };

    // No-op kept for backwards compatibility with `useServiceInitialization`.
    // Tab persistence and rehydration are now driven by `useNoteTabs`.
    const popInitialNote = async () => {
        // tabsApi.rehydrate() runs automatically on team change; no-op here.
        return;
    };

    // Persist current note type to localStorage
    useEffect(() => {
        localStorage.setItem("currentNoteType", currentNoteType.toString());
    }, [currentNoteType]);

    // Sync the legacy `current{My,Task,Chat}Note` fields from the active
    // tab. This keeps unmigrated consumers working while tab switching
    // remains synchronous (the only async path is the data fetch below,
    // scoped to the active tab via React's render lifecycle).
    //
    // To avoid a one-render "blackout" when crossing note types, we
    // first try the in-memory cache synchronously and set the new
    // current* note in the same render the active tab flips. Only if
    // the cache misses do we clear the previous current* values and
    // fall back to the async IDB / backend path.
    useEffect(() => {
        const active = tabsApi.activeTab;
        if (!active) {
            setCurrentMyNote(null);
            setCurrentTaskNote(null);
            setCurrentChatNote(null);
            return;
        }

        // Shared (4) and team (8) notes ride the same tab kind ("my") as
        // owned personal notes, so the bucket has to come off the TAB —
        // it's the only thing that knows which section the note was
        // opened from. This drives the sidebar highlight, the
        // routing-write effect, and `NoteTreeRenderer.isSelected`, so
        // getting it wrong highlights the wrong section entirely.
        //
        // The shared-meta probe stays as a fallback for tabs persisted
        // before buckets existed, which rehydrate without one.
        const personalBucketType = () => {
            if (active.kind === "my" && active.bucket) {
                return noteTypeFromBucket(active.bucket);
            }
            return sharedNoteMeta.some((n) => n.noteId === active.noteId) ? 4 : 1;
        };

        // Synchronous cache hit: write the new current* note, drop the
        // other kinds, and let the renderer pick it up in this render.
        // This is the common case — every `openTab` / `update` path
        // already calls `upsertNoteCache`.
        const cachedSync = getCachedNote(active.kind, active.noteId);
        if (cachedSync) {
            if (active.kind === "my") {
                setCurrentMyNote(cachedSync as MyNoteProps);
                setCurrentTaskNote(null);
                setCurrentChatNote(null);
                setCurrentNoteType(personalBucketType());
            } else if (active.kind === "task") {
                setCurrentTaskNote(cachedSync as TaskNoteProps);
                setCurrentMyNote(null);
                setCurrentChatNote(null);
                setCurrentNoteType(2);
            } else {
                setCurrentChatNote(cachedSync as ChatNoteProps);
                setCurrentMyNote(null);
                setCurrentTaskNote(null);
                setCurrentNoteType(3);
            }
            recordNoteOpen(
                active.noteId,
                active.kind === "my" ? 1 : active.kind === "task" ? 2 : 3
            );
            return;
        }

        // Cache miss: drop other-kind stale notes before the async
        // fetch, so the renderer doesn't momentarily show the previous
        // tab's content. The same-kind value is left alone — if it's
        // for the same noteId, the renderer's keying skips a remount;
        // otherwise it's about to be overwritten.
        if (active.kind !== "my") setCurrentMyNote(null);
        if (active.kind !== "task") setCurrentTaskNote(null);
        if (active.kind !== "chat") setCurrentChatNote(null);

        let cancelled = false;
        const fetchAndSet = async () => {
            try {
                if (active.kind === "my") {
                    const cached = await noteService.getPersonalNote(active.noteId);
                    if (cancelled) return;
                    if (cached) {
                        const myNote = fillNoteCache<MyNoteProps>({ ...cached, noteType: 1 });
                        setCurrentMyNote(myNote);
                        setCurrentNoteType(personalBucketType());
                        recordNoteOpen(active.noteId, 1);
                        return;
                    }
                    if (!accessToken) return;
                    const fetched: MyNoteProps = await loadSpecificNote(
                        myself,
                        1,
                        active.noteId,
                        accessToken
                    );
                    if (cancelled) return;
                    if (fetched && !fetched.error && fetched.noteType === 1) {
                        // The cache's copy wins over this read (see
                        // `cacheFetchedNote`) — render that one, or a rename
                        // that landed mid-fetch is undone on screen.
                        setCurrentMyNote(cacheFetchedNote(fetched));
                        setCurrentNoteType(personalBucketType());
                        recordNoteOpen(active.noteId, 1);
                    }
                    return;
                }
                if (active.kind === "task") {
                    const cached = await noteService.getTaskNote(active.noteId);
                    if (cancelled) return;
                    if (cached) {
                        const taskNote = fillNoteCache<TaskNoteProps>({ ...cached, noteType: 2 });
                        setCurrentTaskNote(taskNote);
                        setCurrentNoteType(2);
                        recordNoteOpen(active.noteId, 2);
                        return;
                    }
                    if (!accessToken) return;
                    const fetched: TaskNoteProps = await loadSpecificNote(
                        myself,
                        2,
                        active.noteId,
                        accessToken
                    );
                    if (cancelled) return;
                    if (fetched && !fetched.error && fetched.noteType === 2) {
                        setCurrentTaskNote(cacheFetchedNote(fetched));
                        setCurrentNoteType(2);
                        recordNoteOpen(active.noteId, 2);
                    }
                    return;
                }
                const cached = await noteService.getChatNote(active.noteId);
                if (cancelled) return;
                if (cached) {
                    const chatNote = fillNoteCache<ChatNoteProps>({ ...cached, noteType: 3 });
                    setCurrentChatNote(chatNote);
                    setCurrentNoteType(3);
                    recordNoteOpen(active.noteId, 3);
                    return;
                }
                if (!accessToken) return;
                const fetched: ChatNoteProps = await loadSpecificNote(
                    myself,
                    3,
                    active.noteId,
                    accessToken
                );
                if (cancelled) return;
                if (fetched && !fetched.error && fetched.noteType === 3) {
                    setCurrentChatNote(cacheFetchedNote(fetched));
                    setCurrentNoteType(3);
                    recordNoteOpen(active.noteId, 3);
                }
            } catch (error) {
                console.error("Error syncing active tab note:", error);
            }
        };
        fetchAndSet();
        return () => {
            cancelled = true;
        };
        // `myself`/`accessToken`/`recordNoteOpen` deliberately omitted to
        // avoid re-running on token refresh or memo churn — the effect
        // re-runs every time the active tab id changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tabsApi.activeTabId]);

    // Refresh note role members + versions whenever the active note
    // changes so the header's avatar strip / Share button and the ⋮
    // "View versions" item see fresh data.
    //
    // Depends on the RESOLVED note id, not just `activeTabId`: on a page
    // refresh the restored `activeTabId` is set a tick before `tabs`
    // populate, so `activeTab` (a `tabs.find(...)`) is momentarily null.
    // Keying on `activeTabId` alone, this effect ran once against that
    // null, cleared members/versions, and never re-fired (the id never
    // changed once the tab resolved) — so version history stayed empty
    // until the user switched tabs and back. `activeTab?.noteId` flips
    // from undefined to the real id when the tab resolves, re-running us.
    useEffect(() => {
        const active = tabsApi.activeTab;
        if (!active) {
            setCurrentNoteMembers([]);
            return;
        }
        const nt = active.kind === "my" ? 1 : active.kind === "task" ? 2 : 3;
        loadNoteMembers(nt, active.noteId);
        loadNoteVersionsFor(nt, active.noteId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tabsApi.activeTabId, tabsApi.activeTab?.noteId]);

    return {
        // New tab-strip + chat-panel APIs (synchronous, race-free).
        tabsApi,
        chatPanelApi,

        // Note type and tabs
        currentNoteType,
        setCurrentNoteType,
        tabItems,
        setTabItems,
        selectedTabIndex,
        setSelectedTabIndex,

        // Chat notes
        currentChatNote,
        setCurrentChatNote,
        chatNoteMeta,
        setChatNoteMeta,
        currentChatNoteChain,
        setCurrentChatNoteChain,
        getChatNoteMeta,

        // Task notes
        currentTaskNote,
        setCurrentTaskNote,
        taskNoteMeta,
        setTaskNoteMeta,
        currentTaskNoteChain,
        setCurrentTaskNoteChain,
        getTaskNoteMeta,
        openOrCreateTaskNote,

        // My notes
        currentMyNote,
        setCurrentMyNote,
        myNoteMeta,
        setMyNoteMeta,
        currentMyNoteChain,
        setCurrentMyNoteChain,
        getMyNoteMeta,
        myNoteFolders,
        myNoteFolderForest,
        getMyNoteFolders,
        ensureNoteLists,
        ensureLinkedNoteList,
        noteListWanted,
        createMyNoteFolder: createMyNoteFolderAction,
        renameMyNoteFolder,
        moveMyNoteFolder,
        deleteMyNoteFolder: deleteMyNoteFolderAction,
        moveMyNoteToFolder: moveMyNoteToFolderAction,
        isFolderExpanded,
        toggleFolderExpanded,
        expandFolder,
        moveTaskNoteToTask,
        moveChatNoteToChat,
        deleteMyNoteById,
        forceDeleteNoteById,
        deleteTaskNoteById,
        deleteChatNoteById,

        // Favorite notes
        favoriteNotes,
        setFavoriteNotes,
        favoriteNoteIds,
        isFolderFavorited,
        toggleFolderFavorite,
        revealFolder,
        highlightedFolderId,
        getFavoriteNotesMeta,
        toggleFavorite,
        isNoteFavorited,

        // Recent notes
        recentNotes,
        setRecentNotes,
        getRecentNotesMeta,
        recordNoteOpen,

        // Note role management (sharing)
        currentNoteMembers,
        setCurrentNoteMembers,
        loadNoteMembers,
        grantNoteRole,
        revokeNoteRole,

        // Note version history
        currentNoteVersions,
        currentNoteVersionsKey,
        currentNoteVersionsFailed,
        setCurrentNoteVersions,
        loadNoteVersionsFor,
        bumpNoteVersionsHead,
        restoreNoteVersion,
        noteResync,

        // Shared-with-me personal notes
        patchPersonalNoteMeta,

        teamNoteFolders,
        teamNoteFolderForest,
        teamNoteMeta,
        teamNoteMetaTree,
        getTeamNoteFolders,
        getTeamNoteMeta,
        createTeamNoteFolder: createTeamNoteFolderAction,
        renameTeamNoteFolder,
        setTeamNoteFolderVisibility,
        moveTeamNoteFolder,
        deleteTeamNoteFolder: deleteTeamNoteFolderAction,

        sharedNoteMeta,
        setSharedNoteMeta,
        sharedNoteMetaTree,
        getSharedNoteMeta,

        // Visibility states
        isTaskNoteVisible,
        setIsTaskNoteVisible,
        // The task page's note pane has no close control of its own, so
        // it must never render without a note in it. `tabsApi.tabs` is
        // the right signal rather than `currentTaskNote`: tabs move only
        // on an explicit open/close, so the pane can't unmount and
        // remount (a visible flash in a PanelGroup) during the async
        // gap while the active tab's note resolves.
        isTaskNotePaneVisible: isNotePaneVisible({
            isVisible: isTaskNoteVisible,
            hasOpenNote: tabsApi.tabs.length > 0,
        }),
        isTaskVisibleInNote,
        setIsTaskVisibleInNote,

        // Note metadata trees (derived; no setters)
        myNoteMetaTree,
        taskNoteMetaTree,
        chatNoteMetaTree,
        allNoteIdChains,
        setAllNoteIdChains,

        // Lifted note-tree expand state
        expandNode,
        isNodeExpanded,
        toggleNodeExpanded,

        // Note creation functions. The three a person triggers show the top bar while the
        // server makes the note (MIP-2919): the new tab only opens once it answers.
        handleCreateNewChatNote: oneNoteAtATime("Chat", handleCreateNewChatNote),
        handleCreateNewChatNoteIfNotExist,
        handleCreateNewTaskNote: oneNoteAtATime("Task", handleCreateNewTaskNote),
        handleCreateNewMyNote: oneNoteAtATime("My", handleCreateNewMyNote),

        // Note loading function
        loadNote,
        noteOpenFailure,
        openingNote,
        retryNoteOpen,
        clearNoteOpenFailure,

        // Initialize and reset functions
        initializeNoteStates,
        resetNoteStates,
        popInitialNote,
    };
};
