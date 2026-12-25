import { useCallback, useEffect, useMemo, useState } from "react";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import { Box, IconButton, Stack } from "@mui/joy";
import { Socket } from "socket.io-client";

import { modalChromeEndPadding } from "../../../../components/ui/modal/modalChrome";
import { touchTargetSx } from "../../../../components/ui/touchTargets";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import type { NoteTab } from "../../../../hooks/notes/useNoteTabs";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../i18n";
import { UserProps } from "../../../../types/admin";
import { taskNotePath } from "../../../../utils/note";
import { siteUrl } from "../../../../utils/siteUrl";
import { copyLink, hasAppBar } from "../../../webPart/appBar";
import { NoteHeaderActions } from "../../common/components/NoteHeaderActions";
import { NoteTabStrip } from "../../common/components/NoteTabStrip";
import { useTaskPreview } from "../../common/hooks/useTaskPreview";
import {
    enterTaskNoteFocus,
    exitTaskNoteFocus,
    isTaskNoteFocused,
} from "../../common/utils/noteFocus";
import { selectNoteProject } from "../../common/utils/selectNoteProject";
import { NoteTagsPhoneLine } from "../../tags/NoteTagsPhoneLine";
import { ModalDeleteTaskNote } from "../modals/ModalDeleteTaskNote";
import { ACTaskNotes } from "./autocompletes/ACTaskNotes";
import { TaskNoteEditorPanel } from "./TaskNoteEditorPanel";
import { TaskNoteHeader } from "./TaskNoteHeader";

type TaskNoteMainProps = {
    useTEM: TeamManagementState;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    useUISM: UIStateManagementState;
    useCM: ChatManagementState;
    isInTaskPage: boolean;
    setIsTaskTableVisible?: (value: boolean) => void;
    useNM: NoteManagementState;
    /** The open project: the Open task button selects the note's project in it (MIP-3051). */
    usePM: ProjectManagementState;
    useTM: TaskManagementState;
    /** Host modal's z-index when rendered inside the UrlLinkModal, so the
     *  header's ⋮ menu lifts above it. Undefined on page surfaces. */
    hostZIndex?: number;
    /** Mobile notes-home: back to the sidebar list. */
    onMobileBack?: () => void;
};

