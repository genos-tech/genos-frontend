import { useCallback, useMemo, useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import { IconButton, Stack } from "@mui/joy";
import { Socket } from "socket.io-client";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { modalChromeEndPadding } from "../../../../components/ui/modal/modalChrome";
import { touchTargetSx } from "../../../../components/ui/touchTargets";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import type { NoteTab } from "../../../../hooks/notes/useNoteTabs";
import { useTranslation } from "../../../../i18n";
import { UserProps } from "../../../../types/admin";
import { siteUrl } from "../../../../utils/siteUrl";
import { copyLink, hasAppBar } from "../../../webPart/appBar";
import { NoteHeaderActions } from "../../common/components/NoteHeaderActions";
import { NoteTabStrip } from "../../common/components/NoteTabStrip";
import {
    noteTypeFromBucket,
    personalNoteScopes,
    resolvePersonalBucket,
} from "../../common/utils/noteTypeAlias";
import { NoteTagsPhoneLine } from "../../tags/NoteTagsPhoneLine";
import { TeamNoteHeader } from "../../team-notes/components/TeamNoteHeader";
import { MyNoteHeader } from "../components/MyNoteHeader";
import { ModalDeleteMyNote } from "../modals/ModalDeleteMyNote";
import { MyNoteEditorPanel } from "./MyNoteEditorPanel";

/**
 * Props for the MyNoteMain component
 */
interface MyNoteMainProps {
    /** Whether the component is in task page mode */
    isInTaskPage: boolean;
    /** Team member profiles indexed by user ID */
    useTEM: TeamManagementState;
    /** Socket connection for real-time updates */
    socket: Socket | null;
    /** Current user information */
    myself: UserProps;
    /** Function to update current user */
    setMyself: (me: UserProps) => void;
    /** Function to set the opening service */
    useUISM: UIStateManagementState;
    /** Note management state and actions */
    useNM: NoteManagementState;
    /** Chat management state and actions */
    useCM: ChatManagementState;
    /** Host modal's z-index when rendered inside the UrlLinkModal, so the
     *  header's ⋮ menu lifts above it. Undefined on page surfaces. */
    hostZIndex?: number;
    /** Mobile notes-home: back to the sidebar list. */
    onMobileBack?: () => void;
}

export const MyNoteMain = (props: MyNoteMainProps) => {
    const {
        isInTaskPage,
        useTEM,
        socket,
        myself,
        setMyself,
        useUISM,
        useNM,
        useCM,
        hostZIndex,
        onMobileBack,
    } = props;

    const { accessToken } = useAuth();
    const isMobile = useIsMobile();
    const { t } = useTranslation();
    const [openDeleteNote, setOpenDeleteNote] = useState<boolean>(false);

    // Which personal-backed space the open note belongs to. My / Shared /
    // Team are all note_type 1, so it is resolved from the meta lists first
    // (the data), then the active tab if it is this note's own, then the
    // host's note type. The tab alone was wrong in the note modal, whose
    // note is not the page's active tab (MIP-830).
    const personalScopes = useMemo(
        () => personalNoteScopes(useNM.teamNoteMeta, useNM.sharedNoteMeta),
        [useNM.teamNoteMeta, useNM.sharedNoteMeta]
    );
    const activeBucket = resolvePersonalBucket({
        noteId: useNM.currentMyNote?.noteId,
        scopes: personalScopes,
        activeTab: useNM.tabsApi.activeTab,
        currentNoteType: useNM.currentNoteType,
    });

    // In task-page mode MyNoteMain renders standalone — the editor pool
    // lives in `NoteContentRenderer`, which is only mounted on
    // notes-home. So we render a single inline editor panel for the
    // active my note here. Derived from `currentMyNote` so the body
    // still renders during the brief sync gap after a tab switch.
    const inlineMyTab = useMemo<(NoteTab & { kind: "my" }) | null>(() => {
        if (!isInTaskPage) return null;
        const n = useNM.currentMyNote;
        if (!n || !myself.teamId) return null;
        return {
            kind: "my",
            noteType: 1,
            noteId: n.noteId,
            id: `my-${n.noteId}`,
            title: n.title,
            teamId: myself.teamId,
        };
    }, [isInTaskPage, useNM.currentMyNote, myself.teamId]);

    // The notes-home tab strip mixes all kinds (my/task/chat) into a
    // single bar, so the close handler must derive the kind from the
    // tab being clicked rather than assuming "my". The strip passes
    // both the index and the noteId; we look up the tab by index in
    // `tabsApi.tabs` and use its own id, falling back to a noteId-based
    // search if the index drifted (e.g. another tab was closed in the
    // same render cycle).
    const handleCloseTab = useCallback(
        (tabIndex: number, closingNoteId: number) => {
            const all = useNM.tabsApi.tabs;
            const target = all[tabIndex] ?? all.find((t) => t.noteId === closingNoteId) ?? null;
            if (target) useNM.tabsApi.closeTab(target.id);
        },
        [useNM.tabsApi]
    );

    const handleTabChange = useCallback(
        (newValue: number) => {
            const next = useNM.tabsApi.tabs[newValue];
            if (next) useNM.tabsApi.switchTab(next.id);
        },
        [useNM.tabsApi]
    );

    // Event handlers
    const handleCreateNewNote = () => {
        useNM.handleCreateNewMyNote(null);
    };

    const handleCreateChildNote = () => {
        if (useNM.currentMyNote) {
            useNM.handleCreateNewMyNote(useNM.currentMyNote.noteId);
        } else {
            console.error("Can't parent note ID to create a child note.");
        }
    };

    const handleDeleteNote = () => {
        setOpenDeleteNote(true);
    };

    const handleCopyNoteLink = async () => {
        if (useNM.currentMyNote) {
            // Recipients of a shared note are in the "Shared Notes"
            // bucket; emit a /shared/ link so when they click it the
            // sidebar opens the right section.
            // The link must land the recipient in the SAME sidebar
            // section, so the segment comes from the open note's bucket
            // rather than assuming My Notes.
            const segment =
                activeBucket === "shared" ? "shared" : activeBucket === "team" ? "team" : "my";
            const noteUrl = siteUrl(`/workspace/notes/${segment}/${useNM.currentMyNote.noteId}`);
            try {
                await copyLink(noteUrl);
            } catch (err) {
                console.error("Failed to copy link:", err);
            }
        }
    };

    // If no tabs at all, show empty state with create button
    if (useNM.tabItems.length === 0) {
        return (
            <EmptyState
                body={t.notes.placeholder.chooseMyNoteOrCreate}
                data-empty="notes"
                icon={<DescriptionOutlinedIcon />}
                title={t.notes.placeholder.noNoteSelectedTitle}
                action={{
                    label: t.notes.placeholder.newMyNote,
                    onClick: handleCreateNewNote,
                    icon: <AddRoundedIcon />,
                }}
                fill
            />
        );
    }

    // If tabs exist but currentMyNote is not loaded yet, return null
    if (useNM.currentMyNote === null) {
        return null;
    }

    // This component renders the header + tab strip ONLY. The actual
    // BlockNote editor body lives in the editor pool below it (rendered
    // by NoteContentRenderer), so that switching tabs across kinds
    // doesn't unmount mounted editors.
    return (
        <Stack direction={"column"} sx={{ width: "100%" }}>
            <Stack direction={"column"} sx={{ width: "100%" }}>
                <Stack
                    alignItems="center"
                    direction="row"
                    justifyContent="space-between"
                    sx={{
                        // The phone app's own bar holds the title and the actions (MIP-3842).
                        ...(hasAppBar() && { display: "none" }),
                        width: "100%",
                        // Fixed 30px height forced the title + actions
                        // onto two rows on mobile once the back button
                        // joined them. Use minHeight and never wrap.
                        minHeight: isMobile ? 48 : 30,
                        height: isMobile ? "auto" : "30px",
                        mt: isInTaskPage ? "-15px" : isMobile ? "4px" : "10px",
                        mb: "5px",
                        px: isMobile ? 0.5 : 0,
                        gap: 0.5,
                        flexWrap: "nowrap",
                        minWidth: 0,
                        // In a preview modal the dialog's own buttons float over this corner.
                        ...modalChromeEndPadding(isMobile ? "4px" : "0px"),
                    }}
                >
                    {isMobile && onMobileBack && (
                        <IconButton
                            aria-label={t.notes.labels.backToNotesList}
                            size="sm"
                            sx={{ flexShrink: 0, ...touchTargetSx("&") }}
                            variant="plain"
                            onClick={onMobileBack}
                        >
                            <ArrowBackIosNewRoundedIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                    )}

                    {/* One Main serves all three personal-backed
                            buckets, so the header is chosen by the
                            ACTIVE TAB's bucket rather than hardcoded —
                            otherwise a team note reads as "My Notes"
                            with no folder path, which is what made the
                            Team Notes header look missing. */}
                    {activeBucket === "team" ? (
                        <TeamNoteHeader useNM={useNM} />
                    ) : (
                        <MyNoteHeader useNM={useNM} />
                    )}

                    <NoteHeaderActions
                        currentTask={undefined}
                        hostZIndex={hostZIndex}
                        isInTaskPage={isInTaskPage}
                        myself={myself}
                        noteType={noteTypeFromBucket(activeBucket)}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useNM={useNM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        onCopyNoteLink={handleCopyNoteLink}
                        onCreateChildNote={handleCreateChildNote}
                        onCreateNewNote={handleCreateNewNote}
                        onDeleteNote={handleDeleteNote}
                        onOpenTask={() => {}}
                        onCloseNotes={() => {
                            useNM.setIsTaskNoteVisible(false);
                        }}
                    />

                    {useNM.currentMyNote && (
                        <ModalDeleteMyNote
                            currentMyNote={useNM.currentMyNote}
                            openDeleteNote={openDeleteNote}
                            setOpenDeleteNote={setOpenDeleteNote}
                            useNM={useNM}
                        />
                    )}
                </Stack>

                {/* A phone has no room for the tags in the header (MIP-3302). */}
                <NoteTagsPhoneLine
                    myself={myself}
                    noteType={noteTypeFromBucket(activeBucket)}
                    useNM={useNM}
                />

                <NoteTabStrip
                    selectedIndex={useNM.selectedTabIndex}
                    tabs={useNM.tabItems}
                    onCloseTab={handleCloseTab}
                    onSelect={handleTabChange}
                />

                {/* Task-page inline editor — task-page panel is
                        single-note, so this is one panel, always
                        active. Notes-home renders editors via the LRU
                        pool in NoteContentRenderer instead. The `key`
                        forces remount on note id change (parent → child)
                        — BlockNote uses `body` as an initial value and
                        wouldn't pick up the new doc otherwise. */}
                {isInTaskPage && inlineMyTab && (
                    <MyNoteEditorPanel
                        key={inlineMyTab.id}
                        accessToken={accessToken}
                        myself={myself}
                        setMyself={setMyself}
                        socket={socket}
                        tab={inlineMyTab}
                        useCM={useCM}
                        useNM={useNM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        isActive
                    />
                )}
            </Stack>
        </Stack>
    );
};
