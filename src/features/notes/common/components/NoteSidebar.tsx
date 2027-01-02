import {
    ComponentProps,
    createContext,
    memo,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import CreateNewFolderRoundedIcon from "@mui/icons-material/CreateNewFolderRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DriveFileMoveRoundedIcon from "@mui/icons-material/DriveFileMoveRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import FileUploadRoundedIcon from "@mui/icons-material/FileUploadRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import NoteAddRoundedIcon from "@mui/icons-material/NoteAddRounded";
import { Box, Button, Chip, IconButton, List, Sheet, Typography } from "@mui/joy";
import { useColorScheme, useTheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { HideListButton } from "../../../../components/layout/listPane/ListPaneButtons";
import { FAB_CLEARANCE_VAR } from "../../../../components/layout/spotlightFabPosition";
import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { GMAvatar } from "../../../../components/ui/avatars/GMAvatar";
import { MDMAvatarButton } from "../../../../components/ui/avatars/MDMAvatarButton";
import { ProjectAvatar } from "../../../../components/ui/avatars/ProjectAvatar";
import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { ForceDeleteDialog } from "../../../../components/ui/modal/ForceDeleteDialog";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { SectionHeader } from "../../../../components/ui/nav/SectionHeader";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { useTokenSession } from "../../../../hooks/common/useTokenSession";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { fmt, Messages, useTranslation } from "../../../../i18n";
import { compareText } from "../../../../i18n/collate";
import { useSyncBanner } from "../../../../services/syncStatus";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { AllChatProps } from "../../../../types/chat";
import {
    ChatNoteMetaProps,
    MyNoteFolderTreeNode,
    MyNoteMetaProps,
    MyNoteMetaTreeNode,
    NoteFolderTagProps,
    SharedNoteMetaTreeNode,
    TaskNoteMetaProps,
    TeamNoteFolderTreeNode,
} from "../../../../types/notes";
import { folderIdOfNote } from "../../../../utils/note";
import { relayCrossTeamRequest } from "../../../admin/services/crossTeamNotice";
import { offerExternalShare } from "../../../admin/services/teamConnections";
import { formatTaskDisplayId } from "../../../tasks/utils/taskDisplayId";
import { ChildNoteCreator } from "../../chat-notes/components/ChildNoteCreator";
import { DecisionsRow } from "../../decisions/DecisionsRow";
import {
    FolderActionHandlers,
    MyNoteFolderTree,
} from "../../my-notes/components/MyNoteFolderTree";
import { ModalDeleteFolder } from "../../my-notes/modals/ModalDeleteFolder";
import { ModalFolderName } from "../../my-notes/modals/ModalFolderName";
import { ModalMoveToFolder } from "../../my-notes/modals/ModalMoveToFolder";
import { NoteTagFilterMenu } from "../../tags/NoteTagFilterMenu";
import { useNoteTags } from "../../tags/noteTagsStore";
import {
    TeamFolderActionHandlers,
    TeamNoteFolderTree,
} from "../../team-notes/components/TeamNoteFolderTree";
import { ModalTeamFolderMembers } from "../../team-notes/modals/ModalTeamFolderMembers";
import { ModalTeamFolderName } from "../../team-notes/modals/ModalTeamFolderName";
import { ModalTeamFolderTags } from "../../team-notes/modals/ModalTeamFolderTags";
import { folderTagChipSx } from "../../team-notes/modals/modalTeamFolderTagsHelpers";
import { isInGuestFolder, splitFoldersByOwnership } from "../../team-notes/utils/guestFolders";
import { ModalNoteTemplates } from "../../templates/ModalNoteTemplates";
import {
    loadTeamNoteTemplate,
    loadTeamNoteTemplates,
    type TeamNoteTemplate,
} from "../../templates/teamNoteTemplates";
import {
    buildTemplateMenuItems,
    defaultTemplatePick,
    resolveTemplate,
    type ResolvedTemplate,
    type TemplatePick,
} from "../../templates/templateMenuItems";
import {
    ActiveNoteTabContext,
    ActiveNoteTabRefContext,
    NoteOpenTickContext,
} from "../context/ActiveNoteTabContext";
import { useNoteUnread } from "../context/noteUnreadState";
import {
    DraggableNoteRow,
    DroppableNoteList,
    SidebarDndProvider,
    SidebarNoteMove,
} from "../dnd/sidebarNoteDnd";
import { chatContainerId, myRootContainerId, taskContainerId } from "../dnd/sidebarNoteDndHelpers";
import { useNoteFilter } from "../hooks/useNoteFilter";
import { useNoteTreeState } from "../hooks/useNoteTreeState";
import { exportNoteMarkdown } from "../services/exportNoteMarkdown";
import { ChatNoteMetaTreeNode, TaskNoteMetaTreeNode } from "../types/noteTypes";
import {
    readShowClosedMilestones,
    writeShowClosedMilestones,
} from "../utils/closedMilestonesPref";
import { filterNotesByTitle } from "../utils/filterNotes";
import { chatRows } from "../utils/flattenNoteGroups";
import { buildLocationSources, noteLocation, type LocationLabels } from "../utils/noteLocation";
import { isPersonalNoteBucket, toBackendNoteType } from "../utils/noteTypeAlias";
import { sectionOfTab, type OpenNoteTab } from "../utils/openNote";
import { useRevealNonce } from "../utils/sidebarReveal";
import {
    buildTaskFolders,
    folderHoldsNote,
    hideFinishedMilestoneFolders,
    type TaskFolder,
} from "../utils/taskNoteFolders";
import { ClosedMilestonesToggle } from "./ClosedMilestonesToggle";
import { FavoriteFolderItem } from "./FavoriteFolderItem";
import { FavoriteNoteItem } from "./FavoriteNoteItem";
import { FavoriteNoteSection } from "./FavoriteNoteSection";
import { GroupedNoteSection } from "./GroupedNoteSection";
import { LazyModalImportMarkdown } from "./LazyModalImportMarkdown";
import { ModalDeleteNote } from "./ModalDeleteNote";
import { ExportFolderTarget, ModalExportFolder } from "./ModalExportFolder";
import type { ImportMarkdownContext } from "./ModalImportMarkdown";
import { NoteFilterResults } from "./NoteFilterResults";
import { NoteListState } from "./NoteListState";
import { NoteOriginIcon } from "./noteOrigin";
import { NotePinnedSection } from "./NotePinnedSection";
import { NoteSearchBar } from "./NoteSearchBar";
import {
    NoteSidebarCM,
    NoteSidebarRowNM,
    NoteSidebarShellNM,
    NoteSidebarTEM,
    useNoteSidebarSlices,
} from "./noteSidebarSlices";
import { NoteTreeRenderer } from "./NoteTreeRenderer";
import { NoteTypeSection } from "./NoteTypeSection";
import { RecentNoteItem } from "./RecentNoteItem";
import { RecentNotesList, RecentRow } from "./RecentNotesList";

interface ChatGroup {
    chatId: number;
    chatType: number;
    chatName: string;
    // Anchor new notes created from this folder's "⋯" menu the way the
    // folder's existing notes are anchored. A chat folder can mix
    // channel-level and thread-level notes (the grouping keys on chatId
    // alone), so prefer a channel-level one and fall back to the first
    // note — see `groupChatNotes`.
    isThread: boolean;
    threadId?: number;
    notes: ChatNoteMetaTreeNode[];
}

interface ChatTypeGroup {
    chatType: number;
    chatTypeName: string;
    chats: ChatGroup[];
}

// Utility function to group chat notes by chat type, then by chat name
function groupChatNotes(
    notes: ChatNoteMetaTreeNode[],
    allChats: AllChatProps[],
    t: Messages
): ChatTypeGroup[] {
    const chatTypeMap: Map<number, ChatTypeGroup> = new Map();

    for (const note of notes) {
        const chatTypeName = note.chatTypeName || getChatTypeLabel(note.chatType, t);
        const groupKey = note.chatType === 4 ? 1 : note.chatType;

        if (!chatTypeMap.has(groupKey)) {
            chatTypeMap.set(groupKey, {
                chatType: groupKey,
                chatTypeName: getChatTypeLabel(groupKey, t),
                chats: [],
            });
        }
        const chatTypeGroup = chatTypeMap.get(groupKey)!;

        let chatGroup = chatTypeGroup.chats.find(
            (c) => c.chatType === note.chatType && c.chatId === note.chatId
        );
        if (!chatGroup) {
            // PUNCH LIST (v3 chatId migration): `AllChatProps.chatId` is
            // `string` post-flip; `note.chatId` is still `number` (legacy
            // note schema). Stringify at the comparison.
            const resolvedName =
                note.chatName ||
                allChats.find(
                    (c) => c.chatType === note.chatType && c.chatId === String(note.chatId)
                )?.chatName ||
                `${chatTypeName} ${note.chatId}`;
            chatGroup = {
                chatId: note.chatId,
                chatType: note.chatType,
                chatName: resolvedName,
                isThread: note.isThread,
                threadId: note.threadId,
                notes: [],
            };
            chatTypeGroup.chats.push(chatGroup);
        } else if (chatGroup.isThread && !note.isThread) {
            // A channel-level note showed up later — prefer it as the
            // folder's anchor (see ChatGroup).
            chatGroup.isThread = false;
            chatGroup.threadId = note.threadId;
        }

        chatGroup.notes.push(note);
    }

    return Array.from(chatTypeMap.values());
}

function getChatTypeLabel(chatType: number, t: Messages): string {
    switch (chatType) {
        case 1:
        case 4:
            return t.notes.chatTypes.dm;
        case 2:
            return t.notes.chatTypes.gm;
        case 3:
            return t.notes.chatTypes.pm;
        default:
            return t.notes.chatTypes.chat;
    }
}

type NoteSidebarProps = {
    useNM: NoteManagementState;
    // `myself` also backs the row menus' markdown export (note re-fetch).
    //
    // The task-note project rows render the real `ProjectAvatar`, which
    // hosts the project-profile modal — hence the profile-modal props
    // (setMyself / socket / useTEM / useUISM) on a component that
    // otherwise only needs `useNM`. Same set `ChatListItemAvatar` threads
    // through the chat sidebar for the same reason.
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    socket: Socket | null;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};

// The managers the avatars and the team-members dialog take whole. They are new objects on every
// `AppBody` render, so they reach those few components through this context and not through the
// props of the memoized body: only those components re-render on each pass (MIP-2379).
type SidebarManagers = {
    useCM: ChatManagementState;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
};
// What the row menu builders need of a note row.
type RowNode = { noteId: number; title: string; children: unknown[] };
const SidebarManagersContext = createContext<SidebarManagers | null>(null);

const WithSidebarManagers = ({
    children,
}: {
    children: (managers: SidebarManagers) => ReactNode;
}) => {
    const managers = useContext(SidebarManagersContext);
    if (!managers) return null;
    return <>{children(managers)}</>;
};

/** A component where a Fragment would do: Joy's `List` clones its direct child with
 *  `data-first-child`, which a Fragment may not take (MIP-4111). This takes it and drops it, so
 *  the list holds the same elements with no box around them. */
function SectionRows({ children }: { children: ReactNode }) {
    return <>{children}</>;
}

/**
 * The notes sidebar. This outer component only builds the stable handles (`useNoteSidebarSlices`)
 * and renders the memoized body, so a render of the page that changed nothing the sidebar reads
 * does not re-render its tree (MIP-2379).
 */
export const NoteSidebar = (props: NoteSidebarProps) => {
    const { useNM, myself, setMyself, socket, useTEM, useCM, useUISM } = props;
    const slices = useNoteSidebarSlices({ useNM, useCM, useTEM });
    const managers = useMemo(() => ({ useCM, useTEM, useUISM }), [useCM, useTEM, useUISM]);
    // The open tab for a section's first render (MIP-3418), kept up to date after each commit.
    const tabRef = useRef(useNM.tabsApi.activeTab);
    useLayoutEffect(() => {
        tabRef.current = useNM.tabsApi.activeTab;
    });
    return (
        <SidebarManagersContext.Provider value={managers}>
            {/* `tabsApi` is a new object on every render, but the tab itself is not. */}
            <ActiveNoteTabContext.Provider value={useNM.tabsApi.activeTab}>
                <NoteOpenTickContext.Provider value={useNM.tabsApi.openTick}>
                    <ActiveNoteTabRefContext.Provider value={tabRef}>
                        <NoteSidebarBody
                            cm={slices.cm}
                            myself={myself}
                            rowNM={slices.rowNM}
                            setMyself={setMyself}
                            socket={socket}
                            tem={slices.tem}
                            useNM={slices.shellNM}
                        />
                    </ActiveNoteTabRefContext.Provider>
                </NoteOpenTickContext.Provider>
            </ActiveNoteTabContext.Provider>
        </SidebarManagersContext.Provider>
    );
};

type NoteSidebarBodyProps = {
    useNM: NoteSidebarShellNM;
    rowNM: NoteSidebarRowNM;
    cm: NoteSidebarCM;
    tem: NoteSidebarTEM;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    socket: Socket | null;
};

const NoteSidebarBody = memo(function NoteSidebarBody(props: NoteSidebarBodyProps) {
    const { useNM, rowNM, myself, setMyself, socket, tem: useTEM, cm: useCM } = props;
    const allChats = useCM.allChats;
    const { mode } = useColorScheme();
    const theme = useTheme();
    const isDark = mode === "dark";
    const { t } = useTranslation();
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    // Unread @mention state (from the activity feed). Drives the "Unread"
    // section here and the per-note dots inside the tree/recents/favorites.
    const { unreadNotes } = useNoteUnread();
    // "Not read yet" and "the read failed" are not "empty" (MIP-1323): the My Notes empty
    // state speaks only once the app's own read has answered.
    const syncBanner = useSyncBanner();

    // Resolve a note's full metadata (for the subtitle: e.g. "DM" on chat
    // notes, project/task on task notes) from the loaded meta lists. Falls
    // back to a title-only stub when the note isn't in the loaded set.
    const findNoteMeta = (
        noteType: number,
        noteId: number
    ): MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps => {
        const found =
            noteType === 2
                ? useNM.taskNoteMeta.find((n) => n.noteId === noteId)
                : noteType === 3
                  ? useNM.chatNoteMeta.find((n) => n.noteId === noteId)
                  : // A personal-backed note can be in any of the three
                    // lists; searching only `myNoteMeta` left team and
                    // shared rows title-less (falling back to the stub).
                    (useNM.myNoteMeta.find((n) => n.noteId === noteId) ??
                    useNM.teamNoteMeta.find((n) => n.noteId === noteId) ??
                    useNM.sharedNoteMeta.find((n) => n.noteId === noteId));
        return found ?? ({ noteId } as MyNoteMetaProps);
    };

    // "Unread" section content: notes with unread @mentions, rendered with
    // the SAME row as Recents (icon + title + sub-label + unread dot).
    // RecentNoteItem opens the note (loadNote) and marks it read on click,
    // which clears it from this list.
    const renderUnreadNotes = () => (
        <Box role="none">
            {unreadNotes.map((n) => {
                const found = findNoteMeta(n.noteType, n.noteId);
                // Fall back to the activity's title without mutating the
                // shared meta object from the loaded lists.
                const meta = found.title ? found : { ...found, title: n.title };
                // The activity feed only knows backend types, so a
                // personal-backed row has to be resolved to its bucket
                // here — same as Recents and Favorites.
                const bucket = n.noteType === 1 ? personalBucketFor(n.noteId) : n.noteType;
                return (
                    <RecentNoteItem
                        key={`unread-${bucket}-${n.noteId}`}
                        locate={locateNote}
                        note={meta}
                        noteType={bucket}
                        useNM={rowNM}
                    />
                );
            })}
        </Box>
    );

    // The four loads below are keyed on the team: with none (a reload or a deep link before a team
    // is chosen) the getters ask for nothing, and they ask again when one is picked (MIP-1651).
    // `useNM` is a new object whenever the open note or a list changes, so the loads read it
    // through a ref: they run for a team, not for each new object.
    const useNMRef = useLatestRef(useNM);

    // Load favorite notes on mount
    useEffect(() => {
        useNMRef.current.getFavoriteNotesMeta();
    }, [myself.teamId, useNMRef]);

    // Load recent notes on mount (parity with favorites — both seed
    // their sidebar sections from the server when this component first
    // appears).
    useEffect(() => {
        useNMRef.current.getRecentNotesMeta();
    }, [myself.teamId, useNMRef]);

    // Load personal notes shared with me — drives the noteType=4 bucket.
    useEffect(() => {
        useNMRef.current.getSharedNoteMeta();
    }, [myself.teamId, useNMRef]);

    // Team Notes (noteType=8 bucket): the folder list and the notes
    // inside it are separate calls, because the folders ARE the ACL and
    // the server resolves them before it can say which notes you see.
    useEffect(() => {
        void useNMRef.current.getTeamNoteFolders();
        void useNMRef.current.getTeamNoteMeta();
    }, [myself.teamId, useNMRef]);

    // Use custom hooks for each note type
    const myNoteState = useNoteTreeState({
        metaTree: useNM.myNoteMetaTree,
        currentChain: useNM.currentMyNoteChain,
        currentNote: useNM.currentMyNote,
    });

    const taskNoteState = useNoteTreeState({
        metaTree: useNM.taskNoteMetaTree,
        currentChain: useNM.currentTaskNoteChain,
        currentNote: useNM.currentTaskNote,
    });

    const chatNoteState = useNoteTreeState({
        metaTree: useNM.chatNoteMetaTree,
        currentChain: useNM.currentChatNoteChain,
        currentNote: useNM.currentChatNote,
    });

    // Shared-with-me personal notes. They are backed by the same
    // personal-note endpoint, so we point the tree's currentNote at
    // `currentMyNote` to drive the row highlight.
    const sharedNoteState = useNoteTreeState<SharedNoteMetaTreeNode>({
        metaTree: useNM.sharedNoteMetaTree,
        currentChain: undefined,
        currentNote: useNM.currentMyNote,
    });

    // Team notes are personal notes, so — like shared notes — the row
    // highlight tracks `currentMyNote`.
    const teamNoteState = useNoteTreeState<MyNoteMetaTreeNode>({
        metaTree: useNM.teamNoteMetaTree,
        currentChain: undefined,
        currentNote: useNM.currentMyNote,
    });

    // ------------------------------------------------------------------
    // My-note folders — modal host. One instance of each dialog serves
    // every folder row / note row; rows only set this state.
    // ------------------------------------------------------------------
    const [folderNameModal, setFolderNameModal] = useState<
        | { mode: "create"; parentFolderId: number | null }
        | { mode: "rename"; folder: MyNoteFolderTreeNode }
        | null
    >(null);
    const [moveModal, setMoveModal] = useState<
        | { kind: "note"; noteId: number; currentFolderId: number | null; isChild: boolean }
        | { kind: "folder"; folder: MyNoteFolderTreeNode }
        | null
    >(null);
    const [deleteFolderModal, setDeleteFolderModal] = useState<MyNoteFolderTreeNode | null>(null);

    // ------------------------------------------------------------------
    // Team-note folder dialogs. Kept separate from the My Notes ones
    // because a team folder also carries visibility and a roster.
    // ------------------------------------------------------------------
    const [teamFolderModal, setTeamFolderModal] = useState<
        | { mode: "create-root" }
        | { mode: "create-child"; parent: TeamNoteFolderTreeNode }
        | { mode: "rename"; folder: TeamNoteFolderTreeNode }
        | null
    >(null);
    const [teamMembersModal, setTeamMembersModal] = useState<TeamNoteFolderTreeNode | null>(null);
    const [teamTagsModal, setTeamTagsModal] = useState<TeamNoteFolderTreeNode | null>(null);
    // Moving a NOTE between team folders. Separate from `teamMoveModal`,
    // which moves a FOLDER — the two pick from the same tree but write
    // through different endpoints.
    const [teamNoteMoveModal, setTeamNoteMoveModal] = useState<{
        noteId: number;
        currentFolderId: number | null;
        isChild: boolean;
    } | null>(null);
    const [teamTagFilter, setTeamTagFilter] = useState<Set<number>>(new Set());
    const [teamMoveModal, setTeamMoveModal] = useState<TeamNoteFolderTreeNode | null>(null);
    const [teamDeleteModal, setTeamDeleteModal] = useState<TeamNoteFolderTreeNode | null>(null);
    // Populated when the server REFUSES a delete because the subtree
    // still holds other people's content (409).
    const [teamDeleteBlocked, setTeamDeleteBlocked] = useState<{
        noteCount: number;
        folderCount: number;
    } | null>(null);
    // Note deletion straight from a sidebar "⋯" row menu (my / task /
    // chat) — one confirm dialog serves every row. `hasChildren` is read
    // off the tree node so the dialog can block deletion of a parent note
    // up front (same guard as the note-header delete).
    const [deleteNoteModal, setDeleteNoteModal] = useState<{
        noteType: number;
        noteId: number;
        title: string;
        hasChildren: boolean;
    } | null>(null);

    const [forceDeleteNoteModal, setForceDeleteNoteModal] = useState<{
        noteId: number;
        title: string;
    } | null>(null);

    // "Import Markdown…" opened from a sidebar folder row: the folder IS
    // the destination, so the dialog gets a fixed context and shows no
    // destination picker (unlike the note-header path).
    const [importModalContext, setImportModalContext] = useState<ImportMarkdownContext | null>(
        null
    );

    // "Export folder as .zip" from a sidebar folder row. One dialog host
    // serves both trees; `source` only tells the runner whether the bulk
    // body endpoint covers this folder's notes.
    const [exportFolderTarget, setExportFolderTarget] = useState<ExportFolderTarget | null>(null);
    const exportingTeamFolder = exportFolderTarget?.source === "team";

    // Builds the shared "Export as Markdown" row-menu item for any note
    // row. Sidebar buckets 4 (shared) and 8 (team) are UI-only aliases
    // of personal notes, so the export goes out as type 1 — see
    // `toBackendNoteType`.
    const buildExportMenuItem = useCallback(
        (noteType: number, node: { noteId: number; title: string }): MoreMenuItem => ({
            id: "export-note",
            kind: "export",
            label: t.notes.header.exportMarkdown,
            icon: <FileDownloadRoundedIcon sx={{ fontSize: 16 }} />,
            onClick: () => {
                void exportNoteMarkdown({
                    myself,
                    noteType: toBackendNoteType(noteType),
                    noteId: node.noteId,
                    accessToken,
                    fallbackTitle: node.title,
                });
            },
        }),
        [t, myself, accessToken]
    );

    // MIP-1697: build the template (blocks come from the built-ins) and hand title + body to the
    // creator of the surface the menu belongs to.
    const [teamTemplates, setTeamTemplates] = useState<TeamNoteTemplate[]>([]);
    // The picker modal, open for the surface whose menu asked (MIP-2337): `create` makes the note
    // in that surface's folder / task / chat.
    type ResolvedNoteOverrides = { title: string; body: ResolvedTemplate["blocks"] };
    const [templatePicker, setTemplatePicker] = useState<{
        create: (o: ResolvedNoteOverrides | undefined) => unknown;
    } | null>(null);
    // Read through a ref so a new `myself` object (same team) never re-fetches the list.
    const myselfRef = useRef(myself);
    myselfRef.current = myself;
    const reloadTeamTemplates = useCallback(async () => {
        const teamId = myselfRef.current.teamId;
        const loaded = await loadTeamNoteTemplates(myselfRef.current, getToken());
        // A slow answer for the team the person just left must not replace the new team's list.
        if (myselfRef.current.teamId === teamId) setTeamTemplates(loaded);
    }, [getToken]);
    useEffect(() => {
        if (getToken()) void reloadTeamTemplates();
    }, [reloadTeamTemplates, getToken, sessionKey, myself.teamId]);

    const openTemplatePicker = (create: (o: ResolvedNoteOverrides | undefined) => unknown) => {
        // Refresh first: a template added in another tab or by a teammate shows up.
        void reloadTeamTemplates();
        setTemplatePicker({ create });
    };
    const createFromTemplate = async (
        pick: TemplatePick,
        create: (o: ResolvedNoteOverrides | undefined) => unknown
    ) => {
        const tpl = await resolveTemplate(pick, t.notes.noteTemplates, (id) =>
            loadTeamNoteTemplate(myself, id, accessToken)
        );
        if (tpl) {
            void create({ title: tpl.title, body: tpl.blocks });
            return;
        }
        // The template is gone (deleted by someone else) or could not be read: still make the
        // note, blank, and refresh the list so the dead row disappears.
        void reloadTeamTemplates();
        void create(undefined);
    };

    // Folder-row menu shared by the task and chat sections: create a note
    // in this folder, or import one from a markdown file. `onCreate`
    // carries the folder's own anchor, so the new note lands with the
    // same metadata as its siblings.
    const buildFolderMenuItems = (
        onCreate: () => void,
        importContext: ImportMarkdownContext,
        onCreateFromTemplate?: (o: ResolvedNoteOverrides | undefined) => unknown
    ): MoreMenuItem[] => [
        {
            id: "new-note-here",
            kind: "newNote",
            label: t.notes.folders.newNoteHere,
            icon: <NoteAddRoundedIcon sx={{ fontSize: 16 }} />,
            onClick: onCreate,
        },
        ...(onCreateFromTemplate
            ? buildTemplateMenuItems({
                  copy: t.notes.noteTemplates,
                  idPrefix: "new-note-here",
                  onOpenPicker: () => openTemplatePicker(onCreateFromTemplate),
              })
            : []),
        {
            id: "import-note-here",
            kind: "import",
            label: t.notes.header.importMarkdown,
            icon: <FileUploadRoundedIcon sx={{ fontSize: 16 }} />,
            onClick: () => setImportModalContext(importContext),
        },
    ];

    // Folder menu for one task (task / subtask / milestone-backing task).
    const buildTaskFolderMenuItems = (projectId: number, taskId: number): MoreMenuItem[] =>
        buildFolderMenuItems(
            () => void useNM.handleCreateNewTaskNote(null, projectId, taskId),
            { kind: "task", projectId, taskId },
            (o) => useNM.handleCreateNewTaskNote(null, projectId, taskId, undefined, o)
        );

    const buildChatFolderMenuItems = (chatGroup: ChatGroup): MoreMenuItem[] | undefined => {
        const { chatType, chatId, isThread, threadId } = chatGroup;
        // The tree node types `threadId` as optional even though the chat
        // note meta always carries it. Rather than invent an anchor, drop
        // the menu on the (unreachable) row that lacks one.
        if (threadId == null) return undefined;
        return buildFolderMenuItems(
            () => void useNM.handleCreateNewChatNote(null, chatType, chatId, isThread, threadId),
            { kind: "chat", chatType, chatId, isThread, threadId },
            (o) =>
                useNM.handleCreateNewChatNote(
                    null,
                    chatType,
                    chatId,
                    isThread,
                    threadId,
                    undefined,
                    o
                )
        );
    };

    // Builds the shared "Delete" row-menu item for any note row. Kept out
    // of the per-type render helpers so my / task / chat stay consistent.
    const buildDeleteMenuItem = useCallback(
        (
            noteType: number,
            node: { noteId: number; title: string; children: unknown[] }
        ): MoreMenuItem => ({
            id: "delete-note",
            kind: "delete",
            label: t.notes.header.deleteNote,
            icon: <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />,
            danger: true,
            onClick: () =>
                setDeleteNoteModal({
                    noteType,
                    noteId: node.noteId,
                    title: node.title || t.notes.defaults.untitled,
                    hasChildren: node.children.length > 0,
                }),
        }),
        [t]
    );

    // "Delete permanently" (MIP-1937) for my own notes (bucket 1); task, chat and team notes use
    // their header menu, where the owner role is known. The server decides again (403 / 409).
    const buildForceDeleteMenuItem = useCallback(
        (node: { noteId: number; title: string }): MoreMenuItem => ({
            id: "force-delete-note",
            kind: "delete",
            label: t.common.forceDelete.menu,
            icon: <DeleteForeverRoundedIcon sx={{ fontSize: 16 }} />,
            danger: true,
            onClick: () =>
                setForceDeleteNoteModal({
                    noteId: node.noteId,
                    title: node.title || t.notes.defaults.untitled,
                }),
        }),
        [t]
    );

    // One identity for every row's "add a sub-note" creator while the row manager is unchanged
    // (a new function per render would re-render every row).
    const renderChildCreator = useCallback(
        (node: ComponentProps<typeof ChildNoteCreator>["node"]) => (
            <ChildNoteCreator node={node} useNM={rowNM} />
        ),
        [rowNM]
    );

    const folderActions: FolderActionHandlers = {
        onCreateNoteHere: (folderId) => {
            void useNM.handleCreateNewMyNote(null, folderId);
        },
        templateMenuItems: (folderId) =>
            buildTemplateMenuItems({
                copy: t.notes.noteTemplates,
                idPrefix: "new-note-here",
                onOpenPicker: () =>
                    openTemplatePicker((o) => useNM.handleCreateNewMyNote(null, folderId, o)),
            }),
        onImportNoteHere: (folderId) => setImportModalContext({ kind: "my", folderId }),
        onExportFolder: (folder) =>
            setExportFolderTarget({
                folderId: folder.folderId,
                name: folder.name,
                source: "personal",
            }),
        onCreateSubfolder: (folderId) =>
            setFolderNameModal({ mode: "create", parentFolderId: folderId }),
        onRenameFolder: (folder) => setFolderNameModal({ mode: "rename", folder }),
        onMoveFolder: (folder) => setMoveModal({ kind: "folder", folder }),
        onDeleteFolder: (folder) => setDeleteFolderModal(folder),
    };

    // Sidebar-DnD drop dispatch. `parseDropResult` already filtered
    // no-ops (same container, cross-kind, outside targets).
    const handleSidebarMove = (move: SidebarNoteMove) => {
        if (move.kind === "my") {
            void useNM.moveMyNoteToFolder(move.noteId, move.folderId);
        } else if (move.kind === "task") {
            void useNM.moveTaskNoteToTask(move.noteId, move.projectId, move.taskId);
        } else {
            void useNM.moveChatNoteToChat(move.noteId, move.chatType, move.channelId);
        }
    };

    // The row menus are called while a row renders, so they are `useCallback`s with their real
    // dependencies: one stable function per note type lets the row's `memo` hold (MIP-2379).
    const myRowMenuItems = useCallback(
        (node: MyNoteMetaTreeNode) => [
            {
                id: "move-to-folder",
                kind: "move" as const,
                label: t.notes.folders.moveToFolder,
                icon: <DriveFileMoveRoundedIcon sx={{ fontSize: 16 }} />,
                onClick: () =>
                    setMoveModal({
                        kind: "note",
                        noteId: node.noteId,
                        currentFolderId: node.folderId ?? null,
                        isChild: node.parentNoteId != null,
                    }),
            },
            buildExportMenuItem(1, node),
            buildDeleteMenuItem(1, node),
            buildForceDeleteMenuItem(node),
        ],
        [t, buildExportMenuItem, buildDeleteMenuItem, buildForceDeleteMenuItem]
    );
    const taskRowMenuItems = useCallback(
        (node: RowNode) => [buildExportMenuItem(2, node), buildDeleteMenuItem(2, node)],
        [buildExportMenuItem, buildDeleteMenuItem]
    );
    const chatRowMenuItems = useCallback(
        (node: RowNode) => [buildExportMenuItem(3, node), buildDeleteMenuItem(3, node)],
        [buildExportMenuItem, buildDeleteMenuItem]
    );
    const sharedRowMenuItems = useCallback(
        (node: SharedNoteMetaTreeNode) => [buildExportMenuItem(4, node)],
        [buildExportMenuItem]
    );

    // Render functions for each note type
    const renderMyNoteTree = (node: MyNoteMetaTreeNode) => (
        <NoteTreeRenderer
            key={node.noteId}
            createChildNoteList={renderChildCreator}
            currentChain={myNoteState.tmpCurrentChain}
            node={node}
            noteType={1}
            rowMenuItems={myRowMenuItems}
            useNM={rowNM}
        />
    );

    // My Notes section: user folders (nested) + unfiled root notes,
    // headed by a subtle "New folder" affordance. Task/chat sections
    // keep their derived (task/chat-anchored) grouping.
    //
    // Box root ON PURPOSE (not a Fragment): NoteTypeSection renders this
    // inside a Joy <List>, which clones its first child with a
    // `data-first-child` prop — a Fragment root triggers React's
    // "Invalid prop supplied to React.Fragment" warning. The grouped
    // task/chat/shared sections are Box-rooted for the same reason.
    const myNotesIsEmpty =
        !syncBanner.syncing &&
        !syncBanner.failed &&
        useNM.myNoteFolderForest.rootFolders.length === 0 &&
        useNM.myNoteFolderForest.rootNotes.length === 0;

    // The "+" on the My Notes family row (MIP-1430): what the two dashed buttons were. Two
    // choices, so a menu. A click on it must not fold the family.
    const renderMyNotesActions = (setMenuOpen: (open: boolean) => void) => (
        <Box onClick={(e) => e.stopPropagation()}>
            <MoreMenu
                ariaLabel={t.notes.sidebar.newMenu}
                iconFontSize={16}
                placement="bottom-end"
                TriggerIcon={AddRoundedIcon}
                triggerSize={20}
                items={[
                    {
                        id: "new-note",
                        kind: "newNote",
                        label: t.notes.list.newNote,
                        icon: <NoteAddRoundedIcon sx={{ fontSize: 16 }} />,
                        // A plain root note: no parent, no folder.
                        onClick: () => void useNM.handleCreateNewMyNote(null),
                    },
                    // MIP-1697: templates, one row each, after the blank note.
                    ...buildTemplateMenuItems({
                        copy: t.notes.noteTemplates,
                        idPrefix: "new-note",
                        divider: true,
                        onOpenPicker: () =>
                            openTemplatePicker((o) => useNM.handleCreateNewMyNote(null, null, o)),
                    }),
                    {
                        id: "new-folder",
                        kind: "newSubfolder",
                        label: t.notes.folders.newFolder,
                        icon: <CreateNewFolderRoundedIcon sx={{ fontSize: 16 }} />,
                        onClick: () =>
                            setFolderNameModal({ mode: "create", parentFolderId: null }),
                    },
                ]}
                onOpenChange={setMenuOpen}
            />
        </Box>
    );

    // The "+" on the Team Notes family row: one choice, so no menu. Member-only on the
    // server, so a guest (who sees this family for the one folder shared with their team)
    // gets none.
    const renderTeamNotesActions = () => (
        <AppTooltip title={t.notes.teamNotes.newFolder}>
            <IconButton
                aria-label={t.notes.teamNotes.newFolder}
                size="sm"
                variant="plain"
                sx={{
                    minWidth: 20,
                    minHeight: 20,
                    borderRadius: g.radius.xs,
                    "--IconButton-size": "20px",
                    color: g.text.tertiary,
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    setTeamFolderModal({ mode: "create-root" });
                }}
            >
                <AddRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
        </AppTooltip>
    );

    const renderMyNotesSection = () => {
        return (
            <Box role="none">
                {/* "New note" / "New folder" live in the family row's "+", and that row is
                    the "move to the top level" drop target (see `noteTypesConfig`). Nothing
                    here but the empty state, which has to say where to start because the
                    "+" only shows on hover. */}
                {myNotesIsEmpty && (
                    <Box role="listitem" sx={{ px: 1.5 }}>
                        <EmptyState
                            body={t.notes.list.empty}
                            data-empty="my-notes"
                            size="xs"
                            action={{
                                inline: true,
                                label: t.notes.list.newNote,
                                onClick: () => void useNM.handleCreateNewMyNote(null),
                            }}
                        />
                    </Box>
                )}
                {useNM.myNoteFolderForest.rootFolders.map((folder) => (
                    <MyNoteFolderTree
                        key={`folder-${folder.folderId}`}
                        actions={folderActions}
                        folder={folder}
                        renderNote={renderMyNoteTree}
                        useNM={rowNM}
                    />
                ))}
                <DroppableNoteList containerId={myRootContainerId()} kind={1}>
                    {useNM.myNoteFolderForest.rootNotes.map((root, index) => (
                        <DraggableNoteRow
                            key={`root-note-${root.noteId}`}
                            index={index}
                            kind={1}
                            noteId={root.noteId}
                        >
                            {renderMyNoteTree(root)}
                        </DraggableNoteRow>
                    ))}
                </DroppableNoteList>
            </Box>
        );
    };

    const renderTaskNoteTreeItem = (node: TaskNoteMetaTreeNode) => (
        <NoteTreeRenderer
            key={node.noteId}
            createChildNoteList={renderChildCreator}
            currentChain={taskNoteState.tmpCurrentChain}
            node={node}
            noteType={2}
            rowMenuItems={taskRowMenuItems}
            useNM={rowNM}
        />
    );

    const renderChatNoteTreeItem = (node: ChatNoteMetaTreeNode) => (
        <NoteTreeRenderer
            key={node.noteId}
            createChildNoteList={renderChildCreator}
            currentChain={chatNoteState.tmpCurrentChain}
            node={node}
            noteType={3}
            rowMenuItems={chatRowMenuItems}
            useNM={rowNM}
        />
    );

    // Shared notes render as personal notes (same hierarchy), but pass
    // noteType={4} so the sidebar highlight and currentNoteType track
    // the "Shared Notes" bucket.
    const renderSharedNoteTreeItem = (node: SharedNoteMetaTreeNode) => (
        <NoteTreeRenderer
            key={node.noteId}
            createChildNoteList={renderChildCreator}
            currentChain={sharedNoteState.tmpCurrentChain}
            node={node}
            noteType={4}
            rowMenuItems={sharedRowMenuItems}
            useNM={rowNM}
        />
    );

    // Team notes render exactly like My Notes rows — they ARE personal
    // notes — but pass noteType={8} so the sidebar highlight tracks the
    // Team Notes bucket rather than My Notes.
    // Can this user edit the folder the note sits in? Move and delete
    // are folder-scoped, not note-scoped: the server gates them on
    // folder role, so a viewer shouldn't be offered actions that 403.
    const canEditTeamNote = useCallback(
        (node: { folderId?: number | null }): boolean => {
            const folder = useNM.teamNoteFolders.find((f) => f.folderId === node.folderId);
            return folder != null && folder.myRoleId < 3;
        },
        [useNM.teamNoteFolders]
    );
    const teamRowMenuItems = useCallback(
        (node: MyNoteMetaTreeNode) =>
            canEditTeamNote(node)
                ? [
                      {
                          id: "move-to-folder",
                          kind: "move" as const,
                          label: t.notes.folders.moveToFolder,
                          icon: <DriveFileMoveRoundedIcon sx={{ fontSize: 16 }} />,
                          onClick: () =>
                              setTeamNoteMoveModal({
                                  noteId: node.noteId,
                                  currentFolderId: node.folderId ?? null,
                                  isChild: node.parentNoteId != null,
                              }),
                      },
                      buildExportMenuItem(8, node),
                      buildDeleteMenuItem(8, node),
                  ]
                : [buildExportMenuItem(8, node)],
        [t, canEditTeamNote, buildExportMenuItem, buildDeleteMenuItem]
    );

    const renderTeamNoteTreeItem = (node: MyNoteMetaTreeNode) => (
        <NoteTreeRenderer
            key={node.noteId}
            createChildNoteList={renderChildCreator}
            currentChain={teamNoteState.tmpCurrentChain}
            node={node}
            noteType={8}
            rowMenuItems={teamRowMenuItems}
            useNM={rowNM}
        />
    );

    const teamFolderActions: TeamFolderActionHandlers = {
        onCreateNoteHere: (folderId) => {
            // MIP-1697: a folder with a default template starts its new notes from it.
            const folder = useNM.teamNoteFolders.find((f) => f.folderId === folderId);
            const pick = folder ? defaultTemplatePick(folder, teamTemplates) : null;
            if (pick) {
                void createFromTemplate(pick, (o) =>
                    useNM.handleCreateNewMyNote(null, folderId, o)
                );
                return;
            }
            void useNM.handleCreateNewMyNote(null, folderId);
        },
        templateMenuItems: (folderId) =>
            buildTemplateMenuItems({
                copy: t.notes.noteTemplates,
                idPrefix: "new-note-here",
                onOpenPicker: () =>
                    openTemplatePicker((o) => useNM.handleCreateNewMyNote(null, folderId, o)),
            }),
        onImportNoteHere: (folderId) => setImportModalContext({ kind: "my", folderId }),
        onExportFolder: (folder) =>
            setExportFolderTarget({
                folderId: folder.folderId,
                name: folder.name,
                source: "team",
            }),
        onCreateSubfolder: (parent) => setTeamFolderModal({ mode: "create-child", parent }),
        onRenameFolder: (folder) => setTeamFolderModal({ mode: "rename", folder }),
        onMoveFolder: (folder) => setTeamMoveModal(folder),
        onManageMembers: (folder) => setTeamMembersModal(folder),
        onEditTags: (folder) => setTeamTagsModal(folder),
        onDeleteFolder: (folder) => setTeamDeleteModal(folder),
    };

    // Tag filter. Filtering keeps a folder's ANCESTORS visible even when
    // they don't carry the tag themselves — otherwise a matching
    // subfolder would vanish along with its unmatched parent, and the
    // filter would look broken rather than selective.
    const visibleTeamFolderIds = useMemo<Set<number> | null>(() => {
        if (teamTagFilter.size === 0) return null;
        const byId = new Map(useNM.teamNoteFolders.map((f) => [f.folderId, f]));
        const keep = new Set<number>();
        for (const folder of useNM.teamNoteFolders) {
            if (!folder.tags.some((tg) => teamTagFilter.has(tg.tagId))) continue;
            let cursor: number | null = folder.folderId;
            const seen = new Set<number>();
            while (cursor != null && !seen.has(cursor)) {
                seen.add(cursor);
                keep.add(cursor);
                cursor = byId.get(cursor)?.parentFolderId ?? null;
            }
        }
        return keep;
    }, [teamTagFilter, useNM.teamNoteFolders]);

    // Every tag actually in use, so the filter row never offers a chip
    // that would match nothing. Our folders only: the chips sit in the
    // Team Notes section and filter it, and a lent folder is shown in
    // another section entirely — offering the host's tag here would be a
    // control that empties the list under it and changes something
    // elsewhere.
    const teamFolderTags = useMemo(() => {
        // Keep the whole tag, not just id+name — the filter chips render
        // in the user's chosen colour, same as the folder-row chips.
        const map = new Map<number, NoteFolderTagProps>();
        useNM.teamNoteFolders
            .filter((f) => f.isExternal !== true)
            .forEach((f) => f.tags.forEach((tg) => map.set(tg.tagId, tg)));
        return Array.from(map.values()).sort((a, b) => compareText(a.name, b.name));
    }, [useNM.teamNoteFolders]);

    // Ours stay in Team Notes; the ones another team lent us move to
    // Shared Notes, where everything else somebody shared with us already
    // is. The owning team still sees theirs under Team Notes — from their
    // side it isn't shared-in, it's theirs.
    const [ownRootFolders, guestRootFolders] = useMemo(
        () => splitFoldersByOwnership(useNM.teamNoteFolderForest.rootFolders),
        [useNM.teamNoteFolderForest.rootFolders]
    );

    // Which section lists the open tab's note, so that section unfolds (MIP-3418). A note in a
    // folder another team shared with us is listed under Shared Notes, while the note itself stays
    // a TEAM note (bucket 8) for the tab, the deep-link reveal and the delete path, all of which
    // are keyed on the bucket.
    const { sharedNoteMeta, teamNoteMeta, teamNoteFolders } = useNM;
    const sectionOf = useCallback(
        (tab: OpenNoteTab) =>
            sectionOfTab(tab, {
                isShared: (noteId) => sharedNoteMeta.some((n) => n.noteId === noteId),
                isInGuestFolder: (noteId) =>
                    isInGuestFolder(teamNoteFolders, folderIdOfNote(teamNoteMeta, noteId)),
            }),
        [sharedNoteMeta, teamNoteMeta, teamNoteFolders]
    );

    // Same trees either way: a shared folder is still a team folder, with
    // the same rows, actions and role checks. Only which section it hangs
    // under changes.
    //
    // `visibleFolderIds` is passed per call rather than read from the
    // closure, because the tag filter belongs to the section whose chips
    // set it. Applied to both, toggling a chip in Team Notes would add or
    // remove a folder from Shared Notes, which is a filter reaching
    // outside the list it is attached to.
    const renderTeamFolderTrees = (
        folders: typeof ownRootFolders,
        visibleFolderIds: Set<number> | null
    ) =>
        folders
            .filter((f) => !visibleFolderIds || visibleFolderIds.has(f.folderId))
            .map((folder) => (
                <TeamNoteFolderTree
                    key={`team-folder-${folder.folderId}`}
                    actions={teamFolderActions}
                    folder={folder}
                    renderNote={renderTeamNoteTreeItem}
                    useNM={rowNM}
                    visibleFolderIds={visibleFolderIds}
                />
            ));

    // Team Notes section: the folder forest, headed by a "New team
    // folder" affordance. No drop targets — moving a note between team
    // folders crosses an ACL boundary, so it goes through the explicit
    // move dialog rather than a drag.
    //
    // Box root ON PURPOSE — see renderMyNotesSection.
    const renderTeamNotesSection = () => (
        <Box role="none">
            {teamFolderTags.length > 0 && (
                <Box
                    role="listitem"
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 0.5,
                        px: 1,
                        py: 0.5,
                    }}
                >
                    {teamFolderTags.map((tag) => {
                        const isOn = teamTagFilter.has(tag.tagId);
                        return (
                            // Handler on the wrapper, not the Chip: a Joy
                            // Chip with `onClick` paints a ChipAction
                            // overlay over the root and swallows the tag
                            // colour. Selection reads as full opacity +
                            // a ring rather than a colour change, so the
                            // tag stays recognisable either way.
                            <Box
                                key={tag.tagId}
                                role="button"
                                tabIndex={0}
                                sx={{
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    display: "flex",
                                    outline: isOn ? "2px solid" : "none",
                                    outlineColor: isDark
                                        ? "rgba(var(--gp-brandalt-400-rgb), 0.9)"
                                        : "rgba(var(--gp-brand-700-rgb), 0.7)",
                                    outlineOffset: "1px",
                                }}
                                onClick={() =>
                                    setTeamTagFilter((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(tag.tagId)) next.delete(tag.tagId);
                                        else next.add(tag.tagId);
                                        return next;
                                    })
                                }
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        setTeamTagFilter((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(tag.tagId)) next.delete(tag.tagId);
                                            else next.add(tag.tagId);
                                            return next;
                                        });
                                    }
                                }}
                            >
                                <Chip
                                    size="sm"
                                    variant="solid"
                                    sx={{
                                        ...folderTagChipSx(tag),
                                        opacity: isOn ? 1 : 0.5,
                                    }}
                                >
                                    {tag.name}
                                </Chip>
                            </Box>
                        );
                    })}
                </Box>
            )}
            {ownRootFolders.length === 0 ? (
                <NoteListState
                    body={t.notes.teamNotes.emptySpace}
                    emptyMarker="team-folders"
                    hasAny={useNM.teamNoteFolders.length > 0}
                    scope="teamFolders"
                    action={
                        // Creating a folder in Team Notes is member-only on the server.
                        useTEM.currentTeam.isGuest
                            ? undefined
                            : {
                                  label: t.notes.teamNotes.newFolder,
                                  onClick: () => setTeamFolderModal({ mode: "create-root" }),
                              }
                    }
                />
            ) : (
                renderTeamFolderTrees(ownRootFolders, visibleTeamFolderIds)
            )}
        </Box>
    );

    // A project's PM channel, which carries the project avatar. Same join
    // key as `TaskNoteMain`: post-v3-flip a PM chat's `chatId` is the
    // channel UUID, so match on the numeric `project.projectId` and keep
    // the legacy id compare as a fallback for pre-migration rows.
    const findPmChat = (projectId: number) =>
        allChats.find(
            (chat) =>
                chat.chatType === 3 &&
                (chat.project?.projectId === projectId || chat.chatId === String(projectId))
        );

    // Closed and Rejected milestone folders are hidden unless asked for (MIP-3422); the choice
    // stays on this device.
    const [showClosedMilestones, setShowClosedMilestones] = useState(readShowClosedMilestones);
    const toggleClosedMilestones = () =>
        setShowClosedMilestones((prev) => {
            writeShowClosedMilestones(!prev);
            return !prev;
        });
    const openTaskNoteId = useNM.currentTaskNote?.noteId;

    // Grouped task notes by project and task
    const allTaskFolders = useMemo(
        () =>
            buildTaskFolders(taskNoteState.tmpMetaTree as TaskNoteMetaTreeNode[], {
                project: (projectId) => fmt(t.notes.defaults.projectFallback, { projectId }),
                task: (taskId) => fmt(t.notes.defaults.taskFallback, { taskId }),
            }),
        [taskNoteState.tmpMetaTree, t]
    );
    const { groupedTaskNotes, finishedMilestoneCount } = useMemo(() => {
        let finishedMilestoneCount = 0;
        if (showClosedMilestones) {
            for (const project of allTaskFolders) {
                finishedMilestoneCount += hideFinishedMilestoneFolders(
                    project.folders,
                    undefined
                ).finished;
            }
            return { groupedTaskNotes: allTaskFolders, finishedMilestoneCount };
        }
        const groupedTaskNotes = allTaskFolders.flatMap((project) => {
            const { folders, finished } = hideFinishedMilestoneFolders(
                project.folders,
                openTaskNoteId
            );
            finishedMilestoneCount += finished;
            // A project whose only content was finished milestones is not left as an empty folder.
            if (finished > 0 && folders.length === 0 && project.notes.length === 0) return [];
            return [{ ...project, folders }];
        });
        return { groupedTaskNotes, finishedMilestoneCount };
    }, [allTaskFolders, showClosedMilestones, openTaskNoteId]);

    // Grouped chat notes by chat type and name
    const groupedChatNotes = useMemo(
        () => groupChatNotes(chatNoteState.tmpMetaTree as ChatNoteMetaTreeNode[], allChats, t),
        [chatNoteState.tmpMetaTree, allChats, t]
    );

    // Grouped shared notes by the sharer (ownerName)
    const groupedSharedNotes = useMemo(() => {
        const map = new Map<
            string,
            { ownerId: string; ownerName: string; notes: SharedNoteMetaTreeNode[] }
        >();
        (sharedNoteState.tmpMetaTree as SharedNoteMetaTreeNode[]).forEach((note) => {
            const key = String(note.ownerId);
            if (!map.has(key)) {
                map.set(key, {
                    ownerId: note.ownerId,
                    ownerName: note.ownerName || t.notes.sidebar.unknownOwner,
                    notes: [],
                });
            }
            map.get(key)!.notes.push(note);
        });
        return Array.from(map.values());
    }, [sharedNoteState.tmpMetaTree, t.notes.sidebar.unknownOwner]);

    // Render one task's folder (MIP-1667): its own notes, then the folders of its sub-tasks, each
    // the same again, at any depth. A milestone is the folder of its backing task, the parent of
    // its tasks, and is drawn with the flag the task page uses.
    const renderTaskFolder = (
        folder: TaskFolder,
        activeNoteId: number | undefined,
        projectId: number
    ): React.ReactNode => {
        const key = `project-${projectId}-task-${folder.taskId}`;
        return (
            <GroupedNoteSection
                key={key}
                defaultExpanded={folderHoldsNote(folder, activeNoteId)}
                droppableId={taskContainerId(projectId, folder.taskId)}
                droppableKind={2}
                groupKey={key}
                groupLabel={folder.title}
                holdsTab={(tab) => tab.kind === "task" && folderHoldsNote(folder, tab.noteId)}
                menuItems={buildTaskFolderMenuItems(projectId, folder.taskId)}
                tooltip={folder.isMilestone ? t.notes.sidebar.milestoneLabel : undefined}
                leadingIcon={
                    folder.isMilestone ? (
                        <FlagRoundedIcon sx={{ color: "#f97316", flexShrink: 0, fontSize: 14 }} />
                    ) : (
                        <AssignmentOutlinedIcon />
                    )
                }
                subLabel={formatTaskDisplayId({
                    taskId: folder.taskId,
                    displayId: folder.displayId,
                })}
            >
                <DroppableNoteList
                    containerId={taskContainerId(projectId, folder.taskId)}
                    kind={2}
                >
                    {folder.notes.map((note, index) => (
                        <DraggableNoteRow
                            key={`task-note-${note.noteId}`}
                            index={index}
                            kind={2}
                            noteId={note.noteId}
                        >
                            {renderTaskNoteTreeItem(note)}
                        </DraggableNoteRow>
                    ))}
                </DroppableNoteList>
                {folder.children.map((child) => renderTaskFolder(child, activeNoteId, projectId))}
            </GroupedNoteSection>
        );
    };

    // The project's avatar for a project folder row, or undefined to keep
    // the default folder glyph when the project's PM channel isn't loaded.
    //
    // Clicking it opens the project profile (same as everywhere else the
    // avatar appears) — `stopPropagation` keeps that click off the row,
    // whose own job is expand/collapse.
    const renderProjectLeadingIcon = (projectId: number) => {
        const pmChat = findPmChat(projectId);
        if (!pmChat) return undefined;
        return (
            <Box sx={{ display: "flex", flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                <WithSidebarManagers>
                    {(m) => (
                        <ProjectAvatar
                            avatarSize={18}
                            myself={myself}
                            pmChat={pmChat}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={m.useCM}
                            useTEM={m.useTEM}
                            useUISM={m.useUISM}
                        />
                    )}
                </WithSidebarManagers>
            </Box>
        );
    };

    // The chat's own avatar for a chat-note folder row — the same glyph
    // the chat header and the chat sidebar show for that channel, so a
    // DM folder reads as its partner, a GM/PM folder as its group image,
    // and an MDM folder as its overlapping member stack. Mirrors
    // `renderProjectLeadingIcon` above (18px, click passes through to the
    // avatar's own profile modal, not the row's expand/collapse).
    //
    // Returns undefined when the channel isn't in `allChats` yet, which
    // keeps the default folder glyph rather than rendering a blank.
    //
    // PUNCH LIST (v3 chatId migration): `AllChatProps.chatId` is `string`
    // post-flip while `ChatGroup.chatId` is still the legacy `number`, so
    // the compare stringifies — same as `groupChatNotesByType` above.
    const renderChatLeadingIcon = (chatGroup: ChatGroup) => {
        const chat = allChats.find(
            (c) => c.chatType === chatGroup.chatType && c.chatId === String(chatGroup.chatId)
        );
        if (!chat) return undefined;

        // Presence dots are suppressed on every branch: a folder row is a
        // location, not a presence surface, and `UserAvatar`'s dot
        // placement is calibrated for 26/32px — at 18 it floats outside
        // the circle. (MDMAvatar draws dots only when handed
        // `teamMemberProfiles`, so omitting that prop is its opt-out.)
        let avatar: ReactNode;
        if (chatGroup.chatType === 1 && chat.dmPartnerUser?.userId) {
            avatar = (
                <WithSidebarManagers>
                    {(m) => (
                        <AvatarWithStatus
                            avatarSize={18}
                            avatarUser={useTEM.teamMemberProfiles[chat.dmPartnerUser!.userId]}
                            chat={chat}
                            isYou={chat.dmPartnerUser!.userId === myself.userId}
                            myself={myself}
                            setMyself={setMyself}
                            showPulseDot={false}
                            socket={socket}
                            useCM={m.useCM}
                            useUISM={m.useUISM}
                        />
                    )}
                </WithSidebarManagers>
            );
        } else if (chatGroup.chatType === 2) {
            avatar = (
                <WithSidebarManagers>
                    {(m) => (
                        <GMAvatar
                            avatarSize={18}
                            gmChat={chat}
                            isYou={false}
                            myself={myself}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={m.useCM}
                            useTEM={m.useTEM}
                            useUISM={m.useUISM}
                        />
                    )}
                </WithSidebarManagers>
            );
        } else if (chatGroup.chatType === 3) {
            avatar = (
                <WithSidebarManagers>
                    {(m) => (
                        <ProjectAvatar
                            avatarSize={18}
                            myself={myself}
                            pmChat={chat}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={m.useCM}
                            useTEM={m.useTEM}
                            useUISM={m.useUISM}
                        />
                    )}
                </WithSidebarManagers>
            );
        } else if (chatGroup.chatType === 4) {
            avatar = <MDMAvatarButton avatarSize={18} chat={chat} />;
        } else {
            return undefined;
        }

        return (
            <Box sx={{ display: "flex", flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                {avatar}
            </Box>
        );
    };

    const renderGroupedTaskNotes = () => (
        <SectionRows>
            {renderProjectTaskNotes()}
            {finishedMilestoneCount > 0 && (
                <ClosedMilestonesToggle
                    count={finishedMilestoneCount}
                    hideLabel={t.notes.sidebar.hideClosedMilestones}
                    label={t.notes.sidebar.closedMilestones}
                    showLabel={t.notes.sidebar.showClosedMilestones}
                    shown={showClosedMilestones}
                    onToggle={toggleClosedMilestones}
                />
            )}
        </SectionRows>
    );

    const renderProjectTaskNotes = () =>
        groupedTaskNotes.map((projectGroup) => {
            const activeNoteId = useNM.currentTaskNote?.noteId;
            const projectKey = `project-${projectGroup.projectId}`;
            const holds = (noteId: number | undefined) =>
                projectGroup.notes.some((note) => note.noteId === noteId) ||
                projectGroup.folders.some((folder) => folderHoldsNote(folder, noteId));
            return (
                <GroupedNoteSection
                    key={projectKey}
                    defaultExpanded={holds(activeNoteId)}
                    groupKey={projectKey}
                    groupLabel={projectGroup.projectName}
                    holdsTab={(tab) => tab.kind === "task" && holds(tab.noteId)}
                    // The project's own avatar in place of the generic
                    // folder glyph, so a project root reads the same here
                    // as it does in the task-note header.
                    leadingIcon={renderProjectLeadingIcon(projectGroup.projectId)}
                >
                    {/* Notes of no task sit in the project itself. They can be dragged onto a
                        task; nothing can be dropped back here. */}
                    {projectGroup.notes.length > 0 && (
                        <DroppableNoteList
                            containerId={`project-notes-${projectGroup.projectId}`}
                            kind={2}
                        >
                            {projectGroup.notes.map((note, index) => (
                                <DraggableNoteRow
                                    key={`task-note-${note.noteId}`}
                                    index={index}
                                    kind={2}
                                    noteId={note.noteId}
                                >
                                    {renderTaskNoteTreeItem(note)}
                                </DraggableNoteRow>
                            ))}
                        </DroppableNoteList>
                    )}
                    {/* project › the task tree › notes (MIP-1667): a sub-task's folder is inside
                        its parent's, and a milestone's tasks are inside the milestone's. */}
                    {projectGroup.folders.map((folder) =>
                        renderTaskFolder(folder, activeNoteId, projectGroup.projectId)
                    )}
                </GroupedNoteSection>
            );
        });

    // Render shared notes: whole folders another team lent us, then the
    // individual notes people shared (Sharer → Notes).
    //
    // Box root ON PURPOSE — see renderMyNotesSection.
    const renderGroupedSharedNotes = () => (
        <Box role="none">
            {/* Folders first: a folder is the bigger unit, and it is the
                one thing in here that arrived from outside the company
                rather than from a colleague. Unfiltered — the tag chips
                that could narrow these are in the other section. */}
            {renderTeamFolderTrees(guestRootFolders, null)}
            {groupedSharedNotes.map((sharer) => (
                <GroupedNoteSection
                    key={`sharer-${sharer.ownerId}`}
                    groupKey={`sharer-${sharer.ownerId}`}
                    groupLabel={sharer.ownerName}
                    defaultExpanded={sharer.notes.some(
                        (note) => note.noteId === useNM.currentMyNote?.noteId
                    )}
                    holdsTab={(tab) =>
                        sectionOf(tab) === 4 && sharer.notes.some((n) => n.noteId === tab.noteId)
                    }
                >
                    {sharer.notes.map((note) => renderSharedNoteTreeItem(note))}
                </GroupedNoteSection>
            ))}
        </Box>
    );

    // Render grouped chat notes: chat › note. The kind of chat (direct, group, project) is no
    // folder level any more (MIP-1430): the chat's own avatar already says it, and the
    // title says it on hover.
    const renderGroupedChatNotes = () =>
        chatRows(groupedChatNotes).map(({ chat: chatGroup, kindName }) => (
            <GroupedNoteSection
                key={`chat-${chatGroup.chatType}-${chatGroup.chatId}`}
                droppableId={chatContainerId(chatGroup.chatType, chatGroup.chatId)}
                droppableKind={3}
                groupKey={`chat-${chatGroup.chatType}-${chatGroup.chatId}`}
                groupLabel={chatGroup.chatName}
                // The channel's own avatar in place of the generic
                // folder glyph, so a chat folder reads the same
                // here as it does in the chat header / sidebar.
                leadingIcon={renderChatLeadingIcon(chatGroup)}
                menuItems={buildChatFolderMenuItems(chatGroup)}
                tooltip={kindName}
                defaultExpanded={chatGroup.notes.some(
                    (note) => note.noteId === useNM.currentChatNote?.noteId
                )}
                holdsTab={(tab) =>
                    tab.kind === "chat" && chatGroup.notes.some((n) => n.noteId === tab.noteId)
                }
            >
                <DroppableNoteList
                    containerId={chatContainerId(chatGroup.chatType, chatGroup.chatId)}
                    kind={3}
                >
                    {chatGroup.notes.map((note, index) => (
                        <DraggableNoteRow
                            key={`chat-note-${note.noteId}`}
                            index={index}
                            kind={3}
                            noteId={note.noteId}
                        >
                            {renderChatNoteTreeItem(note)}
                        </DraggableNoteRow>
                    ))}
                </DroppableNoteList>
            </GroupedNoteSection>
        ));

    // Render favorite note item
    const renderFavoriteNoteItem = (
        note: MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps,
        noteType: number
    ) => (
        <FavoriteNoteItem
            key={`fav-${noteType}-${note.noteId}`}
            locate={locateFavoriteNote}
            note={note}
            noteType={noteType}
            useNM={rowNM}
        />
    );

    // Render favorite notes section content
    const renderFavoriteNotes = () => {
        // Not read yet: nothing, unless the read failed (then the error with Retry).
        if (!useNM.favoriteNotes) {
            return <NoteListState emptyMarker="note-favorites" hasAny={false} scope="favorites" />;
        }

        // The server groups favorites by BACKEND note type, so team (and
        // shared) notes arrive in `personalNotes` — they're note_type 1.
        // Split them back out here, or a favorited team note shows up
        // under "My Notes" with no way to tell it apart.
        const teamNoteIds = new Set(useNM.teamNoteMeta.map((n) => n.noteId));
        const sharedNoteIds = new Set(useNM.sharedNoteMeta.map((n) => n.noteId));
        const favTeamNotes = useNM.favoriteNotes.personalNotes.filter((n) =>
            teamNoteIds.has(n.noteId)
        );
        const favSharedNotes = useNM.favoriteNotes.personalNotes.filter(
            (n) => !teamNoteIds.has(n.noteId) && sharedNoteIds.has(n.noteId)
        );
        const favMyNotes = useNM.favoriteNotes.personalNotes.filter(
            (n) => !teamNoteIds.has(n.noteId) && !sharedNoteIds.has(n.noteId)
        );

        const hasPersonalNotes = favMyNotes.length > 0;
        const hasTeamNotes = favTeamNotes.length > 0;
        const hasSharedNotes = favSharedNotes.length > 0;
        const hasTaskNotes = useNM.favoriteNotes.taskNotes.length > 0;
        const hasChatNotes = useNM.favoriteNotes.chatNotes.length > 0;
        const favFolders = useNM.favoriteNotes.folders ?? [];
        const hasFolders = favFolders.length > 0;

        if (
            !hasFolders &&
            !hasPersonalNotes &&
            !hasTeamNotes &&
            !hasSharedNotes &&
            !hasTaskNotes &&
            !hasChatNotes
        ) {
            return (
                <NoteListState
                    body={t.notes.sidebar.noFavorites}
                    emptyMarker="note-favorites"
                    hasAny={false}
                    scope="favorites"
                />
            );
        }

        return (
            <Box role="none">
                {hasFolders && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-folders"
                        groupLabel={t.notes.sidebar.favoriteFolders}
                        icon={<FolderRoundedIcon sx={{ fontSize: 14 }} />}
                    >
                        {favFolders.map((folder) => (
                            <FavoriteFolderItem
                                key={`fav-folder-${folder.folderId}`}
                                folder={folder}
                                useNM={rowNM}
                                spaceLabel={
                                    folder.scope === "team"
                                        ? t.notes.sidebar.teamNotes
                                        : t.notes.sidebar.myNotes
                                }
                            />
                        ))}
                    </FavoriteNoteSection>
                )}
                {hasPersonalNotes && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-personal"
                        groupLabel={t.notes.sidebar.myNotes}
                        icon={<NoteOriginIcon noteType={1} sx={{ fontSize: 14 }} />}
                    >
                        {favMyNotes.map((note) => renderFavoriteNoteItem(note, 1))}
                    </FavoriteNoteSection>
                )}
                {hasSharedNotes && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-shared"
                        groupLabel={t.notes.sidebar.sharedNotes}
                        icon={<NoteOriginIcon noteType={4} sx={{ fontSize: 14 }} />}
                    >
                        {favSharedNotes.map((note) => renderFavoriteNoteItem(note, 4))}
                    </FavoriteNoteSection>
                )}
                {hasTeamNotes && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-team"
                        groupLabel={t.notes.sidebar.teamNotes}
                        icon={<NoteOriginIcon noteType={8} sx={{ fontSize: 14 }} />}
                    >
                        {favTeamNotes.map((note) => renderFavoriteNoteItem(note, 8))}
                    </FavoriteNoteSection>
                )}
                {hasTaskNotes && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-task"
                        groupLabel={t.notes.sidebar.taskNotes}
                        icon={<NoteOriginIcon noteType={2} sx={{ fontSize: 14 }} />}
                    >
                        {useNM.favoriteNotes.taskNotes.map((note) =>
                            renderFavoriteNoteItem(note, 2)
                        )}
                    </FavoriteNoteSection>
                )}
                {hasChatNotes && (
                    <FavoriteNoteSection
                        defaultExpanded={true}
                        groupKey="fav-chat"
                        groupLabel={t.notes.sidebar.chatNotes}
                        icon={<NoteOriginIcon noteType={3} sx={{ fontSize: 14 }} />}
                    >
                        {useNM.favoriteNotes.chatNotes.map((note) =>
                            renderFavoriteNoteItem(note, 3)
                        )}
                    </FavoriteNoteSection>
                )}
            </Box>
        );
    };

    // Pre-compute the recent-notes rows once per `useNM.recentNotes` change.
    // The previous implementation rebuilt the merged + sorted array inside
    // `renderRecentNotes` on every render — three spread map copies plus an
    // O(N log N) sort — even when no recents had moved.
    // Same split Favorites does: the server groups recents by BACKEND
    // note type, so team and shared notes arrive inside `personalNotes`
    // (they're all note_type 1). Resolving each row to its sidebar
    // bucket is what gives it the right icon and opens it in the right
    // section.
    const teamNoteIds = useMemo(
        () => new Set(useNM.teamNoteMeta.map((n) => n.noteId)),
        [useNM.teamNoteMeta]
    );
    const sharedNoteIds = useMemo(
        () => new Set(useNM.sharedNoteMeta.map((n) => n.noteId)),
        [useNM.sharedNoteMeta]
    );
    // `useCallback` so the memo below can depend on it honestly rather
    // than closing over a function that changes identity every render.
    const personalBucketFor = useCallback(
        (noteId: number): number =>
            teamNoteIds.has(noteId) ? 8 : sharedNoteIds.has(noteId) ? 4 : 1,
        [teamNoteIds, sharedNoteIds]
    );

    // "Where does this note live?" for Recents, Unread and Favorites (MIP-1429). Those endpoints
    // send no display id, chat name or folder, so they are looked up in the lists this sidebar
    // already has loaded (see `noteLocation`).
    const locationSources = useMemo(
        () =>
            buildLocationSources({
                myNoteMeta: useNM.myNoteMeta,
                myNoteFolders: useNM.myNoteFolders,
                teamNoteMeta: useNM.teamNoteMeta,
                teamNoteFolders: useNM.teamNoteFolders,
                sharedNoteMeta: useNM.sharedNoteMeta,
                taskNoteMeta: useNM.taskNoteMeta,
                chatNoteMeta: useNM.chatNoteMeta,
            }),
        [
            useNM.myNoteMeta,
            useNM.myNoteFolders,
            useNM.teamNoteMeta,
            useNM.teamNoteFolders,
            useNM.sharedNoteMeta,
            useNM.taskNoteMeta,
            useNM.chatNoteMeta,
        ]
    );
    const locationLabels = useMemo<LocationLabels>(
        () => ({
            myNotes: t.notes.sidebar.myNotes,
            teamNotes: t.notes.sidebar.teamNotes,
            sharedNotes: t.notes.sidebar.sharedNotes,
            sharedBy: (name) => fmt(t.notes.sidebar.sharedBy, { name }),
            chatType: (chatType) => (chatType == null ? "" : getChatTypeLabel(chatType, t)),
        }),
        [t]
    );
    // Recents and Unread mix every kind of note: the line names the space too.
    const locateNote = useCallback(
        (noteType: number, note: MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps) =>
            noteLocation(noteType, note, locationSources, locationLabels),
        [locationSources, locationLabels]
    );
    // The filter field (MIP-1431). While it has words, the families give way to a flat list of
    // the notes whose title matches, each saying where it lives. The families stay mounted
    // underneath (hidden), so what was folded or unfolded is as it was when the field is cleared.
    // `filterVisible` is false when the field is empty, or has words but the results were
    // closed (a result opened, a click outside, MIP-1435): the families are shown then.
    const noteFilter = useNoteFilter();
    const { query: filterQuery, active: filterActive, visible: filterVisible } = noteFilter;
    // "Show in sidebar" from the note header (MIP-3296): a search or tag filter that hides the
    // tree is cleared, or the reveal would do nothing visible.
    const revealNonce = useRevealNonce();
    const { setQuery: setFilterQuery, clearTags: clearFilterTags } = noteFilter;
    const seenRevealNonce = useRef(revealNonce);
    useEffect(() => {
        if (seenRevealNonce.current === revealNonce) return;
        seenRevealNonce.current = revealNonce;
        setFilterQuery("");
        clearFilterTags();
        setTeamTagFilter((prev) => (prev.size ? new Set() : prev));
    }, [revealNonce, setFilterQuery, clearFilterTags]);
    // MIP-3276: the team's note tags: chips on the result rows and a filter under the field.
    const noteTags = useNoteTags(myself);
    const { tagIds: filterTagIds } = noteFilter;
    const { tagIdsOf } = noteTags;
    const filterResult = useMemo(
        () =>
            filterActive
                ? filterNotesByTitle<MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps>(
                      filterQuery,
                      [
                          { noteType: 1, notes: useNM.myNoteMeta },
                          { noteType: 4, notes: useNM.sharedNoteMeta },
                          { noteType: 8, notes: useNM.teamNoteMeta },
                          { noteType: 2, notes: useNM.taskNoteMeta },
                          { noteType: 3, notes: useNM.chatNoteMeta },
                      ],
                      undefined,
                      { tagIds: filterTagIds, tagIdsOf }
                  )
                : null,
        [
            filterActive,
            filterQuery,
            filterTagIds,
            tagIdsOf,
            useNM.myNoteMeta,
            useNM.sharedNoteMeta,
            useNM.teamNoteMeta,
            useNM.taskNoteMeta,
            useNM.chatNoteMeta,
        ]
    );

    // Favorites are grouped under their space's header, which already says it.
    const locateFavoriteNote = useCallback(
        (noteType: number, note: MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps) =>
            noteLocation(noteType, note, locationSources, locationLabels, { includeSpace: false }),
        [locationSources, locationLabels]
    );

    const sortedRecentRows = useMemo<RecentRow[]>(() => {
        const recents = useNM.recentNotes;
        if (!recents) return [];
        const rows: RecentRow[] = [
            ...recents.personalNotes.map((n) => ({
                note: n,
                noteType: personalBucketFor(n.noteId),
                tsOpenedAt: n.tsOpenedAt,
            })),
            ...recents.taskNotes.map((n) => ({
                note: n,
                noteType: 2,
                tsOpenedAt: n.tsOpenedAt,
            })),
            ...recents.chatNotes.map((n) => ({
                note: n,
                noteType: 3,
                tsOpenedAt: n.tsOpenedAt,
            })),
        ];
        rows.sort((a, b) => {
            const aT = a.tsOpenedAt ? new Date(a.tsOpenedAt).getTime() : 0;
            const bT = b.tsOpenedAt ? new Date(b.tsOpenedAt).getTime() : 0;
            return bT - aT;
        });
        return rows;
    }, [useNM.recentNotes, personalBucketFor]);

    // Render recent notes section content. Flat list ordered by
    // tsOpenedAt desc — the natural shape for "recents" since
    // chronology is the primary signal. Each row carries a small
    // type icon so personal/task/chat notes are still distinguishable.
    const renderRecentNotes = () => {
        // Not read yet: nothing, unless the read failed (then the error with Retry).
        if (!useNM.recentNotes) {
            return <NoteListState emptyMarker="note-recents" hasAny={false} scope="recents" />;
        }

        const rows = sortedRecentRows;

        if (rows.length === 0) {
            return (
                <NoteListState
                    body={t.notes.sidebar.noRecents}
                    emptyMarker="note-recents"
                    hasAny={false}
                    scope="recents"
                />
            );
        }

        return <RecentNotesList locate={locateNote} rows={rows} useNM={rowNM} />;
    };

    // Note type configurations for cleaner code
    const noteTypesConfig = [
        {
            noteType: 1,
            icon: <NoteOriginIcon noteType={1} sx={{ fontSize: 18 }} />,
            title: t.notes.sidebar.myNotes,
            state: myNoteState,
            renderTree: null,
            // Folder forest + unfiled roots (was a bare recursive tree).
            renderGrouped: renderMyNotesSection,
            isGrouped: true,
            actions: renderMyNotesActions,
            // The family row is where a note is dropped to take it out of its folder: the
            // always-visible "move to the top level" target, collapsed or not.
            dropTarget: { containerId: myRootContainerId(), kind: 1 as const },
        },
        // Shared Notes sits directly under My Notes: both are personal
        // notes (type 4 is a UI-only alias of 1), so they read as one
        // pair — "mine" then "mine, from someone else" — before the
        // task/chat sections that are anchored to other surfaces.
        {
            noteType: 4,
            icon: <NoteOriginIcon noteType={4} sx={{ fontSize: 18 }} />,
            title: t.notes.sidebar.sharedNotes,
            state: sharedNoteState,
            renderTree: null,
            renderGrouped: renderGroupedSharedNotes,
            isGrouped: true,
            // Folders lent to us by another team live here too: see `sectionOf`.
        },
        // Team Notes — the shared "general" space. Sits with the two
        // personal-note buckets it shares storage with (type 8 is the
        // other UI-only alias of 1), above the sections anchored to
        // tasks and channels.
        {
            noteType: 8,
            icon: <NoteOriginIcon noteType={8} sx={{ fontSize: 18 }} />,
            title: t.notes.sidebar.teamNotes,
            state: teamNoteState,
            renderTree: null,
            renderGrouped: renderTeamNotesSection,
            isGrouped: true,
            actions: useTEM.currentTeam.isGuest ? undefined : renderTeamNotesActions,
        },
        {
            noteType: 2,
            icon: <NoteOriginIcon noteType={2} sx={{ fontSize: 18 }} />,
            title: t.notes.sidebar.taskNotes,
            state: taskNoteState,
            renderTree: null,
            renderGrouped: renderGroupedTaskNotes,
            isGrouped: true,
        },
        {
            noteType: 3,
            icon: <NoteOriginIcon noteType={3} sx={{ fontSize: 18 }} />,
            title: t.notes.sidebar.chatNotes,
            state: chatNoteState,
            renderTree: null,
            renderGrouped: renderGroupedChatNotes,
            isGrouped: true,
        },
    ];

    return (
        <Sheet
            className="NoteSidebar"
            sx={{
                // On mobile the sidebar renders inline inside
                // MobileNoteHome, not as a slide-in overlay — so the
                // translate transform and fixed positioning are
                // desktop-only.
                position: { xs: "relative", md: "sticky" },
                transform: {
                    xs: "none",
                    md: "none",
                },
                transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                // Mobile: fill the MobileNoteHome container (already
                // clamped to viewport - tab bar by LayoutStyles.outerWrapper).
                // Desktop: viewport height since the sticky Sheet has no
                // explicit parent height.
                height: { xs: "100%", md: "var(--app-vh)" },
                width: "100%",
                top: 0,
                flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
            }}
        >
            <Box sx={{ flexShrink: 0, px: 1.5, pt: 1.5, display: "flex", gap: 0.5 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <NoteSearchBar
                        barRef={noteFilter.barRef}
                        value={filterQuery}
                        filterAction={
                            <NoteTagFilterMenu
                                selected={filterTagIds}
                                tags={noteTags.tags}
                                onClear={noteFilter.clearTags}
                                onToggle={noteFilter.toggleTag}
                            />
                        }
                        onChange={noteFilter.setQuery}
                        onNewNote={() => void useNM.handleCreateNewMyNote(null)}
                        onReopen={noteFilter.reopen}
                    />
                </Box>
                <HideListButton />
            </Box>

            {/* Content */}
            <Box
                className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                sx={{
                    minHeight: 0,
                    overflow: "hidden auto",
                    flexGrow: 1,
                    display: "flex",
                    flexDirection: "column",
                    px: 1.5,
                    pt: 1.5,
                    // Room under the last row for the floating "Open Genos"
                    // button on a phone (0 elsewhere): MIP-1404.
                    pb: `calc(12px + var(${FAB_CLEARANCE_VAR}, 0px))`,
                }}
            >
                {/* One DragDropContext covers all three note sections so
                    the typed droppables ("note-1|2|3") can reject
                    cross-kind drags for free. */}
                {filterResult && filterVisible && (
                    <NoteFilterResults
                        listRef={noteFilter.resultsRef}
                        locate={locateNote}
                        query={filterQuery}
                        result={filterResult}
                        tags={noteTags.tags.filter((tg) => filterTagIds.includes(tg.tagId))}
                        useNM={rowNM}
                        onClearTags={noteFilter.clearTags}
                        onKeyDown={noteFilter.onResultsKeyDown}
                        onOpened={noteFilter.onOpened}
                        onRemoveTag={noteFilter.toggleTag}
                    />
                )}
                <Box hidden={filterVisible} sx={{ display: filterVisible ? "none" : "block" }}>
                    <SidebarDndProvider onMove={handleSidebarMove}>
                        <List
                            size="sm"
                            sx={{
                                gap: 0.5,
                                "--List-nestedInsetStart": "24px",
                                "--ListItem-radius": "8px",
                            }}
                        >
                            {/* Pinned above the workspaces: headings you can fold, not places
                            you can be (MIP-1429). */}
                            <DecisionsRow myself={myself} />

                            <NotePinnedSection id="favorites" title={t.notes.sidebar.favorites}>
                                {renderFavoriteNotes()}
                            </NotePinnedSection>

                            <NotePinnedSection id="recents" title={t.notes.sidebar.recents}>
                                {renderRecentNotes()}
                            </NotePinnedSection>

                            {/* Unread: after Recents, only when there are unread @mentions. */}
                            {unreadNotes.length > 0 && (
                                <NotePinnedSection
                                    id="unread"
                                    title={fmt(t.notes.sidebar.unread, {
                                        count: unreadNotes.length,
                                    })}
                                >
                                    {renderUnreadNotes()}
                                </NotePinnedSection>
                            )}

                            <SectionHeader label={t.notes.sidebar.workspaces} sx={{ mt: 1.5 }} />

                            {/* Note Type Sections */}
                            {noteTypesConfig.map((config) => (
                                <NoteTypeSection
                                    key={config.noteType}
                                    actions={config.actions}
                                    dropTarget={config.dropTarget}
                                    icon={config.icon}
                                    noteType={config.noteType}
                                    sectionOf={sectionOf}
                                    title={config.title}
                                    useNM={rowNM}
                                >
                                    {/* Every section renders through its grouped
                                function now — My Notes joined task/chat/
                                shared when it gained the folder forest. */}
                                    {config.renderGrouped ? config.renderGrouped() : null}
                                </NoteTypeSection>
                            ))}
                        </List>
                    </SidebarDndProvider>
                </Box>
            </Box>

            {/* My-note folder dialogs — single instances serving every
                folder/note row (rows only set the host state above). */}
            <ModalFolderName
                initialName={folderNameModal?.mode === "rename" ? folderNameModal.folder.name : ""}
                mode={folderNameModal?.mode ?? "create"}
                open={folderNameModal !== null}
                onClose={() => setFolderNameModal(null)}
                onSubmit={(name) => {
                    if (!folderNameModal) return;
                    if (folderNameModal.mode === "create") {
                        return useNM.createMyNoteFolder(name, folderNameModal.parentFolderId);
                    } else {
                        void useNM.renameMyNoteFolder(folderNameModal.folder.folderId, name);
                    }
                }}
            />
            <ModalMoveToFolder
                folders={useNM.myNoteFolders}
                open={moveModal !== null}
                showDetachHint={moveModal?.kind === "note" && moveModal.isChild}
                currentFolderId={
                    moveModal?.kind === "note"
                        ? moveModal.currentFolderId
                        : (moveModal?.folder.parentFolderId ?? null)
                }
                movingFolderId={
                    moveModal?.kind === "folder" ? moveModal.folder.folderId : undefined
                }
                onClose={() => setMoveModal(null)}
                onSelect={(folderId) => {
                    if (!moveModal) return;
                    if (moveModal.kind === "note") {
                        void useNM.moveMyNoteToFolder(moveModal.noteId, folderId);
                    } else {
                        void useNM.moveMyNoteFolder(moveModal.folder.folderId, folderId);
                    }
                }}
            />
            <ModalDeleteFolder
                folderName={deleteFolderModal?.name ?? ""}
                open={deleteFolderModal !== null}
                onClose={() => setDeleteFolderModal(null)}
                onConfirm={async () => {
                    if (deleteFolderModal) {
                        await useNM.deleteMyNoteFolder(deleteFolderModal.folderId);
                    }
                }}
            />
            {/* "Import Markdown…" from a folder row. The folder itself is
                the destination, so no picker is shown — unlike the note
                header's copy of this dialog. */}
            {importModalContext && (
                <LazyModalImportMarkdown
                    context={importModalContext}
                    myself={myself}
                    open={importModalContext !== null}
                    useNM={useNM}
                    onClose={() => setImportModalContext(null)}
                />
            )}
            {/* "Export folder as .zip" from a folder row, either tree. */}
            <ModalExportFolder
                accessToken={accessToken}
                folders={exportingTeamFolder ? useNM.teamNoteFolders : useNM.myNoteFolders}
                myself={myself}
                noteMeta={exportingTeamFolder ? useNM.teamNoteMeta : useNM.myNoteMeta}
                target={exportFolderTarget}
                onClose={() => setExportFolderTarget(null)}
            />
            <ModalDeleteNote
                hasChildren={deleteNoteModal?.hasChildren ?? false}
                noteTitle={deleteNoteModal?.title ?? ""}
                open={deleteNoteModal !== null}
                onClose={() => setDeleteNoteModal(null)}
                onConfirm={async () => {
                    if (!deleteNoteModal) return;
                    const { noteType, noteId } = deleteNoteModal;
                    // Buckets 4 and 8 are personal notes too, so they
                    // delete through the same action.
                    let why: string = t.notes.deleteModal.failed;
                    const hasSubNotes = () => (why = t.notes.deleteModal.childExistsError);
                    const deleted = isPersonalNoteBucket(noteType)
                        ? useNM.deleteMyNoteById(noteId, hasSubNotes)
                        : noteType === 2
                          ? useNM.deleteTaskNoteById(noteId, hasSubNotes)
                          : useNM.deleteChatNoteById(noteId, hasSubNotes);
                    // The server did not delete it (the note is still listed): the
                    // dialog stays open and says so.
                    if (!(await deleted)) throw new Error(why);
                }}
            />

            <ForceDeleteDialog
                description={t.common.forceDelete.noteDescription}
                entityName={forceDeleteNoteModal?.title}
                kind="note"
                open={forceDeleteNoteModal !== null}
                title={t.common.forceDelete.noteTitle}
                onClose={() => setForceDeleteNoteModal(null)}
                onConfirm={() => {
                    if (!forceDeleteNoteModal) return Promise.resolve();
                    return useNM.forceDeleteNoteById("personal", forceDeleteNoteModal.noteId);
                }}
            />

            {/* Team-folder dialogs — one instance each, driven by the
                state the folder rows set. */}
            <ModalTeamFolderName
                initialName={teamFolderModal?.mode === "rename" ? teamFolderModal.folder.name : ""}
                mode={teamFolderModal?.mode ?? "create-root"}
                open={teamFolderModal !== null}
                teamId={myself.teamId}
                initialVisibility={
                    teamFolderModal?.mode === "rename"
                        ? teamFolderModal.folder.visibility
                        : undefined
                }
                parentName={
                    teamFolderModal?.mode === "create-child"
                        ? teamFolderModal.parent.name
                        : undefined
                }
                onClose={() => setTeamFolderModal(null)}
                onSubmit={(name, visibility, guestTeamIds) => {
                    if (!teamFolderModal) return;
                    if (teamFolderModal.mode === "rename") {
                        void useNM.renameTeamNoteFolder(teamFolderModal.folder.folderId, name);
                        return;
                    }
                    return (async () => {
                        const folder = await useNM.createTeamNoteFolder({
                            name,
                            visibility,
                            parentFolderId:
                                teamFolderModal.mode === "create-child"
                                    ? teamFolderModal.parent.folderId
                                    : null,
                        });
                        if (!folder) return;
                        // One offer per team the user picked, each relayed
                        // so it lands in that team's open inbox instead of
                        // waiting for their next reload.
                        for (const guestTeamId of guestTeamIds) {
                            const offered = await offerExternalShare(accessToken, {
                                guestTeamId,
                                objectId: String(folder.folderId),
                                objectType: "note_folder",
                                teamId: myself.teamId,
                            });
                            if (offered)
                                relayCrossTeamRequest(socket, { grantId: offered.grantId });
                        }
                    })();
                }}
            />
            <WithSidebarManagers>
                {(m) => (
                    <ModalTeamFolderMembers
                        folder={teamMembersModal}
                        myself={myself}
                        open={teamMembersModal !== null}
                        socket={socket}
                        useCM={m.useCM}
                        useTEM={m.useTEM}
                        onClose={() => setTeamMembersModal(null)}
                        onChanged={() => {
                            // A grant or revoke can change which folders and
                            // notes this user resolves, so refetch both.
                            void useNM.getTeamNoteFolders();
                            void useNM.getTeamNoteMeta();
                        }}
                    />
                )}
            </WithSidebarManagers>
            <ModalNoteTemplates
                folders={useNM.teamNoteFolders}
                myself={myself}
                open={templatePicker !== null}
                templates={teamTemplates}
                onClose={() => setTemplatePicker(null)}
                onChanged={() => {
                    void reloadTeamTemplates();
                    // The folder rows carry each folder's default template.
                    void useNM.getTeamNoteFolders();
                }}
                onUse={(pick) => {
                    const target = templatePicker;
                    setTemplatePicker(null);
                    if (target) void createFromTemplate(pick, target.create);
                }}
            />
            <ModalTeamFolderTags
                folder={teamTagsModal}
                myself={myself}
                open={teamTagsModal !== null}
                onChanged={() => void useNM.getTeamNoteFolders()}
                onClose={() => setTeamTagsModal(null)}
            />
            {/* Move a NOTE into another team folder. Scoped to the team
                folder list so a team note can't be filed into someone's
                personal sidebar. */}
            <ModalMoveToFolder
                currentFolderId={teamNoteMoveModal?.currentFolderId ?? null}
                folders={useNM.teamNoteFolders}
                open={teamNoteMoveModal !== null}
                showDetachHint={teamNoteMoveModal?.isChild === true}
                onClose={() => setTeamNoteMoveModal(null)}
                onSelect={(folderId) => {
                    if (!teamNoteMoveModal) return;
                    void useNM.moveMyNoteToFolder(teamNoteMoveModal.noteId, folderId);
                }}
            />
            <ModalMoveToFolder
                currentFolderId={teamMoveModal?.parentFolderId ?? null}
                folders={useNM.teamNoteFolders}
                movingFolderId={teamMoveModal?.folderId}
                open={teamMoveModal !== null}
                onClose={() => setTeamMoveModal(null)}
                onSelect={(folderId) => {
                    if (!teamMoveModal) return;
                    return useNM.moveTeamNoteFolder(teamMoveModal.folderId, folderId);
                }}
            />
            <ModalDeleteFolder
                folderName={teamDeleteModal?.name ?? ""}
                open={teamDeleteModal !== null}
                onClose={() => setTeamDeleteModal(null)}
                onConfirm={async () => {
                    if (!teamDeleteModal) return;
                    const result = await useNM.deleteTeamNoteFolder(teamDeleteModal.folderId);
                    if (result.ok) return;
                    // The server refuses rather than destroying a
                    // colleague's work; surface exactly what blocked it.
                    if (!result.blocked) throw new Error(t.common.errors.generic);
                    setTeamDeleteBlocked({
                        noteCount: result.foreignNoteCount,
                        folderCount: result.foreignFolderCount,
                    });
                }}
            />
            <ModalFrame
                open={teamDeleteBlocked !== null}
                size="sm"
                title={t.notes.teamNotes.deleteBlockedTitle}
                zIndex={theme.zIndex.modal}
                actions={
                    <Button
                        color="neutral"
                        variant="plain"
                        onClick={() => setTeamDeleteBlocked(null)}
                    >
                        {t.notes.folders.cancel}
                    </Button>
                }
                onClose={() => setTeamDeleteBlocked(null)}
            >
                <Typography level="body-sm" sx={{ color: g.text.secondary }}>
                    {fmt(t.notes.teamNotes.deleteBlockedBody, {
                        noteCount: teamDeleteBlocked?.noteCount ?? 0,
                        folderCount: teamDeleteBlocked?.folderCount ?? 0,
                    })}
                </Typography>
            </ModalFrame>
        </Sheet>
    );
});