export const TaskNoteMain = (props: TaskNoteMainProps) => {
    const {
        useTEM,
        socket,
        myself,
        setMyself,
        useUISM,
        useCM,
        isInTaskPage,
        setIsTaskTableVisible,
        useNM,
        usePM,
        useTM,
        hostZIndex,
        onMobileBack,
    } = props;
    const isMobile = useIsMobile();
    const { t } = useTranslation();

    const { accessToken } = useAuth();

    const [openSearchBox, setOpenSearchBox] = useState(false);
    const [openDeleteNote, setOpenDeleteNote] = useState<boolean>(false);

    // The BlockNote editor + autosave hook now lives in
    // `TaskNoteEditorPanel`, one instance per live tab. This Main owns
    // only the active-tab-bound chrome: header, modal, task-preview link.
    const { currentTask, setPreviewTask } = useTaskPreview({
        currentTaskNote: useNM.currentTaskNote,
        myself,
        accessToken: accessToken || "",
        setCurrentPreviewTask: useTM.setCurrentPreviewTask,
    });

    // A note of no task has no task to show: the last note's panel must not stay beside it.
    const openNoteHasNoTask = !!useNM.currentTaskNote && useNM.currentTaskNote.taskId == null;
    const { setIsTaskVisibleInNote } = useNM;
    useEffect(() => {
        if (openNoteHasNoTask) setIsTaskVisibleInNote(false);
    }, [openNoteHasNoTask, setIsTaskVisibleInNote]);

    // The notes-home tab strip mixes all kinds (my/task/chat). Look up
    // the tab by index in `tabsApi.tabs` so we close the right one,
    // regardless of whether it's a task tab. Falls back to a noteId
    // search if the index drifted (e.g. another tab was closed in the
    // same render cycle).
    const handleTabChange = useCallback(
        (newValue: number) => {
            const next = useNM.tabsApi.tabs[newValue];
            if (next) useNM.tabsApi.switchTab(next.id);
        },
        [useNM.tabsApi]
    );

    const handleCloseTab = useCallback(
        async (tabIndex: number, closingNoteId: number) => {
            const all = useNM.tabsApi.tabs;
            const target = all[tabIndex] ?? all.find((t) => t.noteId === closingNoteId) ?? null;
            if (target) useNM.tabsApi.closeTab(target.id);
        },
        [useNM.tabsApi]
    );

    const handleCreateChildNote = useCallback(() => {
        if (useNM.currentTaskNote) {
            useNM.handleCreateNewTaskNote(
                useNM.currentTaskNote.noteId,
                useNM.currentTaskNote.projectId,
                useNM.currentTaskNote.taskId
            );
        }
    }, [useNM]);

    // Opening the task preview from the note header needs BOTH gates the
    // preview panel checks: `useNM.isTaskVisibleInNote` AND
    // `useTM.currentPreviewTask`. Closing the preview clears the latter —
    // `TaskTitleBlock.performClose` calls `setCurrentPreviewTaskId(-1)`,
    // whose setter deliberately drops the loaded task object — while
    // `useTaskPreview`'s loader only re-publishes it when the note (or
    // route/token) changes. So a second open flipped the flag onto a
    // `currentPreviewTask` that was still undefined and nothing rendered,
    // until the user switched notes and back. Re-run the same load the
    // first open used, which republishes the task object.
    // The already-loaded copy is republished synchronously so the panel
    // paints immediately (as it does on first open); the refetch behind
    // it just refreshes the task.
    //
    // The note's task is also SELECTED, as every other "open task" entry point
    // does (`setCurrentPreviewTaskId`): the preview pane is a task OR a
    // milestone, and the pane's own state is shared with the Tasks page. A
    // milestone preview opened earlier leaves `currentPreviewKind` at
    // "milestone" (or the id of a milestone's backing task), and the panel
    // then drew THAT milestone instead of this task, again on every click,
    // until the milestone preview was closed (MIP-3049). Selecting the task
    // resets the kind and the milestone id; a note on a milestone's own
    // backing row still opens as that milestone (`TaskPreview` routes it).
    //
    // The project is selected first, as Recents and the chat bubbles do: the preview pane takes
    // the open project for a task it knows nothing else about (MIP-3051). The task page's own
    // note panel is already in the task's project, so nothing changes there.
    const handleOpenTask = useCallback(() => {
        const note = useNM.currentTaskNote;
        // A note of no task has no "Open task" to click.
        if (note && note.taskId != null) {
            selectNoteProject(usePM, note.projectId, currentTask);
            useTM.setCurrentPreviewTaskId(note.taskId);
        }
        if (currentTask) {
            useTM.setCurrentPreviewTask(currentTask);
        }
        if (note && note.taskId != null) {
            void setPreviewTask(note.projectId, note.taskId);
        }
        useNM.setIsTaskVisibleInNote(true);
    }, [useNM, usePM, useTM, currentTask, setPreviewTask]);

    const handleDeleteNote = useCallback(() => {
        setOpenDeleteNote(true);
    }, []);

    const handleCloseNotes = useCallback(() => {
        useNM.setIsTaskNoteVisible(false);
        if (
            useTM.isCreatingTask.flag === false &&
            useTM.isTaskPreviewVisible === false &&
            setIsTaskTableVisible
        ) {
            setIsTaskTableVisible(true);
            useTM.setIsSprintBoardVisible(false);
        }
    }, [useNM, useTM, setIsTaskTableVisible]);

    const handleToggleFocus = useCallback(() => {
        if (isTaskNoteFocused(useTM, useNM.isTaskNotePaneVisible)) exitTaskNoteFocus(useTM);
        else enterTaskNoteFocus(useTM);
    }, [useNM.isTaskNotePaneVisible, useTM]);

    const handleCopyNoteLink = useCallback(async () => {
        if (useNM.currentTaskNote) {
            const note = useNM.currentTaskNote;
            const noteUrl = siteUrl(taskNotePath(note.projectId, note.taskId, note.noteId));
            try {
                await copyLink(noteUrl);
            } catch (err) {
                console.error("Failed to copy link:", err);
            }
        }
    }, [useNM.currentTaskNote]);

    // In task-page mode TaskNoteMain renders standalone — the editor
    // pool lives in `NoteContentRenderer`, which is only mounted on
    // notes-home. So we render a single inline editor panel for the
    // active task tab here. We derive the tab from `currentTaskNote`
    // (set by `setCurrentTaskNote` in the active-tab sync effect) rather
    // than from `tabsApi.activeTabId` so the body still renders during
    // the brief sync gap right after a tab switch.
    const inlineTaskTab = useMemo<(NoteTab & { kind: "task" }) | null>(() => {
        if (!isInTaskPage) return null;
        const n = useNM.currentTaskNote;
        if (!n || !myself.teamId) return null;
        return {
            kind: "task",
            noteType: 2,
            noteId: n.noteId,
            projectId: n.projectId,
            taskId: n.taskId,
            id: `task-${n.noteId}`,
            title: n.title,
            teamId: myself.teamId,
        };
    }, [isInTaskPage, useNM.currentTaskNote, myself.teamId]);

    // If tabs exist but currentTaskNote is not loaded yet, return null
    if (useNM.currentTaskNote === null) {
        return null;
    }

    return (
        <Stack direction={"column"} sx={{ width: "100%" }}>
            <>
                {/* Note Header */}
                <Stack
                    alignItems="center"
                    direction="row"
                    justifyContent="space-between"
                    sx={{
                        // The phone app's own bar holds the title and the actions (MIP-3842).
                        ...(hasAppBar() && { display: "none" }),
                        width: "100%",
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
                    {isMobile && onMobileBack && isInTaskPage === false && (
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

                    {isInTaskPage === true && (
                        <Box
                            sx={{
                                ml: "5px",
                                mb: "5px",
                                width: isMobile ? "auto" : "40%",
                                flex: isMobile ? 1 : undefined,
                                minWidth: 0,
                            }}
                        >
                            <ACTaskNotes
                                myself={myself}
                                openSearchBox={openSearchBox}
                                setOpenSearchBox={setOpenSearchBox}
                                useNM={useNM}
                            />
                        </Box>
                    )}

                    {isInTaskPage === false && <TaskNoteHeader useNM={useNM} />}

                    <NoteHeaderActions
                        currentTask={currentTask}
                        hostZIndex={hostZIndex}
                        isInTaskPage={isInTaskPage}
                        myself={myself}
                        noteType={2}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useNM={useNM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        focus={
                            isInTaskPage
                                ? {
                                      active: isTaskNoteFocused(
                                          useTM,
                                          useNM.isTaskNotePaneVisible
                                      ),
                                      onToggle: handleToggleFocus,
                                  }
                                : undefined
                        }
                        onCloseNotes={handleCloseNotes}
                        onCopyNoteLink={handleCopyNoteLink}
                        onCreateChildNote={handleCreateChildNote}
                        onCreateNewNote={() => {}} // Don't create new task note in task note page
                        onDeleteNote={handleDeleteNote}
                        onOpenTask={handleOpenTask}
                    />

                    {useNM.currentTaskNote && (
                        <ModalDeleteTaskNote
                            openDeleteNote={openDeleteNote}
                            setOpenDeleteNote={setOpenDeleteNote}
                            useNM={useNM}
                        />
                    )}
                </Stack>

                {/* A phone has no room for the tags in the header (MIP-3302). */}
                <NoteTagsPhoneLine myself={myself} noteType={2} useNM={useNM} />

                {/* Just the tab strip — in notes-home mode the
                        editor body comes from the LRU pool in
                        NoteContentRenderer; in task-page mode we render
                        a single inline panel just below. */}
                <NoteTabStrip
                    selectedIndex={useNM.selectedTabIndex}
                    tabs={useNM.tabItems}
                    onCloseTab={handleCloseTab}
                    onSelect={handleTabChange}
                />

                {/* Task-page inline editor — task-page panel is
                        single-note, so this is one panel, always
                        active. The `key` is critical: BlockNote
                        treats `body` as an initial value and won't
                        sync subsequent body changes from props, so a
                        switch from parent → child note (e.g. via the
                        header's "Child Note" action) must force a
                        full remount, otherwise the editor keeps
                        showing the parent's document. */}
                {isInTaskPage && inlineTaskTab && (
                    <TaskNoteEditorPanel
                        key={inlineTaskTab.id}
                        accessToken={accessToken}
                        myself={myself}
                        setMyself={setMyself}
                        socket={socket}
                        tab={inlineTaskTab}
                        useCM={useCM}
                        useNM={useNM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        isActive
                    />
                )}
            </>
        </Stack>
    );
};
