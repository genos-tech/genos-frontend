import { useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CancelIcon from "@mui/icons-material/Cancel";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DriveFileMoveRoundedIcon from "@mui/icons-material/DriveFileMoveRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import FileUploadRoundedIcon from "@mui/icons-material/FileUploadRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import LibraryAddOutlinedIcon from "@mui/icons-material/LibraryAddOutlined";
import NoteAddRoundedIcon from "@mui/icons-material/NoteAddRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsOffRoundedIcon from "@mui/icons-material/NotificationsOffRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import PersonAddRoundedIcon from "@mui/icons-material/PersonAddRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import SellOutlinedIcon from "@mui/icons-material/SellOutlined";
import { Box, IconButton, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";
import type { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { ForceDeleteDialog } from "../../../../components/ui/modal/ForceDeleteDialog";
import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { NoteHeaderActionsStyles } from "../../../../components/ui/styles/commonStyle";
import { headerTouchTargetsSx, tallHitAreaSx } from "../../../../components/ui/touchTargets";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { useNotificationsContext } from "../../../../services/notifications/notificationsContextState";
import { useInFlight } from "../../../../services/pending/inFlightStore";
import { shortcutText, useShortcutsVersion } from "../../../../shortcuts";
import { g, rem } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { TaskProps } from "../../../../types/tasks";
import { taskNotePath } from "../../../../utils/note";
import { NoteAskModal, useNoteAsk } from "../../../noteAsk";
import { useNoteReportItems } from "../../../safety/useNoteReportItems";
import { SpotlightResult } from "../../../spotlight/types";
import { TaskInfoPill } from "../../../tasks/components/TaskInfoPill";
import { barSections, useAppBar, type BarIcon } from "../../../webPart/appBar";
import { inWebPart } from "../../../webPart/webPart";
import { ModalMoveToFolder } from "../../my-notes/modals/ModalMoveToFolder";
import { ModalNoteTags } from "../../tags/ModalNoteTags";
import { NoteTagsControl } from "../../tags/NoteTagsControl";
import { ModalSaveNoteAsTemplate } from "../../templates/ModalSaveNoteAsTemplate";
import { useNoteEditedAt } from "../hooks/useNoteEditedAt";
import { exportNoteMarkdown } from "../services/exportNoteMarkdown";
import { requestHtmlNoteReload } from "../services/htmlNoteReload";
import { isHtmlNote } from "../utils/htmlNote";
import { getMyNoteRoleId, NOTE_ROLE_OWNER, NOTE_ROLE_VIEWER } from "../utils/noteRoles";
import { isPersonalNoteBucket, toBackendNoteType } from "../utils/noteTypeAlias";
import { isTeamFolderViewer } from "../utils/teamFolderRole";
import { LazyModalImportMarkdown } from "./LazyModalImportMarkdown";
import type { ImportMarkdownContext } from "./ModalImportMarkdown";
import { ModalNoteHistory } from "./ModalNoteHistory";
import { ModalNoteSharing } from "./ModalNoteSharing";
import { NoteEditedTime } from "./NoteEditedTime";
import { NoteFocusButton } from "./NoteFocusButton";

/** The phone app's symbol for each item of the "…" menu. Reporting and blocking share one. */
const BAR_ICONS: Record<string, BarIcon> = {
    shareNote: "share",
    copyNoteLink: "link",
    openTask: "task",
    openInNotes: "open",
    versionHistory: "history",
    newNote: "compose",
    moveToFolder: "folder",
    tags: "tag",
    childNote: "child",
    importMarkdown: "import",
    reloadHtmlPage: "reload",
    saveAsTemplate: "template",
    exportMarkdown: "export",
    muteNote: "mute",
    deleteNote: "delete",
    forceDeleteNote: "delete",
    members: "members",
};

interface NoteHeaderActionsProps {
    noteType: number;
    isInTaskPage: boolean;
    currentTask: TaskProps | undefined;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    useTEM: TeamManagementState;
    useNM: NoteManagementState;
    socket: Socket | null;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    onCreateNewNote: () => void;
    onCreateChildNote: () => void;
    onOpenTask: () => void;
    onDeleteNote: () => void;
    onCloseNotes: () => void;
    onCopyNoteLink?: () => void;
    /** Focus toggle (task page only): present means "show the Focus button". */
    focus?: { active: boolean; onToggle: () => void };
    /** Set when this header is rendered inside the UrlLinkModal (see
     *  ModalNoteView). The ⋮ MoreMenu portals to document.body at its
     *  default z (9999) which sits BEHIND the modal (≥10020) — pass the
     *  host's z so the dropdown lifts above it. Mirrors the task header's
     *  fix (TaskPreview.tsx). Undefined on page surfaces → default z. */
    hostZIndex?: number;
}

export const NoteHeaderActions = ({
    noteType,
    isInTaskPage,
    currentTask,
    myself,
    setMyself,
    socket,
    useCM,
    useUISM,
    useTEM,
    onCreateNewNote,
    onCreateChildNote,
    onOpenTask,
    onDeleteNote,
    onCloseNotes,
    onCopyNoteLink,
    focus,
    useNM,
    hostZIndex,
}: NoteHeaderActionsProps) => {
    const { mode } = useColorScheme();
    // Re-render when the member rebinds the shortcut printed below (MIP-2413).
    useShortcutsVersion();
    const isDark = mode === "dark";
    const styles = isDark ? NoteHeaderActionsStyles.dark : NoteHeaderActionsStyles.light;
    const navigate = useNavigate();
    const { t } = useTranslation();
    const creating = useInFlight("note-create:");
    const isMobile = useIsMobile();
    // Per-note notification mute (in the ⋮ menu, not a header icon).
    const notifCtx = useNotificationsContext();

    // Resolve the active note from useNM based on noteType so the share
    // modal targets the note shown in this header. noteType 4 (shared)
    // and 8 (team) reuse the currentMyNote slot since the backend serves
    // all three from the same endpoint.
    const activeNote = isPersonalNoteBucket(noteType)
        ? useNM.currentMyNote
        : noteType === 2
          ? useNM.currentTaskNote
          : noteType === 3
            ? useNM.currentChatNote
            : null;
    const activeNoteId = activeNote?.noteId ?? null;
    const activeNoteTitle = activeNote?.title ?? "";
    const editedAt = useNoteEditedAt(useNM, toBackendNoteType(noteType), activeNote);
    // An HTML page (MIP-2215) is read-only and has no editor, history or markdown export.
    const isHtml = isHtmlNote(activeNote);
    // This header serves personal (incl. the shared/team aliases) AND task
    // notes, whose ids come from different tables — so a note mute has to
    // carry the backend note type or it names up to three notes at once.
    const mutedNoteType = toBackendNoteType(noteType);

    // Members + my role on the currently-opened note.
    const members = useNM.currentNoteMembers;
    const myRoleId = getMyNoteRoleId(members, myself.userId);
    const isOwner = myRoleId === NOTE_ROLE_OWNER;
    const ownerMember = members.find((m) => m.roleId === NOTE_ROLE_OWNER);
    // A Team Notes folder the user may only view: the server refuses a write on its notes (MIP-2881).
    const isTeamViewer = isPersonalNoteBucket(noteType) && isTeamFolderViewer(useNM, activeNoteId);
    const reportItems = useNoteReportItems(activeNote, mutedNoteType, myself.userId, {
        hostZIndex,
    });
    const otherMembers = members.filter((m) => String(m.userId) !== String(myself.userId));

    // Cap the inline avatar count so the strip stays compact next to
    // the other 36px header buttons. The remainder collapses into a
    // `+N` pill at the end. Mobile keeps a single avatar so the
    // header fits on one row with back + title.
    const MAX_AVATARS_INLINE = isMobile ? 1 : 3;
    const visibleMembers = members.slice(0, MAX_AVATARS_INLINE);
    const overflowCount = Math.max(members.length - MAX_AVATARS_INLINE, 0);

    const [shareOpen, setShareOpen] = useState(false);
    const [forceDeleteOpen, setForceDeleteOpen] = useState(false);
    // Version-history modal. Used to live in a header chip
    // (NoteHistoryChip in TaskNoteHeader); now opened from the ⋮ menu for
    // task notes so the header stays uncluttered.
    const [historyOpen, setHistoryOpen] = useState(false);
    // "Move to folder…" picker for personal notes (keyboard/mobile path
    // — the sidebar row menu is the pointer path).
    const [moveToFolderOpen, setMoveToFolderOpen] = useState(false);
    // The tag dialog (MIP-3276): opened from the chips in the strip, or the ⋮ menu on a phone.
    const [tagsOpen, setTagsOpen] = useState(false);
    // The server refuses a tag on a note the person cannot write, so a reader is not offered one.
    const canTag = activeNoteId != null && !isTeamViewer && myRoleId !== NOTE_ROLE_VIEWER;
    const openShareModal = () => {
        if (activeNoteId != null) setShareOpen(true);
    };

    // ---- Markdown import / export (⋮ menu) ----
    const [importMdOpen, setImportMdOpen] = useState(false);
    const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
    // Where an import lands: the surface this header is on. My-notes
    // (incl. the shared-personal view, which is still "your" notes
    // sidebar) get a folder picker in the dialog; a task-note import is
    // anchored to the same project/task as the open note.
    // A chat-note import is anchored to the same channel (or thread) as
    // the open note. All three surfaces then let the user retarget the
    // import from the dialog — to another folder on my-notes, to another
    // task / chat elsewhere.
    const importContext: ImportMarkdownContext | null = isPersonalNoteBucket(noteType)
        ? { kind: "my" }
        : noteType === 2 && useNM.currentTaskNote
          ? {
                kind: "task",
                projectId: useNM.currentTaskNote.projectId,
                taskId: useNM.currentTaskNote.taskId,
            }
          : noteType === 3 && useNM.currentChatNote
            ? {
                  kind: "chat",
                  chatType: useNM.currentChatNote.chatType,
                  chatId: useNM.currentChatNote.chatId,
                  isThread: useNM.currentChatNote.isThread,
                  threadId: useNM.currentChatNote.threadId,
              }
            : null;

    // Shared with the sidebar row menu — see `exportNoteMarkdown` for why
    // the note is re-fetched first.
    const handleExportMarkdown = async () => {
        if (activeNoteId == null || normalizedNoteType === null) return;
        await exportNoteMarkdown({
            myself,
            noteType: normalizedNoteType,
            noteId: activeNoteId,
            accessToken,
            fallbackTitle: activeNoteTitle,
            fallbackBody: activeNote?.body,
        });
    };

    // ---- "Ask about this note" wiring ----
    // The hook is mounted here (once per NoteHeaderActions instance —
    // i.e. once per active note pane). Switching the active note
    // doesn't unmount the actions component, so the hook's open()
    // detects context changes and clears the prior conversation on
    // its own. noteType=4 (Shared Personal) maps back to 1 — same
    // backend table as MyNote.
    const { accessToken } = useAuth();
    const noteAsk = useNoteAsk({ accessToken, teamId: myself.teamId });
    const askButtonAvailable = activeNoteId != null;
    // Every backend-facing action (Ask, Export, version history) goes
    // through this. It must recognise EVERY sidebar alias — a bucket it
    // doesn't know falls to `null` and silently disables Ask/Export
    // while handing version history a code the backend rejects.
    const normalizedNoteType: 1 | 2 | 3 | null = isPersonalNoteBucket(noteType)
        ? 1
        : noteType === 2 || noteType === 3
          ? noteType
          : // Pseudo buckets (Home / Favorites / Recents / Unread) have
            // no note behind them — null disables the actions.
            null;
    const openNoteAsk = () => {
        if (!askButtonAvailable || normalizedNoteType === null || activeNoteId == null) return;
        noteAsk.open({ noteType: normalizedNoteType, noteId: activeNoteId });
    };
    // Citation click handler. The note Q&A agent can cite tasks /
    // chats / notes / projects — same SpotlightResult shape as the
    // global Spotlight surface. We navigate by URL for every entity
    // type rather than calling useCM.moveToSpecificChat etc., because
    // the routes pick up the necessary state on mount. Inline rather
    // than extracted to a shared helper for v1 — there are only two
    // call sites (this and ThreadChatPaneHeader) and the URL shapes
    // are short and rarely change.
    const onCitationSelect = (r: SpotlightResult) => {
        if (r.entity_type === "task" && r.task_id && r.project_id) {
            navigate(`/workspace/tasks/project/${r.project_id}/task/${r.task_id}`);
            return;
        }
        if (r.entity_type === "project" && r.project_id) {
            navigate(`/workspace/tasks/project/${r.project_id}`);
            return;
        }
        if (r.entity_type === "chat" && r.chat_type && r.chat_id) {
            const base = `/workspace/chat/${r.chat_type}/${r.chat_id}`;
            if (r.thread_id) {
                const url = `${base}/thread/${r.thread_id}`;
                navigate(r.message_id ? `${url}/message/${r.message_id}` : url);
            } else {
                navigate(r.message_id ? `${base}/message/${r.message_id}` : base);
            }
            return;
        }
        if (r.entity_type === "note" && r.note_id) {
            if (r.note_type === "personal") {
                navigate(`/workspace/notes/my/${r.note_id}`);
                return;
            }
            if (r.note_type === "task" && r.project_id) {
                navigate(taskNotePath(r.project_id, r.task_id, r.note_id));
                return;
            }
            if (r.note_type === "chat" && r.chat_type && r.chat_id && r.thread_id) {
                navigate(
                    `/workspace/notes/chat/${r.chat_type}` +
                        `/${r.chat_id}/thread/${r.thread_id}/note/${r.note_id}`
                );
                return;
            }
            navigate("/workspace/notes");
        }
    };

    const items: MoreMenuItem[] = [
        {
            id: "shareNote",
            kind: "share",
            label: t.notes.header.shareEllipsis,
            icon: <PersonAddRoundedIcon sx={{ fontSize: 18 }} />,
            visible: isOwner && activeNoteId != null,
            onClick: openShareModal,
        },
        {
            id: "copyNoteLink",
            kind: "copyLink",
            label: t.notes.header.copyNoteLink,
            icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
            visible: !!onCopyNoteLink,
            onClick: () => {
                if (onCopyNoteLink) onCopyNoteLink();
            },
        },
        {
            id: "openTask",
            kind: "openTask",
            label: t.notes.header.openTask,
            icon: <AssignmentRoundedIcon sx={{ fontSize: 18 }} />,
            visible: noteType === 2 && !!currentTask && !!currentTask.id,
            onClick: onOpenTask,
        },
        {
            id: "openInNotes",
            kind: "openInNotes",
            label: t.notes.header.openInNotes,
            icon: <OpenInNewRoundedIcon sx={{ fontSize: 18 }} />,
            visible:
                noteType === 2 &&
                isInTaskPage &&
                !!currentTask &&
                !!currentTask.id &&
                !!currentTask.project &&
                !!currentTask.project?.projectId,
            onClick: () => {
                const note = useNM.currentTaskNote;
                navigate(
                    `/workspace/notes/task/project/${currentTask?.project?.projectId}/task/${currentTask?.id}/note/${note?.noteId}`
                );
            },
        },
        {
            // Version history — replaces the header chip that
            // used to sit in each note header (my / task).
            // Hidden until the note has at least one saved
            // version (matches the chip's own guard).
            id: "versionHistory",
            kind: "versionHistory",
            label: t.notes.history.viewVersions,
            icon: <HistoryRoundedIcon sx={{ fontSize: 18 }} />,
            // An HTML page's versions are the pages themselves, which this dialog
            // would show as the placeholder text (a later phase gives them a view).
            visible: activeNoteId != null && !isHtml && useNM.currentNoteVersions.length > 0,
            onClick: () => setHistoryOpen(true),
        },
        {
            id: "newNote",
            kind: "newNote",
            label: t.notes.header.newNote,
            icon: <NoteAddRoundedIcon sx={{ fontSize: 18 }} />,
            visible: noteType === 1,
            onClick: onCreateNewNote,
        },
        {
            id: "moveToFolder",
            kind: "move",
            label: t.notes.folders.moveToFolder,
            icon: <DriveFileMoveRoundedIcon sx={{ fontSize: 18 }} />,
            // Owner-only: the backend rejects folder moves
            // by share-recipient editors, so don't offer it.
            visible: noteType === 1 && isOwner && activeNoteId != null,
            onClick: () => setMoveToFolderOpen(true),
        },
        {
            id: "tags",
            kind: "tags",
            label: t.notes.tags.add,
            icon: <SellOutlinedIcon sx={{ fontSize: 18 }} />,
            visible: canTag,
            onClick: () => setTagsOpen(true),
        },
        {
            id: "childNote",
            kind: "newChildNote",
            label: t.notes.header.childNote,
            icon: <AddIcon sx={{ fontSize: 18 }} />,
            // Adding under a Team Notes note takes Editor on the folder (MIP-2881).
            visible: !isTeamViewer,
            onClick: onCreateChildNote,
        },
        {
            id: "importMarkdown",
            kind: "import",
            label: t.notes.header.importMarkdown,
            icon: <FileUploadRoundedIcon sx={{ fontSize: 18 }} />,
            // Hidden on an HTML page (MIP-2215): the page is read-only and nothing may write its body.
            visible: importContext != null && !isHtml,
            onClick: () => setImportMdOpen(true),
        },
        {
            // An HTML note (MIP-2215): fetch the page again. The frame is the only
            // view, and a page that was replaced elsewhere is not pushed to it.
            id: "reloadHtmlPage",
            kind: "reload",
            label: t.notes.header.reloadPage,
            icon: <ReplayRoundedIcon sx={{ fontSize: 18 }} />,
            visible: isHtml && activeNoteId != null && normalizedNoteType !== null,
            onClick: () => {
                if (activeNoteId != null && normalizedNoteType !== null) {
                    requestHtmlNoteReload(normalizedNoteType, activeNoteId);
                }
            },
        },
        {
            // MIP-2337: keep this note's body as a template (mine, or the team's).
            id: "saveAsTemplate",
            kind: "saveAsTemplate",
            label: t.notes.noteTemplates.team.saveAsTemplate,
            icon: <LibraryAddOutlinedIcon sx={{ fontSize: 18 }} />,
            // An HTML note has no blocks to keep.
            visible: activeNoteId != null && normalizedNoteType !== null && !isHtml,
            onClick: () => setSaveTemplateOpen(true),
        },
        {
            id: "exportMarkdown",
            kind: "export",
            label: t.notes.header.exportMarkdown,
            icon: <FileDownloadRoundedIcon sx={{ fontSize: 18 }} />,
            // Exporting an HTML note would write its placeholder text.
            // The phone app has no place to put the file (MIP-3500).
            visible: activeNoteId != null && !isHtml && !inWebPart(),
            onClick: () => {
                void handleExportMarkdown();
            },
        },
        {
            id: "muteNote",
            kind: "mute",
            label:
                notifCtx &&
                activeNoteId != null &&
                notifCtx.isTargetMutedByKey("note", activeNoteId, mutedNoteType)
                    ? t.services.notifications.muteButton.unmute
                    : t.services.notifications.muteButton.mute,
            icon:
                notifCtx &&
                activeNoteId != null &&
                notifCtx.isTargetMutedByKey("note", activeNoteId, mutedNoteType) ? (
                    <NotificationsOffRoundedIcon sx={{ fontSize: 18 }} />
                ) : (
                    <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />
                ),
            visible: !!notifCtx && activeNoteId != null,
            onClick: () => {
                if (!notifCtx || activeNoteId == null) return;
                const id = String(activeNoteId);
                if (notifCtx.isTargetMutedByKey("note", id, mutedNoteType)) {
                    notifCtx.unmuteTarget("note", id, mutedNoteType);
                } else {
                    notifCtx.muteTarget({
                        targetType: "note",
                        targetId: id,
                        noteType: mutedNoteType,
                        label: activeNoteTitle,
                    });
                }
            },
        },
        {
            id: "deleteNote",
            kind: "delete",
            label: t.notes.header.deleteNote,
            icon: <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />,
            danger: true,
            // Deleting takes Editor on the folder: the server answers a viewer 403 (MIP-2916).
            visible: !isTeamViewer,
            onClick: onDeleteNote,
        },
        {
            // Owner only; the server decides again (403) and refuses a note with
            // sub-pages (409), which the dialog says (MIP-1937).
            id: "forceDeleteNote",
            kind: "delete",
            label: t.common.forceDelete.menu,
            icon: <DeleteForeverRoundedIcon sx={{ fontSize: 18 }} />,
            danger: true,
            visible: isOwner && activeNoteId != null,
            onClick: () => setForceDeleteOpen(true),
        },
        ...reportItems,
    ];

    // The phone app has one bar of its own (MIP-3842): these actions are in it, and the header
    // that holds this component is not drawn there.
    const muted =
        !!notifCtx &&
        activeNoteId != null &&
        notifCtx.isTargetMutedByKey("note", activeNoteId, mutedNoteType);
    // Someone who does not own a shared note is told whose it is; the owner sees it in "Share…".
    const barItems: MoreMenuItem[] = [
        ...items,
        {
            id: "members",
            kind: "members",
            label:
                ownerMember && otherMembers.length > 0
                    ? fmt(t.notes.header.ownerLabelWithMore, {
                          name: ownerMember.userName,
                          count: otherMembers.length,
                      })
                    : "",
            icon: null,
            disabled: true,
            visible: !isOwner && !!ownerMember && otherMembers.length > 0,
            onClick: () => {},
        },
    ];
    useAppBar(
        10,
        isInTaskPage || hostZIndex != null || activeNoteId == null
            ? null
            : {
                  buttons:
                      normalizedNoteType === null
                          ? []
                          : [
                                {
                                    id: "ask",
                                    label: t.noteAsk.headerButton.tooltip,
                                    icon: "ai",
                                    onPress: openNoteAsk,
                                },
                            ],
                  menu: barSections(barItems, (item) =>
                      item.id === "muteNote" && muted ? "unmute" : (BAR_ICONS[item.id] ?? "report")
                  ),
              }
    );

    return (
        <Stack
            alignItems="center"
            direction="row"
            spacing={1}
            sx={{
                // This row is the reason the whole note page could be
                // dragged sideways on a phone. Its buttons are 36px with
                // `minWidth: 36`, and a flex container's automatic minimum
                // size is its MIN-CONTENT width — so the row refused to
                // shrink below the sum of its buttons, overflowed the
                // header, and the note pane's `overflow: auto` turned that
                // into a page-wide horizontal scroll that dragged the
                // editor along with it.
                //
                // `minWidth: 0` lets the row shrink; `overflowX: auto`
                // keeps the buttons it can no longer fit reachable by
                // scrolling THIS STRIP instead of the page. Desktop is
                // unaffected: with room to spare there is nothing to
                // scroll and no scrollbar appears.
                minWidth: 0,
                maxWidth: "100%",
                // Room for the focus ring: the strip clips what leaves its box, so the ring of
                // its first and last button was cut (MIP-3299). The vertical room is taken back
                // by the negative margin, so the header does not grow.
                px: "3px",
                py: "3px",
                my: "-3px",
                overflowX: "auto",
                overflowY: "hidden",
                scrollbarWidth: "none",
                "&::-webkit-scrollbar": { display: "none" },
                // Buttons keep their tap-target size inside the strip
                // rather than being squeezed to slivers.
                "& > *": { flexShrink: 0 },
                // 44px icon buttons on a touch screen (MIP-1319).
                ...headerTouchTargetsSx,
            }}
        >
            {/* Last edited: the first item of the group. Not on a phone, where it would
                squeeze the title. */}
            {!isMobile && <NoteEditedTime at={editedAt} sx={{ px: 0.5 }} />}

            {/* My Notes: New Note Button — desktop only. On mobile the
                ⋮ menu already has New Note, and the labeled button
                forced the action strip past the title onto a second
                header row. */}
            {noteType === 1 && !isMobile && (
                <AppTooltip
                    size="sm"
                    title={
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                            }}
                        >
                            <Typography
                                level="body-xs"
                                sx={{
                                    fontFamily: "monospace",
                                    opacity: 0.7,
                                    color: "inherit",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {shortcutText("global.notesNew")}
                            </Typography>
                        </Box>
                    }
                >
                    <IconButton
                        color="primary"
                        loading={creating}
                        size="sm"
                        variant="solid"
                        onClick={onCreateNewNote}
                    >
                        <NoteAddRoundedIcon sx={{ fontSize: 18 }} />
                        <Typography level="body-xs" sx={{ fontWeight: 600, color: "inherit" }}>
                            {t.notes.header.newNote}
                        </Typography>
                    </IconButton>
                </AppTooltip>
            )}

            {/* Task Notes: the task's pill. On mobile Open Task is in the ⋮ menu. */}
            {noteType === 2 && !isInTaskPage && !isMobile && currentTask && currentTask.id && (
                <TaskInfoPill task={currentTask} onOpen={onOpenTask} />
            )}

            {/* Tags (MIP-3276): shown here; "Tags" in the ⋮ menu opens the dialog; a phone shows them in NoteTagsPhoneLine. */}
            {!isMobile && activeNoteId != null && (
                <NoteTagsControl myself={myself} noteId={activeNoteId} noteType={noteType} />
            )}

            {/* Member avatar strip + Share button.
                The strip is a 36px-tall pill that visually matches the
                surrounding action buttons (New Note, More, Close). Each
                avatar uses `AvatarWithStatus` so presence dots and the
                click-to-open profile flow stay consistent with the rest
                of the app. The Share button is only interactive for the
                note owner — non-owners see the avatars alone with a
                tooltip naming the owner. */}
            {activeNoteId != null && members.length > 0 && (
                <Stack alignItems="center" direction="row" spacing={0.75}>
                    <AppTooltip
                        size="sm"
                        title={
                            ownerMember
                                ? otherMembers.length > 0
                                    ? fmt(t.notes.header.ownerLabelWithMore, {
                                          name: ownerMember.userName,
                                          count: otherMembers.length,
                                      })
                                    : fmt(t.notes.header.ownerLabel, {
                                          name: ownerMember.userName,
                                      })
                                : t.notes.header.membersLabel
                        }
                    >
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                height: 36,
                                pl: 0.75,
                                pr: overflowCount > 0 ? 1 : 0.75,
                                borderRadius: "10px",
                                border: `1px solid ${g.border.default}`,
                                "&:hover": { background: g.hover },
                            }}
                        >
                            {visibleMembers.map((m, idx) => (
                                <Box
                                    key={m.userId}
                                    sx={{
                                        ml: idx === 0 ? 0 : "-8px",
                                        // Leftmost avatar paints on top
                                        // (matches the MDMAvatar reference
                                        // pattern). `position: relative`
                                        // is required for `z-index` to
                                        // take effect inside a flex row.
                                        position: "relative",
                                        zIndex: visibleMembers.length - idx,
                                        // Crisp ring so overlapping
                                        // avatars stay readable against
                                        // the pill background.
                                        borderRadius: "50%",
                                        boxShadow: `0 0 0 2px ${isDark ? "#1a1623" : "#ffffff"}`,
                                        lineHeight: 0,
                                        // 26px drawn, 44px high to tap on a touch screen. Not
                                        // wider: the avatars overlap by 8px.
                                        ...tallHitAreaSx("& [role='button']"),
                                    }}
                                >
                                    <AvatarWithStatus
                                        avatarSize={26}
                                        isYou={String(m.userId) === String(myself.userId)}
                                        myself={myself}
                                        setMyself={setMyself}
                                        showPulseDot={false}
                                        socket={socket}
                                        useCM={useCM}
                                        useUISM={useUISM}
                                        avatarUser={
                                            {
                                                userId: m.userId,
                                                userName: m.userName,
                                                avatarImgPath: m.avatarUrl ?? "",
                                            } as UserProps
                                        }
                                    />
                                </Box>
                            ))}
                            {overflowCount > 0 && (
                                <Box
                                    sx={{
                                        ml: "-8px",
                                        // Sits visually behind the last
                                        // avatar so its left edge gets
                                        // overlapped, consistent with the
                                        // rest of the stack.
                                        position: "relative",
                                        zIndex: 0,
                                        height: 26,
                                        minWidth: 26,
                                        px: 0.75,
                                        borderRadius: "50%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        background: isDark
                                            ? "rgba(255,255,255,0.12)"
                                            : "rgba(0,0,0,0.08)",
                                        boxShadow: `0 0 0 2px ${isDark ? "#1a1623" : "#ffffff"}`,
                                    }}
                                >
                                    <Typography
                                        level="body-xs"
                                        sx={{
                                            fontSize: rem(10),
                                            fontWeight: 700,
                                            color: styles.textColor,
                                            lineHeight: 1,
                                        }}
                                    >
                                        +{overflowCount}
                                    </Typography>
                                </Box>
                            )}
                        </Box>
                    </AppTooltip>

                    {/* {isOwner && (
                        <Tooltip size="sm" title={t.notes.header.share} variant="outlined">
                            <Box
                                component="button"
                                type="button"
                                aria-label={t.notes.header.shareNoteAria}
                                onClick={openShareModal}
                                sx={{
                                    border: `1px solid ${g.border.default}`,
                                borderRadius: g.radius.md,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.5,
                                    px: 1.25,
                                    cursor: "pointer",
                                    font: "inherit",
                                    "&:focus-visible": {
                                        outline: `2px solid ${styles.accentColor}`,
                                        outlineOffset: 2,
                                    },
                                }}
                            >
                                <PersonAddRoundedIcon sx={{ fontSize: 16 }} />
                                <Typography
                                    level="body-xs"
                                    sx={{
                                        fontWeight: 600,
                                        color: "inherit",
                                        letterSpacing: "-0.01em",
                                    }}
                                >
                                    {t.notes.header.share}
                                </Typography>
                            </Box>
                        </Tooltip>
                    )} */}
                </Stack>
            )}

            {/* "Ask about this note" — opens the AI Q&A modal. Hidden
                until an active note has been resolved; the modal's hook
                requires (noteType, noteId) to fetch the summary. */}
            {askButtonAvailable && normalizedNoteType !== null && (
                <AppTooltip title={t.noteAsk.headerButton.tooltip}>
                    <IconButton
                        aria-label={t.noteAsk.headerButton.tooltip}
                        size="sm"
                        variant="plain"
                        onClick={openNoteAsk}
                    >
                        <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: styles.accentColor }} />
                    </IconButton>
                </AppTooltip>
            )}

            {/* More Actions Dropdown */}
            <MoreMenu
                iconFontSize={20}
                items={items}
                placement="bottom-end"
                triggerSize={32}
                // Modal-hosted note preview: lift the dropdown above
                // the UrlLinkModal (default 9999 renders behind it).
                zIndex={hostZIndex != null ? hostZIndex + 1 : undefined}
            />

            {activeNoteId != null && (
                <ForceDeleteDialog
                    description={t.common.forceDelete.noteDescription}
                    entityName={activeNoteTitle}
                    hostZIndex={hostZIndex}
                    kind="note"
                    open={forceDeleteOpen}
                    title={t.common.forceDelete.noteTitle}
                    onClose={() => setForceDeleteOpen(false)}
                    onConfirm={() =>
                        useNM.forceDeleteNoteById(
                            isPersonalNoteBucket(noteType)
                                ? "personal"
                                : noteType === 2
                                  ? "task"
                                  : "chat",
                            activeNoteId
                        )
                    }
                />
            )}

            {/* Markdown import — creates a NEW note on this surface from a
                local .md file (title defaults to the file name; my-notes
                pick a destination folder). */}
            {importContext != null && (
                <LazyModalImportMarkdown
                    context={importContext}
                    hostZIndex={hostZIndex}
                    myself={myself}
                    open={importMdOpen}
                    useNM={useNM}
                    allowDestinationChange
                    onClose={() => setImportMdOpen(false)}
                />
            )}

            {activeNoteId != null && normalizedNoteType !== null && (
                <ModalSaveNoteAsTemplate
                    fallbackBody={activeNote?.body}
                    myself={myself}
                    noteId={activeNoteId}
                    noteTitle={activeNoteTitle}
                    noteType={normalizedNoteType}
                    open={saveTemplateOpen}
                    onClose={() => setSaveTemplateOpen(false)}
                />
            )}

            {/* Personal-note folder picker (header path). */}
            {noteType === 1 && (
                <ModalMoveToFolder
                    currentFolderId={useNM.currentMyNote?.folderId ?? null}
                    folders={useNM.myNoteFolders}
                    open={moveToFolderOpen}
                    showDetachHint={useNM.currentMyNote?.parentNoteId != null}
                    onClose={() => setMoveToFolderOpen(false)}
                    onSelect={(folderId) => {
                        if (activeNoteId != null) {
                            void useNM.moveMyNoteToFolder(activeNoteId, folderId);
                        }
                    }}
                />
            )}

            {canTag && activeNoteId != null && (
                <ModalNoteTags
                    myself={myself}
                    note={{ noteType, noteId: activeNoteId }}
                    open={tagsOpen}
                    onClose={() => setTagsOpen(false)}
                />
            )}

            {isInTaskPage && focus && (
                <NoteFocusButton focused={focus.active} onToggle={focus.onToggle} />
            )}

            {/* Close Button (only in task page) */}
            {isInTaskPage && (
                <AppTooltip size="sm" title={t.notes.header.close}>
                    <IconButton color="danger" size="sm" variant="plain" onClick={onCloseNotes}>
                        <CancelIcon
                            sx={{
                                fontSize: "20px",
                                color: isDark
                                    ? "var(--gp-tint-danger)"
                                    : "var(--gp-tint-danger-alt)",
                            }}
                        />
                    </IconButton>
                </AppTooltip>
            )}

            {/* Version-history modal — opened from the ⋮ menu (the chip
                that used to open it was removed from the my / task note
                headers). */}
            {activeNoteId != null && (
                <ModalNoteHistory
                    myself={myself}
                    noteId={activeNoteId}
                    noteType={normalizedNoteType ?? noteType}
                    open={historyOpen}
                    setMyself={setMyself}
                    socket={socket}
                    useCM={useCM}
                    useNM={useNM}
                    useUISM={useUISM}
                    onClose={() => setHistoryOpen(false)}
                />
            )}

            {/* Share modal */}
            {activeNoteId != null && (
                <ModalNoteSharing
                    myself={myself}
                    noteId={activeNoteId}
                    noteTitle={activeNoteTitle}
                    noteType={toBackendNoteType(noteType)}
                    open={shareOpen}
                    setMyself={setMyself}
                    socket={socket}
                    teamMembers={useTEM.teamMembers}
                    useCM={useCM}
                    useNM={useNM}
                    useUISM={useUISM}
                    onClose={() => setShareOpen(false)}
                />
            )}

            {/* "Ask about this note" modal — mounted once per
                NoteHeaderActions instance so state lives for the
                lifetime of this note view. Switching the active note
                rebinds the hook via open(). */}
            <NoteAskModal state={noteAsk} onSelectSource={onCitationSelect} />
        </Stack>
    );
};
