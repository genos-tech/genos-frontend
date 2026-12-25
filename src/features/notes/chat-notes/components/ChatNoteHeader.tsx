import { useMemo, useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CancelIcon from "@mui/icons-material/Cancel";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FileDownloadRoundedIcon from "@mui/icons-material/FileDownloadRounded";
import FileUploadRoundedIcon from "@mui/icons-material/FileUploadRounded";
import ForumRoundedIcon from "@mui/icons-material/ForumRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import LaunchRoundedIcon from "@mui/icons-material/LaunchRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsOffRoundedIcon from "@mui/icons-material/NotificationsOffRounded";
import QuestionAnswerIcon from "@mui/icons-material/QuestionAnswer";
import QuestionAnswerRoundedIcon from "@mui/icons-material/QuestionAnswerRounded";
import TagRoundedIcon from "@mui/icons-material/TagRounded";
import { Box, IconButton, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { GMAvatar } from "../../../../components/ui/avatars/GMAvatar";
import { ProjectAvatar } from "../../../../components/ui/avatars/ProjectAvatar";
import { ForceDeleteDialog } from "../../../../components/ui/modal/ForceDeleteDialog";
import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { NoteHeaderActionsStyles } from "../../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../i18n";
import { useNotificationsContext } from "../../../../services/notifications/notificationsContextState";
import { UserProps } from "../../../../types/admin";
import { AllChatProps } from "../../../../types/chat";
import { taskNotePath } from "../../../../utils/note";
import { siteUrl } from "../../../../utils/siteUrl";
import { NoteAskModal, useNoteAsk } from "../../../noteAsk";
import { useNoteReportItems } from "../../../safety/useNoteReportItems";
import { SpotlightResult } from "../../../spotlight/types";
import { inWebPart } from "../../../webPart/webPart";
import { ModalDeleteChatNote } from "../../chat-notes/modals/ModalDeleteChatNote";
import { LazyModalImportMarkdown } from "../../common/components/LazyModalImportMarkdown";
import type { ImportMarkdownContext } from "../../common/components/ModalImportMarkdown";
import { ModalNoteHistory } from "../../common/components/ModalNoteHistory";
import { ContextCrumb, NoteBreadcrumbs } from "../../common/components/NoteBreadcrumbs";
import { NoteEditedTime } from "../../common/components/NoteEditedTime";
import { NoteFocusButton } from "../../common/components/NoteFocusButton";
import { useNoteEditedAt } from "../../common/hooks/useNoteEditedAt";
import { loadSpecificNote } from "../../common/services/loadSpecificNote";
import { downloadMarkdown, noteBlocksToMarkdown } from "../../common/services/noteMarkdown";
import {
    enterChatNoteFocus,
    enterTaskNoteFocus,
    exitChatNoteFocus,
    exitTaskNoteFocus,
    isChatNoteFocused,
    isTaskNoteFocused,
} from "../../common/utils/noteFocus";
import { getMyNoteRoleId, NOTE_ROLE_OWNER } from "../../common/utils/noteRoles";
import { requestSidebarReveal, useCanRevealInSidebar } from "../../common/utils/sidebarReveal";
import { ACChatChildNotes } from "./autocompletes/ACChatChildNotes";

/** Backend note type for the notes this header owns. Part of the identity of
 *  a note mute: personal/task/chat notes number their rows independently, so
 *  chat note 42 and personal note 42 must not mute each other. */
const CHAT_NOTE_TYPE = 3;

interface ChatNoteHeaderProps {
    chat: AllChatProps | undefined;
    isInChatPage: boolean;
    isInTaskPage: boolean;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    useUISM: UIStateManagementState;
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    socket: Socket | null;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    useNM: NoteManagementState;
    openDeleteNote: boolean;
    setOpenDeleteNote: (open: boolean) => void;
    openSearchBox: boolean;
    setOpenSearchBox: (open: boolean) => void;
    onCreateChildNote: () => void;
    onDeleteNote: () => void;
    /** Set when rendered inside the UrlLinkModal (see ModalNoteView).
     *  The ⋮ MoreMenu portals to document.body at its default z (9999),
     *  behind the modal (≥10020) — pass the host's z so it lifts above.
     *  Undefined on page surfaces → default z. */
    hostZIndex?: number;
    /** Mobile notes-home: back to the sidebar list. Undefined on
     *  desktop / chat-page / task-page embeds. */
    onMobileBack?: () => void;
}

export const ChatNoteHeader = ({
    chat,
    isInChatPage,
    isInTaskPage,
    myself,
    setMyself,
    useUISM,
    useTM,
    usePM,
    socket,
    useTEM,
    useCM,
    useNM,
    openDeleteNote,
    setOpenDeleteNote,
    openSearchBox,
    setOpenSearchBox,
    onCreateChildNote,
    onDeleteNote,
    hostZIndex,
    onMobileBack,
}: ChatNoteHeaderProps) => {
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const styles = isDark ? NoteHeaderActionsStyles.dark : NoteHeaderActionsStyles.light;
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    // Per-note notification mute (in the ⋮ menu, not a header icon).
    const notifCtx = useNotificationsContext();
    const { t } = useTranslation();
    const { accessToken } = useAuth();

    // Container ancestry of the open chat note: Channel → Thread,
    // prepended to the note breadcrumb. The channel name comes off the
    // chain's root meta (falling back to the resolved `chat`); the Thread
    // crumb only shows when the note is thread-scoped.
    const canReveal = useCanRevealInSidebar();
    const contextCrumbs = useMemo<ContextCrumb[]>(() => {
        const root = useNM.currentChatNoteChain?.[0];
        if (!root) return [];
        // The sidebar has a channel folder but no thread level, so the thread crumb shows its
        // channel's folder too.
        const onReveal = canReveal
            ? () =>
                  requestSidebarReveal({
                      space: 3,
                      groupKeys: [`chat-${root.chatType}-${root.chatId}`],
                  })
            : undefined;
        const channelLabel = root.chatName || chat?.chatName || `#${root.chatId}`;
        const crumbs: ContextCrumb[] = [
            {
                key: `chan-${root.chatId}`,
                label: channelLabel,
                icon: <TagRoundedIcon />,
                onReveal,
            },
        ];
        if (root.isThread) {
            crumbs.push({
                key: `thread-${root.threadId}`,
                label: t.notes.header.threadCrumb,
                icon: <ForumRoundedIcon />,
                onReveal,
            });
        }
        return crumbs;
    }, [useNM.currentChatNoteChain, chat, t, canReveal]);

    // Chat type mapping for URL construction
    const CHAT_TYPE_PATH_MAP: Record<number, string> = {
        1: "dm",
        2: "gm",
        3: "pm",
        4: "mdm",
    };

    // ---- "Ask about this note" wiring ----
    // ChatNoteMain has its own header (this component) rather than
    // routing through `NoteHeaderActions`, so the Ask button + modal
    // are mounted here too. Same hook contract, just bound to chat
    // notes (noteType=3).
    const noteAsk = useNoteAsk({ accessToken, teamId: myself.teamId });
    const activeChatNoteId = useNM.currentChatNote?.noteId ?? null;
    const editedAt = useNoteEditedAt(useNM, 3, useNM.currentChatNote);
    const askButtonAvailable = activeChatNoteId != null;
    const openNoteAsk = () => {
        if (!askButtonAvailable || activeChatNoteId == null) return;
        noteAsk.open({ noteType: 3, noteId: activeChatNoteId });
    };

    // Version-history modal, opened from the ⋮ menu (replaces the header
    // chip that used to sit next to the breadcrumb).
    const [historyOpen, setHistoryOpen] = useState(false);

    // ---- Markdown import / export (⋮ menu) ----
    // Import creates a NEW chat note anchored to the same chat/thread as
    // the open one; export downloads the open note's latest saved body.
    const [importMdOpen, setImportMdOpen] = useState(false);
    const [forceDeleteOpen, setForceDeleteOpen] = useState(false);
    // Owner only; the server decides again (403) and refuses a note with sub-pages (409).
    const isNoteOwner =
        getMyNoteRoleId(useNM.currentNoteMembers ?? [], myself.userId) === NOTE_ROLE_OWNER;
    const reportItems = useNoteReportItems(useNM.currentChatNote, CHAT_NOTE_TYPE, myself.userId, {
        hostZIndex,
    });
    const importContext: ImportMarkdownContext | null = useNM.currentChatNote
        ? {
              kind: "chat",
              chatType: useNM.currentChatNote.chatType,
              chatId: useNM.currentChatNote.chatId,
              isThread: useNM.currentChatNote.isThread,
              threadId: useNM.currentChatNote.threadId,
          }
        : null;
    const handleExportMarkdown = async () => {
        if (activeChatNoteId == null) return;
        try {
            // Re-fetch so the file reflects the latest SAVED body (the
            // in-memory note can lag live edits by the autosave debounce).
            const fresh = await loadSpecificNote(myself, 3, activeChatNoteId, accessToken);
            const body = fresh && !fresh.error ? fresh.body : useNM.currentChatNote?.body;
            const md = await noteBlocksToMarkdown(Array.isArray(body) ? body : []);
            downloadMarkdown(fresh?.title || useNM.currentChatNote?.title || "note", md);
        } catch (err) {
            console.error("Markdown export failed:", err);
        }
    };
    // Citation click handler — same URL routing as NoteHeaderActions /
    // ThreadChatPaneHeader. Inline rather than shared because the
    // route shapes are short and rarely change.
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

    // Avatar container style
    const avatarContainerStyle = {
        p: 0.5,
        borderRadius: "10px",
        background: styles.avatarBg,
        border: `1px solid ${styles.avatarBorder}`,
        transition: "all 0.2s ease",
        "&:hover": {
            background: isDark ? "rgba(251,191,36,0.15)" : "rgba(245,158,11,0.12)",
        },
    };

    return (
        <Stack
            alignItems="center"
            direction="row"
            justifyContent="space-between"
            sx={{
                width: "100%",
                minWidth: 0,
                // Keep back + title + actions on ONE row on mobile —
                // wrapping was the broken 2-row header.
                flexWrap: "nowrap",
                gap: 0.5,
            }}
        >
            {isMobile && onMobileBack && (
                <IconButton
                    aria-label={t.notes.labels.backToNotesList}
                    size="sm"
                    sx={{ flexShrink: 0 }}
                    variant="plain"
                    onClick={onMobileBack}
                >
                    <ArrowBackIosNewRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
            )}

            {isInChatPage === true && useNM.currentChatNote && (
                <Box
                    sx={{
                        ml: "5px",
                        width: isMobile ? "auto" : "40%",
                        flex: isMobile ? 1 : undefined,
                        minWidth: 0,
                    }}
                >
                    <ACChatChildNotes
                        myself={myself}
                        openSearchBox={openSearchBox}
                        setOpenSearchBox={setOpenSearchBox}
                        useNM={useNM}
                    />
                </Box>
            )}

            {isInChatPage === false && (
                <Stack
                    alignItems="center"
                    direction="row"
                    spacing={1}
                    sx={{ minWidth: 0, flex: 1 }}
                >
                    {isMobile ? (
                        <Typography
                            level="title-sm"
                            sx={{ flex: 1, minWidth: 0, fontWeight: 700 }}
                            noWrap
                        >
                            {useNM.currentChatNote?.title || t.notes.header.chatNotesLabel}
                        </Typography>
                    ) : (
                        <NoteBreadcrumbs
                            color="warning"
                            contextCrumbs={contextCrumbs}
                            icon={<QuestionAnswerRoundedIcon />}
                            label={t.notes.header.chatNotesLabel}
                            noteChain={useNM.currentChatNoteChain}
                            onNodeClick={(noteId) => useNM.loadNote(3, noteId, -1)}
                        />
                    )}
                    {/* Version history moved to the ⋮ (More) menu below. */}
                </Stack>
            )}

            <Stack
                alignItems="center"
                direction="row"
                spacing={0.75}
                sx={{
                    pb: isMobile ? 0 : 0.5,
                    flexShrink: 0,
                    minWidth: 0,
                    maxWidth: isMobile ? "55%" : undefined,
                    overflowX: "auto",
                    overflowY: "hidden",
                    scrollbarWidth: "none",
                    "&::-webkit-scrollbar": { display: "none" },
                    "& > *": { flexShrink: 0 },
                }}
            >
                {/* Last edited: the first item of the group. */}
                {!isMobile && <NoteEditedTime at={editedAt} sx={{ px: 0.5 }} />}

                {/* Chat Avatars with styled containers — desktop only.
                    On mobile the single-row header can't spare the
                    avatar pill; Open Related Chat still reaches the
                    channel. */}
                {!isMobile && chat && chat.chatType === 1 && (
                    <Box sx={avatarContainerStyle}>
                        <AvatarWithStatus
                            avatarUser={useTEM.teamMemberProfiles[chat.dmPartnerUser.userId]}
                            chat={chat}
                            isYou={false}
                            myself={myself}
                            setMyself={setMyself}
                            showPulseDot={false}
                            socket={socket}
                            useCM={useCM}
                            useUISM={useUISM}
                        />
                    </Box>
                )}
                {!isMobile && chat && chat.chatType === 2 && (
                    <Box sx={avatarContainerStyle}>
                        <GMAvatar
                            gmChat={chat}
                            isYou={false}
                            myself={myself}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useTEM={useTEM}
                            useUISM={useUISM}
                        />
                    </Box>
                )}
                {!isMobile && chat && chat.chatType === 3 && (
                    <Box sx={avatarContainerStyle}>
                        <ProjectAvatar
                            myself={myself}
                            pmChat={chat}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useTEM={useTEM}
                            useUISM={useUISM}
                        />
                    </Box>
                )}

                {/* Open Related Chat Button. Gated on `chat` — the
                    resolved `AllChatProps` for this note's channel (found
                    in `useCM.allChats` by the note's channel UUID). When
                    the note has no resolvable channel (e.g. a stale/NULL
                    `channel` row, or a channel the user can't see), `chat`
                    is undefined and we hide the button rather than fire
                    `moveToSpecificChat` with a falsy id (which logged
                    "Chat not found: chatId=0"). We pass the chat's own
                    verified chatType/chatId so the lookup can't miss. */}
                {isInChatPage === false && chat && (
                    <AppTooltip size="sm" title={t.notes.header.openRelatedChat}>
                        <IconButton
                            size="sm"
                            variant="plain"
                            onClick={() => {
                                // Seed the chat-panel note state with the note
                                // the user is already viewing BEFORE navigating.
                                // moveToSpecificChat only flips the visibility
                                // flag (setIsChatNoteVisibleInChat); it never
                                // populates chatPanelApi.note, so without this
                                // the chat-page ChatNoteMain reads a null
                                // chatPanelApi.note and renders an empty pane.
                                // setNote (not openOrCreate) carries the exact
                                // child note + its body with no refetch.
                                if (useNM.currentChatNote) {
                                    useNM.chatPanelApi.setNote(useNM.currentChatNote);
                                }
                                useCM.moveToSpecificChat(
                                    chat.chatType,
                                    chat.chatId,
                                    useNM.currentChatNote?.threadId || 0,
                                    true,
                                    false,
                                    useTM.setCurrentPreviewTaskId,
                                    usePM.setCurrentProject
                                );
                            }}
                        >
                            <QuestionAnswerIcon sx={{ fontSize: 18, color: styles.accentColor }} />
                        </IconButton>
                    </AppTooltip>
                )}

                {/* "Ask about this note" — opens the AI Q&A modal.
                    Hidden until an active chat note is resolved; the
                    hook needs (noteType, noteId) to fetch the summary. */}
                {askButtonAvailable && (
                    <AppTooltip title={t.noteAsk.headerButton.tooltip}>
                        <IconButton
                            aria-label={t.noteAsk.headerButton.tooltip}
                            size="sm"
                            variant="plain"
                            onClick={openNoteAsk}
                        >
                            <AutoAwesomeRoundedIcon
                                sx={{ fontSize: 18, color: styles.accentColor }}
                            />
                        </IconButton>
                    </AppTooltip>
                )}

                {/* More Options Dropdown */}
                {(() => {
                    const items: MoreMenuItem[] = [
                        {
                            // Version history — hidden until the note has a
                            // saved version (matches the old chip's guard).
                            id: "versionHistory",
                            kind: "versionHistory",
                            label: t.notes.history.viewVersions,
                            icon: <HistoryRoundedIcon sx={{ fontSize: 18 }} />,
                            visible:
                                activeChatNoteId != null && useNM.currentNoteVersions.length > 0,
                            onClick: () => setHistoryOpen(true),
                        },
                        {
                            id: "copyNoteLink",
                            kind: "copyLink",
                            label: t.notes.header.copyNoteLink,
                            icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
                            visible: !!useNM.currentChatNote,
                            onClick: async () => {
                                const note = useNM.currentChatNote;
                                if (note) {
                                    const CHAT_TYPE_MAP: Record<number, string> = {
                                        1: "dm",
                                        2: "gm",
                                        3: "pm",
                                    };
                                    const chatTypePath = CHAT_TYPE_MAP[note.chatType];
                                    if (chatTypePath) {
                                        const noteUrl = siteUrl(
                                            `/workspace/notes/chat/${chatTypePath}/${note.chatId}/thread/${note.threadId}/note/${note.noteId}`
                                        );
                                        try {
                                            await navigator.clipboard.writeText(noteUrl);
                                        } catch (err) {
                                            console.error("Failed to copy link:", err);
                                        }
                                    }
                                }
                            },
                        },
                        {
                            id: "childNote",
                            kind: "newChildNote",
                            label: t.notes.header.childNote,
                            icon: <AddIcon sx={{ fontSize: 18 }} />,
                            onClick: onCreateChildNote,
                        },
                        {
                            id: "importMarkdown",
                            kind: "import",
                            label: t.notes.header.importMarkdown,
                            icon: <FileUploadRoundedIcon sx={{ fontSize: 18 }} />,
                            visible: importContext != null,
                            onClick: () => setImportMdOpen(true),
                        },
                        {
                            id: "exportMarkdown",
                            kind: "export",
                            label: t.notes.header.exportMarkdown,
                            icon: <FileDownloadRoundedIcon sx={{ fontSize: 18 }} />,
                            // The phone app has no place to put the file (MIP-3500).
                            visible: activeChatNoteId != null && !inWebPart(),
                            onClick: () => {
                                void handleExportMarkdown();
                            },
                        },
                        {
                            id: "openInNotes",
                            kind: "openInNotes",
                            label: t.notes.header.openInNotes,
                            icon: <LaunchRoundedIcon sx={{ fontSize: 18 }} />,
                            visible: isInChatPage,
                            onClick: () => {
                                const note = useNM.currentChatNote;
                                if (note) {
                                    const chatTypePath = CHAT_TYPE_PATH_MAP[note.chatType];
                                    if (chatTypePath) {
                                        navigate(
                                            `/workspace/notes/chat/${chatTypePath}/${note.chatId}/thread/${note.threadId}/note/${note.noteId}`
                                        );
                                    }
                                }
                            },
                        },
                        {
                            id: "muteNote",
                            kind: "mute",
                            label:
                                notifCtx &&
                                activeChatNoteId != null &&
                                notifCtx.isTargetMutedByKey(
                                    "note",
                                    activeChatNoteId,
                                    CHAT_NOTE_TYPE
                                )
                                    ? t.services.notifications.muteButton.unmute
                                    : t.services.notifications.muteButton.mute,
                            icon:
                                notifCtx &&
                                activeChatNoteId != null &&
                                notifCtx.isTargetMutedByKey(
                                    "note",
                                    activeChatNoteId,
                                    CHAT_NOTE_TYPE
                                ) ? (
                                    <NotificationsOffRoundedIcon sx={{ fontSize: 18 }} />
                                ) : (
                                    <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />
                                ),
                            visible: !!notifCtx && activeChatNoteId != null,
                            onClick: () => {
                                if (!notifCtx || activeChatNoteId == null) return;
                                const id = String(activeChatNoteId);
                                if (notifCtx.isTargetMutedByKey("note", id, CHAT_NOTE_TYPE)) {
                                    notifCtx.unmuteTarget("note", id, CHAT_NOTE_TYPE);
                                } else {
                                    notifCtx.muteTarget({
                                        targetType: "note",
                                        targetId: id,
                                        noteType: CHAT_NOTE_TYPE,
                                        label: useNM.currentChatNote?.title,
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
                            onClick: onDeleteNote,
                        },
                        {
                            id: "forceDeleteNote",
                            kind: "delete",
                            label: t.common.forceDelete.menu,
                            icon: <DeleteForeverRoundedIcon sx={{ fontSize: 18 }} />,
                            danger: true,
                            visible: isNoteOwner && activeChatNoteId != null,
                            onClick: () => setForceDeleteOpen(true),
                        },
                        ...reportItems,
                    ];
                    return (
                        <MoreMenu
                            iconFontSize={20}
                            items={items}
                            placement="bottom-end"
                            triggerSize={32}
                            // Modal-hosted note preview: lift the dropdown
                            // above the UrlLinkModal (default 9999 is behind).
                            zIndex={hostZIndex != null ? hostZIndex + 1 : undefined}
                        />
                    );
                })()}

                {/* Focus: the note takes the whole page; the same button gives it back.
                    Chat page hides the chat / thread / preview; task page
                    hides the table / board / dashboard / preview. */}
                {(isInChatPage === true || isInTaskPage === true) && (
                    <NoteFocusButton
                        focused={
                            isInTaskPage
                                ? isTaskNoteFocused(useTM, useNM.isTaskNotePaneVisible)
                                : isChatNoteFocused(useCM, useTM, true)
                        }
                        onToggle={() => {
                            if (isInTaskPage) {
                                if (isTaskNoteFocused(useTM, useNM.isTaskNotePaneVisible)) {
                                    exitTaskNoteFocus(useTM);
                                } else enterTaskNoteFocus(useTM);
                            } else if (isChatNoteFocused(useCM, useTM, true)) {
                                exitChatNoteFocus(useCM);
                            } else enterChatNoteFocus(useCM, useTM);
                        }}
                    />
                )}

                {/* Close Button */}
                {(isInChatPage === true || isInTaskPage === true) && (
                    <AppTooltip size="sm" title={t.notes.header.close}>
                        <IconButton
                            color="danger"
                            size="sm"
                            variant="plain"
                            onClick={() => {
                                useCM.setIsChatNoteVisibleInChat(false);
                                if (useCM.setIsMainChatVisible) {
                                    useCM.setIsMainChatVisible(true);
                                }
                                if (isInTaskPage) {
                                    useNM.setIsTaskNoteVisible(false);
                                }
                            }}
                        >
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

                {/* Delete Modal */}
                {useNM.currentChatNote && (
                    <ModalDeleteChatNote
                        openDeleteNote={openDeleteNote}
                        setOpenDeleteNote={setOpenDeleteNote}
                        useNM={useNM}
                    />
                )}

                {/* Version-history modal — opened from the ⋮ menu. */}
                {activeChatNoteId != null && (
                    <ModalNoteHistory
                        myself={myself}
                        noteId={activeChatNoteId}
                        noteType={3}
                        open={historyOpen}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useNM={useNM}
                        useUISM={useUISM}
                        onClose={() => setHistoryOpen(false)}
                    />
                )}

                {activeChatNoteId != null && (
                    <ForceDeleteDialog
                        description={t.common.forceDelete.noteDescription}
                        entityName={useNM.currentChatNote?.title}
                        hostZIndex={hostZIndex}
                        kind="note"
                        open={forceDeleteOpen}
                        title={t.common.forceDelete.noteTitle}
                        onClose={() => setForceDeleteOpen(false)}
                        onConfirm={() => useNM.forceDeleteNoteById("chat", activeChatNoteId)}
                    />
                )}

                {/* Markdown import — creates a NEW chat note under the same
                    chat/thread from a local .md file. */}
                {importContext != null && (
                    <LazyModalImportMarkdown
                        context={importContext}
                        hostZIndex={hostZIndex}
                        myself={myself}
                        open={importMdOpen}
                        useNM={useNM}
                        onClose={() => setImportMdOpen(false)}
                    />
                )}

                {/* "Ask about this note" modal — mounted once per
                    ChatNoteHeader instance so state lives for the
                    lifetime of this note view. */}
                <NoteAskModal state={noteAsk} onSelectSource={onCitationSelect} />
            </Stack>
        </Stack>
    );
};
