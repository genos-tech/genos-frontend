import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PartialBlock } from "@blocknote/core";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AddIcon from "@mui/icons-material/Add";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import CancelIcon from "@mui/icons-material/Cancel";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import LocalOfferRoundedIcon from "@mui/icons-material/LocalOfferRounded";
import NoteAltRoundedIcon from "@mui/icons-material/NoteAltRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import NotificationsOffRoundedIcon from "@mui/icons-material/NotificationsOffRounded";
import QuestionAnswerRoundedIcon from "@mui/icons-material/QuestionAnswerRounded";
import StarOutlineRoundedIcon from "@mui/icons-material/StarOutlineRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import { Box, IconButton, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useAdoptableTitleDraft } from "./utils/useAdoptableTitleDraft";
import { useInitialTabIndex } from "./utils/useInitialTabIndex";
import { usePreviewEditMirror } from "./utils/usePreviewEditMirror";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { ErrorState } from "../../../../components/ui/feedback/ErrorState";
import { InlineTitleEdit } from "../../../../components/ui/fields/InlineTitleEdit";
import { LoadingIndicator } from "../../../../components/ui/misc/LoadingIndicator";
import { ConfirmDialog } from "../../../../components/ui/modal/ConfirmDialog";
import { MODAL_CHROME_CLEARANCE } from "../../../../components/ui/modal/modalChrome";
import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { TaskHeaderStyles } from "../../../../components/ui/styles/commonStyle";
import { headerTouchTargetsSx } from "../../../../components/ui/touchTargets";
import { useAuth } from "../../../../context/authState";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../../../hooks/common/UrlLinkModalContext";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { useLeavingPage } from "../../../../hooks/common/useLeavingPage";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { useDemandProjectExtras } from "../../../../hooks/tasks/useDemandProjectExtras";
import { useSendUpdatedTask } from "../../../../hooks/tasks/useSendUpdatedTask";
import { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import { useTaskEditState } from "../../../../hooks/tasks/useTaskEditState";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { useTaskSaveTriggers } from "../../../../hooks/tasks/useTaskSaveTriggers";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { useNotificationsContext } from "../../../../services/notifications/notificationsContextState";
import { mentionsChanged, sendAsPageGoes } from "../../../../services/sendAsPageGoes";
import { shortcutText, useShortcutsVersion } from "../../../../shortcuts";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { MessageProps, ThreadMessageProps } from "../../../../types/chat";
import { TaskNoteProps } from "../../../../types/notes";
import {
    TagListProps,
    TaskActivityProps,
    TaskCommentProps,
    TaskProps,
} from "../../../../types/tasks";
import { siteUrl } from "../../../../utils/siteUrl";
import { ProjectReadOnlyGate } from "../../../archive/ProjectReadOnly";
import {
    forgetUnsavedNoteBody,
    keepUnsavedNoteBody,
    settleUnsavedNoteBody,
    trackNoteBodySave,
} from "../../../notes/common/services/unsavedNoteBody";
import { loadTaskNotes } from "../../../notes/task-notes/services/loadTaskNotes";
import { askGenosMenuItem } from "../../../spotlight/askGenosMenuItem";
import { askGenosTaskRequest } from "../../../taskAsk/taskAskLink";
import { AppWaiting } from "../../../webPart/AppWaiting";
import { descriptionOnly } from "../../../webPart/descriptionOnly";
import { waitsLikeApp } from "../../../webPart/waitingState";
import { inWebPart } from "../../../webPart/webPart";
import { LazyTaskDiagram } from "../../diagram/components/LazyTaskDiagram";
import { DIAGRAM_LIFT } from "../../diagram/diagramZIndex";
import { TaskOpenLandingContext } from "../../hooks/TaskOpenLandingContext";
import { useConvertTaskMilestone } from "../../hooks/useConvertTaskMilestone";
import { useDeleteTask } from "../../hooks/useDeleteTask";
import { useFollowConvertedMilestone } from "../../hooks/useFollowConvertedMilestone";
import { useIsOutsideProject } from "../../hooks/useIsOutsideProject";
import { useMarkTaskDrawn } from "../../hooks/useMarkTaskDrawn";
import { useRecordTaskOpen } from "../../hooks/useRecordTaskOpen";
import { useTaskReminder } from "../../reminders/useTaskReminder";
import { attachmentFromUpload } from "../../services/attachmentFromUpload";
import { cachedTaskViewOf } from "../../services/cachedTaskDraw";
import { forgetCachedSubtree } from "../../services/forgetCachedSubtree";
import { loadSpecificTask } from "../../services/loadSpecificTask";
import { loadTaskActivities } from "../../services/loadTaskActivities";
import { loadTaskComments } from "../../services/loadTaskComments";
import { isMergedRefresh } from "../../services/mergeRefresh";
import { rememberedProjectTags } from "../../services/projectTagsMemory";
import {
    emitTasksBulkChanged,
    emitTaskTouched,
    onCommentsResync,
    onTaskTouched,
} from "../../services/taskEvents";
import { createOpenLanding, OpenLanding } from "../../services/taskOpenLanding";
import {
    bodyFingerprint,
    forgetUnsavedBody,
    isTaskBodySaveInFlight,
    keepUnsavedBody,
    repairUnsavedTaskBody,
    resumeKeepingUnsavedBodies,
    settleUnsavedBody,
} from "../../services/unsavedTaskBody";
import {
    updateProjectOptions,
    updateTagOptions,
    updateTeamMembersOptions,
} from "../../services/updateTaskAutoCompleteOptions";
import { uploadTaskAttachments } from "../../services/uploadTaskAttachments";
import {
    milestoneBodyKey,
    milestoneBodyToRepair,
} from "../../sprint-milestone/services/unsavedMilestoneBody";
import { Milestone } from "../../sprint-milestone/types";
import { useProjectStatusScope } from "../../state/projectStatusScopeStore";
import { canStillBeStarted } from "../../utils/canStillBeStarted";
import { customFieldValuesEqual } from "../../utils/customFields";
import { shouldFallBackToTable } from "../../utils/mainPanelVisibility";
import { milestoneAssigneePatch, milestoneFirstAssignee } from "../../utils/milestoneAssignee";
import {
    milestoneReporterPatch,
    milestoneReporterToUserProps,
} from "../../utils/milestoneReporter";
import {
    countMilestoneTaskStatuses,
    milestoneTaskStatuses,
    withServerClosedCount,
} from "../../utils/milestoneTaskProgress";
import { milestoneToTaskProps } from "../../utils/milestoneTaskProps";
import { dropRefusedMove } from "../../utils/moveRefusal";
import { scopeCovers } from "../../utils/projectStatusScope";
import { createRetryBackoff } from "../../utils/retryBackoff";
import { getTaskKind } from "../../utils/taskKind";
import { statuses } from "../../utils/taskMeta";
import { getTaskPreviewPaneState } from "../../utils/taskPreviewPaneState";
import { StatusLabel } from "../meta/StatusLabel";
import { ModalConvertTaskMilestone } from "../modals/ModalConvertTaskMilestone";
import { PreviewTaskIdChip } from "../PreviewTaskIdChip";
import { QuickStatusButtons } from "../statuses/QuickStatusButtons";
import { TaskBodyBlock } from "./base/TaskBodyBlock";
import { TaskBodyNudge } from "./base/TaskBodyNudge";
import { TaskCustomBarBlock } from "./base/TaskCustomBarBlock";
import { TaskLinkUnavailableHost } from "./base/TaskLinkUnavailableHost";
import { TaskMainBlock } from "./base/TaskMainBlock";
import { TaskPaneLoading } from "./base/TaskPaneLoading";
import { TaskPreviewLayout } from "./base/TaskPreviewLayout";
import { TaskPreviewSwitchGate } from "./base/TaskPreviewSwitchGate";
import { TaskSubTasksBlock } from "./base/TaskSubTasksBlock";
import { TaskTabBlock } from "./base/TaskTabBlock";
import { TaskTitleBlock } from "./base/TaskTitleBlock";
import { LinkedPrSection } from "./LinkedPrSection";
import { SectionDivider, SectionHeader } from "./PreviewSection";

type TaskPreviewProps = {
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    usePM: ProjectManagementState;
    useUISM: UIStateManagementState;
    useTM: TaskManagementState;
    useSM?: SprintMilestoneManagementState;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    useNM: NoteManagementState;
    setTodoFromMessageBubble?: (
        todoFromMessageBubble: MessageProps | ThreadMessageProps | TaskCommentProps
    ) => void;
    /** Present when this preview is hosted inside the UrlLinkModal —
     *  carries the host dialog's z-index. Header actions adapt (see
     *  TaskTitleBlock) and the task-graph dialog lifts above the host
     *  (see diagramZIndex.ts). Undefined on page-hosted previews. */
    hostZIndex?: number;
    /** Set by hosts whose preview is ALWAYS driven by
     *  `useTM.currentPreviewTaskId` (the chat page). When the local working
     *  copy's id doesn't match the requested id — the brief window during a
     *  task switch, or a failed cross-project `loadTask` — render the loading
     *  pane instead of the previously-loaded (stale) task. Keeps the panel
     *  FRAME mounted through a switch (chatHome no longer gates the mount on
     *  id-match), so switching tasks swaps the contents instead of closing +
     *  reopening the pane. Left undefined by hosts that seed
     *  `currentPreviewTask` directly without keeping `currentPreviewTaskId`
     *  in sync (e.g. NoteHome), which must keep rendering off the working
     *  copy alone. */
    guardStaleTaskId?: boolean;
    /** Task-page hosts (TaskHomeLayout, MobileTaskHome). Same "mismatch =
     *  still loading" rule as `guardStaleTaskId`, tuned for a pane the user
     *  switches tasks in all day:
     *   - the OUTGOING task stays mounted (hidden) under the loader, so its
     *     unsaved body / pending saves behave exactly as when it simply stayed
     *     on screen (unmounting cancels the editor's debounced sync);
     *   - the loader fades in after ~150 ms (CSS only), so a cache-hit swap
     *     that lands within a frame never blinks;
     *   - if the by-id load for the requested task FAILS (no access, deleted,
     *     cross-project the current project can't serve) the guard lets go and
     *     the previously loaded task shows, as before — never a permanent
     *     spinner. Implies the guard; do not combine with `guardStaleTaskId`. */
    holdSwitchWithLoader?: boolean;
    /** Opens the Join dialog (task-page hosts). The "not in this project" panel offers it. */
    onJoinProject?: (value: {
        flag: boolean;
        projectId: number;
        projectName: string;
        isPrivate: boolean;
        systemUserId: string;
    }) => void;
};

const TaskPreviewBody = (props: TaskPreviewProps & { landing: OpenLanding }) => {
    const {
        landing,
        socket,
        myself,
        setMyself,
        usePM,
        useNM,
        useTM,
        useSM,
        useUISM,
        useTEM,
        useCM,
        setTodoFromMessageBubble,
        hostZIndex,
        guardStaleTaskId,
        holdSwitchWithLoader,
        onJoinProject,
    } = props;
    const { accessToken } = useAuth();
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const { t } = useTranslation(withTasks);

    const [taskClosed, setTaskClosed] = useState(false);
    // Mirror the actual task: `null` means unassigned. Don't silently
    // substitute `myself` here — that would mislead the user into
    // thinking they were the assignee of an unassigned task.
    const [assignee, setAssignee] = useState<UserProps | null>(
        useTM.currentPreviewTask?.assignee ?? null
    );
    // `null` = the reporter's account is gone (SET_NULL): same rule as the
    // assignee, never the viewer in its place (MIP-1730).
    const [reporter, setReporter] = useState<UserProps | null>(
        useTM.currentPreviewTask?.reporter ?? null
    );
    // For task comments
    const [isInEdit, setIsInEdit] = useState<boolean>(false);
    const [editTargetComment, setEditTargetComment] = useState<TaskCommentProps>();

    // Consolidated task edit state
    const taskEditState = useTaskEditState(useTM.currentPreviewTask);
    // For work that outlives the render it started in (the unsaved body repair).
    const taskEditStateRef = useRef(taskEditState);
    taskEditStateRef.current = taskEditState;

    const previewTaskKind = getTaskKind(useTM.currentPreviewTask, useTM.allTasks);

    // For the "add details" line under the title (MIP-2784).
    const [editorThin, setEditorThin] = useState<{ taskId: number; thin: boolean } | null>(null);
    const shownTaskId = taskEditState.tmpCurrentTaskContent?.id;
    const handleThinChange = useCallback(
        (thin: boolean) => {
            if (shownTaskId == null) return;
            setEditorThin((prev) =>
                prev?.taskId === shownTaskId && prev.thin === thin
                    ? prev
                    : { taskId: shownTaskId, thin }
            );
        },
        [shownTaskId]
    );

    // Tab index is initialized once per opened task based on the first
    // comments+notes loads (attachments arrive synchronously with the
    // task). Subsequent comment / note / attachment changes don't move
    // the user — only the user's tab click does (TaskTabBlock onChange).
    //
    // Keyed on the task being SHOWN (`useTM.currentPreviewTask`), the id the
    // comment and note loaders are keyed on. It used to be keyed on
    // `taskEditState.currentTaskId`, a copy that lags behind by an effect: the
    // loaders captured `markCommentsLoaded` for the OLD id, the answer for the
    // new task then failed the hook's "is this still my entity" check, and the
    // starting tab was never re-picked after a task switch (MIP-988).
    const { tabIndex, setTabIndex, markCommentsLoaded, markNotesLoaded, reportFileCount } =
        useInitialTabIndex(useTM.currentPreviewTask?.id);

    // What the effects below read but must not run again for: the managers and callbacks
    // are new on most renders, and listing them would reload or save on each one.
    const latestRef = useLatestRef({
        useTM,
        useTEM,
        usePM,
        taskEditState,
        myself,
        accessToken,
        landing,
        markCommentsLoaded,
        markNotesLoaded,
    });

    // Set the current preview task when the component is mounted
    useEffect(() => {
        const { useTM, taskEditState } = latestRef.current;
        taskEditState.setTmpCurrentTaskContent(useTM.currentPreviewTask || ({} as TaskProps));
    }, [latestRef]);

    // Single-callback replacement for the older two-flag deletion
    // pattern (`isAttachmentDeleted` / `deletedAttachmentId`). Updates
    // both the persisted list and the working copy in one shot so
    // there's no window where one side knows about the delete and the
    // other doesn't.
    const handleAttachmentDeleted = useCallback(
        (attachmentId: number) => {
            taskEditState.setUploadedFiles((prev) =>
                prev.filter((a) => a.attachment_id !== attachmentId)
            );
            taskEditState.setTmpCurrentTaskContent((prev) => ({
                ...prev,
                attachments: (prev.attachments ?? []).filter(
                    (a) => a.attachment_id !== attachmentId
                ),
            }));
        },
        [taskEditState]
    );

    // Use the custom hook to get the sendUpdatedTask function
    // Declared ahead of `useSendUpdatedTask` (which captures it); the dirty-
    // signal comment block further down explains the ref's role.
    const currentBodyRef = useRef<PartialBlock[]>([]);

    // After the server REFUSES a save, `useSendUpdatedTask` puts the working
    // copy back to what is stored. The assignee / reporter chips keep their own
    // copies (`usePreviewEditMirror` below re-reads them when the working copy
    // changes), so tell them directly.
    const handleStoredTaskRestored = useCallback((storedTask: TaskProps) => {
        setAssignee(storedTask.assignee ?? null);
        setReporter(storedTask.reporter ?? null);
    }, []);

    // The editor's "sync the body now", the body the autosave is done with (JSON) and how soon
    // a failed save may be sent again. See the autosave notes further down.
    const bodyFlushRef = useRef<(() => void) | null>(null);
    const flushBody = useCallback(() => bodyFlushRef.current?.(), []);
    const lastLoadedBodyRef = useRef<string>("");
    const prevTaskIdRef = useRef<number | null>(null);
    // The stored body of the shown task, as far as this preview knows (`bodyFingerprint`):
    // what unsaved words were typed on top of (see `unsavedTaskBody`).
    const serverBodyRef = useRef<string>("");
    const [bodyBackoff] = useState(createRetryBackoff);
    const handleBodySettled = useCallback(
        (
            taskId: number,
            settled: PartialBlock[],
            save: { stored: boolean; startedAt: number }
        ) => {
            // Also for a task already left: its kept words are settled by the same save.
            const typed =
                prevTaskIdRef.current === taskId && !!taskEditStateRef.current.taskBodyEdited;
            settleUnsavedBody(myself.userId, taskId, settled, { ...save, typed });
            if (prevTaskIdRef.current !== taskId) return;
            lastLoadedBodyRef.current = JSON.stringify(settled);
            if (save.stored) serverBodyRef.current = bodyFingerprint(settled);
            bodyBackoff.reset();
            // Asked for while this one was on its way: the newer words go now.
            if (save.stored && missedSaveRef.current) saveSoonRef.current();
            missedSaveRef.current = false;
        },
        [bodyBackoff, myself.userId]
    );

    // Assigned below. See `saveBodyNow`.
    const saveSoonRef = useRef<() => void>(() => {});
    const missedSaveRef = useRef(false);

    // Assigned below, where the two body baselines are.
    const isBodyChangedRef = useRef<() => boolean>(() => false);
    const isBodyChanged = useCallback(() => isBodyChangedRef.current(), []);

    const sendUpdatedTask = useSendUpdatedTask({
        isBodyChanged,
        socket,
        myself,
        accessToken,
        currentPreviewTask: useTM.currentPreviewTask,
        setCurrentPreviewTask: useTM.setCurrentPreviewTask,
        taskEditState,
        // Live body source — see `handleEditorBodySync`.
        bodyRef: currentBodyRef,
        flushBody,
        onBodySettled: handleBodySettled,
        onBodyNotStored: bodyBackoff.failed,
        onStoredTaskRestored: handleStoredTaskRestored,
    });

    // The two effects that turn an edit into a metadata PUT (the seq-keyed
    // save and the pending-attachment re-trigger). Their reasoning lives in
    // `useTaskSaveTriggers`.
    useTaskSaveTriggers(taskEditState, sendUpdatedTask);
    const sendRef = useLatestRef(sendUpdatedTask);

    useEffect(() => {
        if (taskEditState.startIntervalUpdatingTask) {
            sendRef.current(false);
        }
    }, [taskEditState.startIntervalUpdatingTask, sendRef]);

    // Authoritative "dirty" signal for the body. `taskBodyEdited`
    // alone is unreliable because the collaborative BlockNote editor's
    // `onChange` fires once on Yjs initial-sync after every task
    // load (see [bnTaskPreview.tsx:334-344]), falsely flipping the
    // flag even when the user never typed.
    //
    // Two refs cooperate here:
    //
    //  * `currentBodyRef` mirrors `taskEditState.body` in real time.
    //    The autosave interval's closure captures `taskEditState` at
    //    setup time and would otherwise miss every keystroke that
    //    follows. Reading through this ref gives the interval a live
    //    view of the body without forcing it to re-create on every
    //    keystroke.
    //
    //  * `lastLoadedBodyRef` holds what the server has for the current
    //    task: first the *canonical* form of what loaded, then whatever
    //    the last successful save sent (MIP-2443). We capture it 100 ms after each task load so
    //    the editor's Yjs initial-sync echo has settled — the raw
    //    server JSON and the editor's canonical form often differ
    //    (id assignment, property reordering), and comparing
    //    raw-vs-canonical would mark every view-only switch as dirty
    //    and fire a spurious autosave. 100 ms is comfortably below
    //    human typing rhythm so the baseline catches the canonical
    //    form before any real edit.

    useEffect(() => {
        currentBodyRef.current = taskEditState.body;
    }, [taskEditState.body]);

    // Editor→parent body sync target. Nothing RENDERS `taskEditState.body`
    // — the editor owns the visual, `body` state only delivers the seed on
    // task load/switch — yet routing the debounced sync through `setBody`
    // re-rendered this whole subtree (comments, activity, attachments) on
    // every ~1s typing pause. The sync now writes the ref only; the save
    // paths (`useSendUpdatedTask` via `bodyRef`, `isBodyDirty`) read it at
    // call time, which is also strictly fresher than the old state read.
    const handleEditorBodySync = useCallback((next: PartialBlock[]) => {
        currentBodyRef.current = next;
        // The phone app may destroy its screen at any moment: do not wait for the interval.
        if (inWebPart()) saveSoonRef.current();
    }, []);

    useEffect(() => {
        const id = window.setTimeout(() => {
            lastLoadedBodyRef.current = JSON.stringify(currentBodyRef.current ?? []);
        }, 100);
        return () => window.clearTimeout(id);
    }, [taskEditState.currentTaskId]);

    const isBodyDirty = (): boolean => {
        return JSON.stringify(currentBodyRef.current ?? []) !== lastLoadedBodyRef.current;
    };
    isBodyChangedRef.current = () => !!taskEditStateRef.current.taskBodyEdited && isBodyDirty();
    /** For the moments that cannot wait for the editor's debounce: takes its text first. */
    const hasUnsavedBody = (): boolean => {
        flushBody();
        return !!taskEditState.taskBodyEdited && isBodyDirty();
    };
    /** For the moments after which a save may never land (leaving, switching, reloading): as
     *  `hasUnsavedBody`, and keeps the words in this browser until a save is known to have
     *  stored them (MIP-2455). */
    const keepIfUnsaved = (): boolean => {
        const unsaved = hasUnsavedBody();
        const taskId = prevTaskIdRef.current;
        if (!unsaved) {
            // Typed here and back to what is stored: words kept earlier were taken out.
            if (
                taskId != null &&
                taskEditState.taskBodyEdited &&
                bodyFingerprint(currentBodyRef.current) === serverBodyRef.current
            )
                forgetUnsavedBody(myself.userId, taskId);
            return false;
        }
        if (taskId != null)
            keepUnsavedBody(myself.userId, taskId, currentBodyRef.current, serverBodyRef.current);
        return true;
    };
    const unsavedRef = useLatestRef({ hasUnsavedBody, keepIfUnsaved });
    // Whether the milestone preview owns the pane; worked out further down.
    const isMilestoneModeRef = useRef(false);

    // Leaving the preview (another page, a closed modal) drops the editor's pending sync and
    // the autosave interval, so what was typed in the last seconds is saved here. React runs
    // this before the editor's own cleanup, so the flush still reaches it.
    const saveOnLeaveRef = useRef<() => void>(() => {});
    // The words the close button has already queued behind a save on its way.
    const queuedOnCloseRef = useRef<string>(undefined);
    saveOnLeaveRef.current = () => {
        if (keepIfUnsaved() && JSON.stringify(currentBodyRef.current) !== queuedOnCloseRef.current)
            void sendUpdatedTask(true);
    };
    useEffect(() => () => saveOnLeaveRef.current(), []);

    /** Sends unsaved words ahead of the interval. Not over a save still on its way: when that
     *  one is over, this is asked again (`handleBodySettled`). */
    const saveBodyNow = () => {
        const taskId = prevTaskIdRef.current;
        if (taskId == null || !bodyBackoff.ready()) return;
        if (isTaskBodySaveInFlight(taskId)) missedSaveRef.current = true;
        else if (hasUnsavedBody()) void sendUpdatedTask(false);
    };
    const saveBodyNowRef = useLatestRef(saveBodyNow);
    // A turn later: the editor's sync also runs from inside a save that is being built.
    saveSoonRef.current = () => void setTimeout(() => saveBodyNowRef.current(), 0);

    // A reload or a closed tab: the words are kept in this browser, and also sent with a request
    // that outlives the page (MIP-3840). The next open forgets them if it got there.
    const sendAsLeaving = () => {
        if (!keepIfUnsaved()) return;
        if (mentionsChanged(currentBodyRef.current, serverBodyRef.current)) return;
        const taskId = prevTaskIdRef.current;
        const shown = taskEditStateRef.current.tmpCurrentTaskContent;
        const projectId = shown?.storedProjectId ?? shown?.project?.projectId;
        if (taskId == null || Number(shown?.id) !== taskId || projectId == null) return;
        sendAsPageGoes(accessToken, "PUT", "/task/", {
            task_id: taskId,
            team: myself.teamId,
            project: projectId,
            base_project: projectId,
            content: currentBodyRef.current,
        });
    };
    useLeavingPage(() => {
        keepIfUnsaved();
        saveBodyNow();
    }, sendAsLeaving);

    useEffect(resumeKeepingUnsavedBodies, []);

    // Opening a task: save what an earlier visit could not.
    const repairingTask = taskEditState.tmpCurrentTaskContent;
    useEffect(() => {
        const taskId = Number(repairingTask?.id);
        const projectId = Number(repairingTask?.project?.projectId);
        if (!taskId || !projectId || !accessToken) return;
        const typedHere = () => {
            if (prevTaskIdRef.current !== taskId) return false;
            flushBody();
            return taskEditStateRef.current.taskBodyEdited === true && isBodyDirty();
        };
        void repairUnsavedTaskBody({
            myself,
            taskId,
            projectId,
            accessToken,
            socket,
            isSuperseded: typedHere,
        })
            .then((repaired) => {
                if (!repaired) return;
                emitTaskTouched(taskId, "update");
                if (prevTaskIdRef.current !== taskId) return;
                serverBodyRef.current = bodyFingerprint(repaired.stored);
                if (typedHere()) return;
                // A later save from this preview (a status change) must not put the old body
                // back. If the editor has already given us other text, that is what it sends.
                if (repaired.bases.includes(bodyFingerprint(currentBodyRef.current))) {
                    currentBodyRef.current = repaired.stored;
                    lastLoadedBodyRef.current = JSON.stringify(repaired.stored);
                }
            })
            .catch((error) => console.error("[TaskPreview] unsaved body repair failed:", error));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [repairingTask?.id, accessToken]);

    // Delete this task (the title menu, the status picker's "Deleted"), MIP-1303.
    // The delete waits behind an Undo toast and is sent when the toast is gone,
    // as `{task_id, status, status_code}` only. Three rules, each from MIP-1168:
    //  - the working copy never holds "Deleted": every autosave sends it whole,
    //    status included, and would delete at once;
    //  - what is still unsaved (a body typed in the last seconds, a metadata edit
    //    in flight) is saved FIRST, because closing the pane drops the working
    //    copy;
    //  - the commit is never built from this copy (an edit made in the window
    //    would be overwritten): it is the minimal PUT.
    const deleteTask = useDeleteTask({ useTM, useSM });
    // The task the pane shows NOW: the save below is awaited, and the person may have
    // opened another task (or closed the modal) by the time it has landed.
    const shownTaskIdRef = useRef<number | undefined>(undefined);
    shownTaskIdRef.current = taskEditState.tmpCurrentTaskContent?.id;
    const handleDeleteTask = async () => {
        const task = taskEditState.tmpCurrentTaskContent;
        if (task?.id == null || task.project?.projectId == null) return;
        if (taskEditState.taskUpdated || hasUnsavedBody()) {
            try {
                await sendUpdatedTask(false);
            } catch (error) {
                // A save that could not go out must not keep the person from deleting.
                console.error("[TaskPreview] save before delete failed:", error);
            }
        }
        deleteTask(
            { id: task.id, projectId: Number(task.project.projectId) },
            {
                afterHide: () => {
                    // Another task is on screen now: it is not ours to close.
                    if (Number(shownTaskIdRef.current) !== Number(task.id)) return;
                    // The same close as the header's X. A modal-hosted preview closes
                    // its modal; the global preview state is not its own.
                    useTM.setIsTaskPreviewVisible(false);
                    if (hostZIndex == null) {
                        useTM.setCurrentPreviewTaskId(-1);
                        if (shouldFallBackToTable(useTM, useNM.isTaskNotePaneVisible))
                            useTM.setIsTaskTableVisible(true);
                    }
                    useNM.setIsTaskVisibleInNote?.(false);
                },
            }
        );
    };

    // Auto save task body every Nms if needed. The interval used to
    // fire `sendUpdatedTask(false)` whenever `taskBodyEdited` was
    // truthy — but as noted above, that flag is unreliable, so on
    // every view-only click sequence the interval would PUT the task
    // back to the server every 3 s with no user edit involved. We
    // gate the trigger on a real body-content diff instead, so the
    // interval only fires when there are genuine unsaved edits.
    useEffect(() => {
        const { taskEditState } = latestRef.current;
        const intervalId = setInterval(() => {
            // Not over one still on its way (MIP-3840).
            const taskId = prevTaskIdRef.current;
            if (taskId != null && isTaskBodySaveInFlight(taskId)) return;
            if (taskEditState.taskBodyEdited === true && isBodyDirty() && bodyBackoff.ready()) {
                taskEditState.setStartIntervalUpdatingTask(true);
            }
        }, 3000);

        // Clean up the interval when the component unmounts
        return () => clearInterval(intervalId);
    }, [taskEditState.taskBodyEdited, bodyBackoff, latestRef]);

    // Race guard for the "stale load reverts a fresh edit" bug:
    // `useProjectTaskManagement` fires `loadTask` on every preview-open. If
    // the user clicks Start Task / Complete Task / etc. before that load
    // returns, the load's response (pre-edit) lands AFTER our save and the
    // sync effect below would clobber the local edit. We track the time of
    // the most recent local edit (taskUpdated flip) and suppress same-task
    // overwrites in a short window after it.
    const lastLocalEditAtRef = useRef<number>(0);
    useEffect(() => {
        if (taskEditState.taskUpdated) {
            lastLocalEditAtRef.current = Date.now();
        }
    }, [taskEditState.taskUpdated]);
    // Reset the guard when the user switches to a different task so the new
    // task's first sync isn't suppressed.
    useEffect(() => {
        lastLocalEditAtRef.current = 0;
    }, [taskEditState.currentTaskId]);

    // Update variables when the user changes the target task.
    //
    // Critical correctness fix: only PUT the outgoing task if its body
    // actually differs from what we last loaded into the editor.
    // The collaborative BlockNote editor's `onChange` fires once on
    // Yjs initial-sync after a task switch — that fire flips
    // `taskBodyEdited` to true even though the user never typed.
    // Without the body-diff check, every view-only click sequence
    // generated spurious PUTs that could clobber legitimate edits
    // (the PUT carries the *previous* task's state, so the "card
    // jumps back to id=5" symptom was real data corruption, not UI
    // drift).
    useEffect(() => {
        const { useTM, taskEditState, markCommentsLoaded, markNotesLoaded } = latestRef.current;
        const { hasUnsavedBody, keepIfUnsaved } = unsavedRef.current;
        const sendUpdatedTask = sendRef.current;
        const isMilestoneMode = isMilestoneModeRef.current;
        const next = useTM.currentPreviewTask;
        if (!next) return;

        const nextId = Number(next.id);
        const prevId = prevTaskIdRef.current;
        const isSwitch = prevId != null && prevId !== nextId;

        // A task drawn from this device brings its side blocks in the same commit (MIP-3000).
        const cached =
            prevId !== nextId && !isMilestoneMode ? cachedTaskViewOf(nextId) : undefined;
        if (cached?.activities) {
            setTaskActivities(cached.activities);
            setTaskActivitiesFailed(false);
        }
        if (cached?.notes) {
            setTaskNotes(cached.notes);
            markNotesLoaded(cached.notes.length);
        }
        if (cached?.comments) {
            useTM.setTaskComments(cached.comments);
            markCommentsLoaded(cached.comments.length);
        }

        if (isSwitch) {
            // Switching to a different task. Save the outgoing one
            // only if the body really changed since we loaded it.
            if (keepIfUnsaved()) {
                sendUpdatedTask(true);
            }
            // Reset the unreliable flag for the incoming task — the
            // editor's initial-sync onChange will flip it back, but
            // we now ignore it until the body actually diverges from
            // the canonical baseline captured 100 ms later.
            taskEditState.setTaskBodyEdited(false);
            bodyBackoff.reset();
            taskEditState.setTmpCurrentTaskContent(next);
            taskEditState.setCurrentTaskId(next.id);
            taskEditState.setTaskTitle(next.title);
            taskEditState.setBody(next.body || []);
            taskEditState.setUploadedFiles(next.attachments || []);
            prevTaskIdRef.current = nextId;
            serverBodyRef.current = bodyFingerprint(next.body);
            return;
        }

        // Same task refresh (e.g. a stale `loadTask` landing after
        // our own save's echo). Keep the existing local-edit
        // suppression window — without it a 5 s old fetch can
        // overwrite content the user just typed.
        const LOCAL_EDIT_SUPPRESS_MS = 5000;
        const recentLocalEdit = Date.now() - lastLocalEditAtRef.current < LOCAL_EDIT_SUPPRESS_MS;
        // A refresh laid over the edit already keeps it (MIP-3027): let that one through, or the
        // pane keeps the older tags and lists after a quick status pick.
        if (prevId === nextId && recentLocalEdit && !isMergedRefresh(next)) return;

        // Effect 392 (below) mirrors `tmpCurrentTaskContent` into
        // `useTM.setCurrentPreviewTask`, which re-fires THIS effect
        // with `next === tmpCurrentTaskContent`. Bail out on that
        // self-echo: without this guard the in-flight merge below
        // synthesizes a fresh `{...next, attachments: [...]}` every
        // cycle, Effect 392 mirrors it back, and React throws
        // "Maximum update depth exceeded". A genuine `loadUpdatedTask`
        // returns a freshly-parsed object so this check passes through.
        if (next === taskEditState.tmpCurrentTaskContent) {
            // A preview that MOUNTED with its task open (a modal) only ever gets here for it,
            // and the next switch must still know there is a task to save (MIP-2443).
            if (prevId !== nextId) serverBodyRef.current = bodyFingerprint(next.body);
            prevTaskIdRef.current = nextId;
            return;
        }

        // Preserve any in-flight (negative-id) attachments that the
        // user just dropped — `loadUpdatedTask` is triggered by our
        // own PUT's socket echo (see useProjectTaskManagement.ts:88)
        // and fires concurrently with the attachment POST. The GET
        // response can therefore land WITHOUT the new attachments and
        // would otherwise wipe them from the panel until the upload
        // round-trip finished writing back the persisted rows.
        const inFlight = (taskEditState.tmpCurrentTaskContent?.attachments ?? []).filter(
            (a) => a.attachment_id < 0
        );

        // Hot path: nothing in flight → pass `next` through as-is so
        // React's `useState` ref-equality de-dupes any echo. Only
        // synthesize a new object when we actually need to merge the
        // in-flight rows on top.
        if (inFlight.length === 0) {
            taskEditState.setTmpCurrentTaskContent(next);
        } else {
            taskEditState.setTmpCurrentTaskContent({
                ...next,
                attachments: [...(next.attachments ?? []), ...inFlight],
            });
        }
        taskEditState.setCurrentTaskId(next.id);
        // Typing a title changes only the draft, so a reload that brings no new title must not
        // reset it (a cached task is re-read right after it opens, MIP-2752).
        // Nor a title being typed now, when the server's copy has another one (MIP-3000).
        const shownTitle = taskEditState.tmpCurrentTaskContent?.title;
        if (
            prevId !== nextId ||
            (next.title !== shownTitle && taskEditState.taskTitle === shownTitle)
        ) {
            taskEditState.setTaskTitle(next.title);
        }
        // A reload of the SAME task must not put the server's older body over words that are
        // still waiting to be saved: the next autosave would store the older one (MIP-2443).
        if (prevId !== nextId || !hasUnsavedBody()) {
            taskEditState.setBody(next.body || []);
            serverBodyRef.current = bodyFingerprint(next.body);
        }
        taskEditState.setUploadedFiles(next.attachments || []);
        prevTaskIdRef.current = nextId;
    }, [useTM.currentPreviewTask, bodyBackoff, latestRef, sendRef, unsavedRef]);

    // The server refused the task that is on screen from this device's copy (MIP-3000): let go
    // of that copy, here and in the shared slot, so the pane says why and nothing of it is saved.
    const [letGoOf, setLetGoOf] = useState<number | null>(null);
    useEffect(() => {
        const refusedId = useTM.previewLoadFailedTaskId;
        if (useTM.previewLoadFailure?.kind !== "refused") return;
        if (String(taskEditState.tmpCurrentTaskContent?.id) !== String(refusedId)) return;
        setLetGoOf(refusedId);
        prevTaskIdRef.current = null;
        taskEditState.setTaskBodyEdited(false);
        taskEditState.setCurrentTaskId(undefined);
        taskEditState.setTmpCurrentTaskContent({} as TaskProps);
        useTM.setCurrentPreviewTask(undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [useTM.previewLoadFailure]);

    // Update task title/attachments when the visible task Id is changed
    useEffect(() => {
        const { useTM, taskEditState } = latestRef.current;
        if (taskEditState.currentTaskId) {
            taskEditState.setTaskTitle(useTM.currentPreviewTask?.title || "");
            taskEditState.setInitTaskTitle(useTM.currentPreviewTask?.title || "");
            taskEditState.setUploadedFiles(useTM.currentPreviewTask?.attachments || []);
        }
    }, [taskEditState.currentTaskId, latestRef]);

    useEffect(() => {
        const { useTM } = latestRef.current;
        const { hasUnsavedBody, keepIfUnsaved } = unsavedRef.current;
        const sendUpdatedTask = sendRef.current;
        const taskId = prevTaskIdRef.current;
        // Save task before the opening task preview is closed.
        if (taskClosed)
            if (taskId != null && isTaskBodySaveInFlight(taskId) && keepIfUnsaved()) {
                // Sent when the save on its way is over: the pane does not wait for both.
                queuedOnCloseRef.current = JSON.stringify(currentBodyRef.current);
                void sendUpdatedTask(false, false, true);
                useTM.setIsTaskPreviewVisible?.(false);
            } else if (hasUnsavedBody()) {
                // `taskBodyEdited` alone stays set after typing that was undone, and a save of an
                // unchanged body would write this copy's other fields (MIP-2907).
                const execute = async () => {
                    await sendUpdatedTask(false);
                    if (useTM.setIsTaskPreviewVisible) {
                        useTM.setIsTaskPreviewVisible(false);
                    }
                };
                execute();
            } else {
                if (useTM.setIsTaskPreviewVisible) {
                    useTM.setIsTaskPreviewVisible(false);
                }
            }
    }, [taskClosed, latestRef, sendRef, unsavedRef]);

    // Keep the file-count badge in sync with the persisted attachments
    // list. The old cyclical sync that mirrored `uploadedFiles` back
    // into `tmpCurrentTaskContent.attachments` is gone — the upload
    // pipeline now writes the merged result straight into
    // `tmpCurrentTaskContent` (see useSendUpdatedTask), and additions /
    // deletions both update the two stores together via the add path in
    // `TaskTabBlock` and `handleAttachmentDeleted` respectively.
    useEffect(() => {
        reportFileCount(taskEditState.uploadedFiles.length);
    }, [taskEditState.uploadedFiles.length, reportFileCount]);

    // Hand the working copy to the host's slot and the table row on each EDIT,
    // and keep the assignee / reporter chips on the people of the copy that
    // arrived (loads included). A load pushes nothing: see the hook.
    usePreviewEditMirror({
        working: taskEditState.tmpCurrentTaskContent,
        preview: useTM.currentPreviewTask,
        setPreview: useTM.setCurrentPreviewTask,
        syncRow: useTM.syncPreviewEdit,
        setAssignee,
        setReporter,
    });

    // Does `MilestonePreviewInner` own the pane? Computed HERE, above the
    // effects, even though the early return that uses it is far below —
    // the loaders need to know, and it's a pure read of useTM/useSM.
    //
    // Reason 1: when the milestone preview takes over, this component's
    // hooks all still run (the early return sits after them). Both would
    // otherwise load into the SHARED `useTM.taskComments` slot and race.
    //
    // Reason 2 (the actual bug): a milestone jump clears
    // `currentPreviewTask` but NOT `taskEditState.currentTaskId` (the sync
    // effect bails on `if (!next) return`), so coming BACK to the same task
    // left every dep unchanged, the load effect never re-ran, and the
    // milestone's comments — written to the shared slot while it was up —
    // simply stayed on screen under the child task. Going via a DIFFERENT
    // task changed the id and hid it, which is exactly why it reproduced
    // only on "milestone → same task again".
    const fromNoteMilestoneId =
        useTM.currentPreviewTask?.isMilestone === true &&
        useTM.currentPreviewTask?.milestoneId != null
            ? Number(useTM.currentPreviewTask.milestoneId)
            : null;
    // Defensive fallback: the chat thread header's "Open Task" button only
    // sets `currentPreviewTaskId` and relies on a downstream load to
    // hydrate `currentPreviewTask`. Two failure modes are possible:
    //   1) The hydration endpoint (e.g. `getTaskByThreadId`) historically
    //      didn't carry `isMilestone`/`milestoneId` — even after the
    //      backend fix, older sessions may serve stale shapes.
    //   2) `currentPreviewTask` is just stale from a previous selection.
    // Look up the id in `useTM.allTasks` (which we keep populated with
    // milestone metadata after milestone create / project task load) as
    // a second source of truth. This catches every "open task by id"
    // entry point — including future ones — without each caller having
    // to manually decide between `setCurrentPreviewTaskId` and
    // `setCurrentPreviewMilestoneId`.
    const fromAllTasksMilestoneId = (() => {
        if (useTM.currentPreviewTaskId == null || useTM.currentPreviewTaskId === -1) {
            return null;
        }
        const match = useTM.allTasks.find((t) => Number(t.id) === useTM.currentPreviewTaskId);
        return match?.isMilestone === true && match.milestoneId != null
            ? Number(match.milestoneId)
            : null;
    })();
    // Also covers navigating from a task-note's "Open Task" chip into a
    // milestone's backing task, which seeds `currentPreviewTask` directly
    // without going through the milestone routing — reroute so the user
    // lands on the milestone preview, not a task preview wrapping the
    // backing row.
    const reroutedMilestoneId = fromNoteMilestoneId ?? fromAllTasksMilestoneId;
    const isMilestoneMode =
        !!useSM &&
        ((useTM.currentPreviewKind === "milestone" && useTM.currentPreviewMilestoneId !== -1) ||
            reroutedMilestoneId != null);
    isMilestoneModeRef.current = isMilestoneMode;

    // Get Task Notes. Cancelled-flag guard ensures a slow response
    // for an old taskId can't overwrite the fresh task's notes — the
    // race is real when the user clicks cards faster than the request
    // round-trip and the last-finished-wins ordering would otherwise
    // land them on the wrong card's data.
    const [taskNotes, setTaskNotes] = useState<TaskNoteProps[]>([]);
    useEffect(() => {
        // The milestone preview loads its backing task's notes itself.
        if (isMilestoneMode || descriptionOnly()) return;
        const { useTM, myself, accessToken, landing, markNotesLoaded } = latestRef.current;
        let cancelled = false;
        // The first answer of an open lands together with the other side
        // loaders (see taskOpenLanding.ts); a refresh (`taskNoteMeta`) joins
        // nothing and writes at once.
        const ticket = useTM.currentPreviewTask?.project
            ? landing.join(Number(useTM.currentPreviewTask.id), "notes")
            : null;
        (async () => {
            if (ticket && useTM.currentPreviewTask?.project) {
                const noteTaskId = Number(useTM.currentPreviewTask.id);
                const answer: TaskNoteProps[] | undefined = await loadTaskNotes(
                    myself,
                    Number(useTM.currentPreviewTask.project.projectId),
                    noteTaskId,
                    accessToken
                );
                const loadedTaskNotes = answer ?? [];
                ticket.land(() => {
                    // A refresh that failed leaves the copy drawn from this device.
                    if (cancelled || (!answer && cachedTaskViewOf(noteTaskId)?.notes)) return;
                    const notes = loadedTaskNotes ?? [];
                    setTaskNotes(notes);
                    markNotesLoaded(notes.length);
                });
            } else {
                if (cancelled) return;
                setTaskNotes([]);
                markNotesLoaded(0);
            }
        })();
        return () => {
            cancelled = true;
            ticket?.cancel();
        };
        // Keyed on the id it reads: back from a milestone to the same task, the
        // working copy's id never changed and the notes stayed empty.
    }, [useTM.currentPreviewTask?.id, useNM.taskNoteMeta, isMilestoneMode, latestRef]);

    // Pull this task's dependency edges (blocking / blocked-by) on
    // open. TaskMainBlock reads from `useTM.taskDependencies` so no
    // prop plumbing is needed — just trigger the fetch.
    useEffect(() => {
        // The milestone preview loads its backing task's edges itself.
        if (isMilestoneMode || descriptionOnly()) return;
        const { useTM, landing } = latestRef.current;
        const id = Number(useTM.currentPreviewTask?.id);
        if (!Number.isFinite(id) || id <= 0) return;
        // Lands together with the other side loaders (see taskOpenLanding.ts).
        void useTM.loadTaskDependenciesFor(id, landing.join(id, "dependencies").land);
    }, [taskEditState.currentTaskId, isMilestoneMode, latestRef]);

    // Task comments are hoisted into `useTM` (shared with the chat
    // thread's new "Comments" tab so both views read the same list).
    // We keep the load effect here because TaskPreview is the path
    // through which a regular task's comments get refreshed — when
    // the chat thread is open standalone (no preview pane), the
    // ThreadCommentsView component runs its own load.
    //
    // Refetches are keyed off `genos:task-touched` events scoped to
    // the OPEN task (see taskEvents.ts) rather than the global
    // `isTaskUpdated` / `isTaskCommentUpdated` flags. The flags flip
    // for any task event in the team and on every mirror-loop cycle,
    // which re-fired these effects for unrelated tasks — the
    // `/task/activity/` + `/task/comment/` request storm.
    const [commentRefreshNonce, setCommentRefreshNonce] = useState(0);
    const [activityRefreshNonce, setActivityRefreshNonce] = useState(0);
    useEffect(() => {
        const openTaskId = Number(useTM.currentPreviewTask?.id);
        if (!Number.isFinite(openTaskId) || openTaskId <= 0) return;
        return onTaskTouched(({ taskId, kind }) => {
            if (taskId !== openTaskId) return;
            if (kind === "comment") {
                // A comment also writes an activity row (comment_added),
                // so the Activity feed refreshes alongside the list.
                setCommentRefreshNonce((n) => n + 1);
                setActivityRefreshNonce((n) => n + 1);
            } else if (kind === "update") {
                setActivityRefreshNonce((n) => n + 1);
            }
        });
    }, [taskEditState.currentTaskId, useTM.currentPreviewTask?.id]);
    // The connection came back (or the tab was left for a while): a comment
    // announced meanwhile was missed, so ask again (MIP-1349).
    useEffect(
        () =>
            onCommentsResync(() => {
                setCommentRefreshNonce((n) => n + 1);
                setActivityRefreshNonce((n) => n + 1);
            }),
        []
    );
    const taskComments = useTM.taskComments;
    const setTaskComments = useTM.setTaskComments;
    const previewTaskId = Number(useTM.currentPreviewTask?.id);
    const hasPreviewTaskId = Number.isFinite(previewTaskId) && previewTaskId > 0;
    // The user is looking at this task: Recents lists it first (MIP-1063). A
    // milestone is recorded by its own preview below, which knows its backing task.
    useRecordTaskOpen(!isMilestoneMode && hasPreviewTaskId ? previewTaskId : null);
    // A new open begins when the requested task's object arrives. Armed in a
    // layout effect: those run before every passive effect of the commit, so
    // before any loader below (or in a child block) joins. Never armed in
    // milestone mode: the milestone preview owns its loaders.
    useLayoutEffect(() => {
        landing.arm(!isMilestoneMode && hasPreviewTaskId ? previewTaskId : null);
    }, [landing, previewTaskId, hasPreviewTaskId, isMilestoneMode]);
    useEffect(() => {
        // The milestone preview owns the shared `taskComments` slot while
        // it's up — don't fight it. Leaving milestone mode flips this dep
        // back to false, which is what re-runs the load and replaces the
        // milestone's comments with this task's own.
        if (isMilestoneMode || descriptionOnly()) return;
        if (!Number.isFinite(previewTaskId) || previewTaskId <= 0) {
            setTaskComments([]);
            markCommentsLoaded(0);
            return;
        }
        // Cancelled-flag guard: stale comment loads must not clobber
        // the freshly-selected task's data when clicks outrun fetches. It is
        // checked again when the write runs: a write may wait for the rest of
        // the open (see taskOpenLanding.ts).
        let cancelled = false;
        const ticket = landing.join(previewTaskId, "comments");
        (async () => {
            const answer: TaskCommentProps[] | undefined = await loadTaskComments(
                myself,
                previewTaskId,
                accessToken
            );
            const loadedTaskComments = answer ?? [];
            ticket.land(() => {
                if (cancelled || (!answer && cachedTaskViewOf(previewTaskId)?.comments)) return;
                const comments = loadedTaskComments ?? [];
                setTaskComments(comments);
                markCommentsLoaded(comments.length);
            });
        })();
        return () => {
            cancelled = true;
            ticket.cancel();
        };
        // Keyed on the id it actually READS. It used to key on
        // `taskEditState.currentTaskId` — a copy that lags behind and, on
        // the milestone round-trip, never changed at all.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [commentRefreshNonce, previewTaskId, isMilestoneMode]);

    // Get Task Activities. The fetch lives here (rather than inside
    // `TaskActivityFeed`) so the data survives Activity tab unmounts.
    // JoyUI's TabPanel unmounts hidden children by default, so loading
    // inside the feed caused a re-fetch + brief loading flash on every
    // visit to the Activity tab — visually indistinguishable from the
    // preview "refreshing". Hoisting matches the existing pattern for
    // `taskComments` / `taskNotes` and makes Activity tab switching
    // feel as snappy as the others.
    //
    // Refetch triggers:
    //   - `previewTaskId` changes (different task selected)
    //   - activityRefreshNonce bumps (a `genos:task-touched` event
    //     matched the open task — comment posted or task saved)
    //
    // Keyed on the id it READS, same as the comment loader above. These
    // rows live in local state so they can't leak across previews the way
    // the shared `taskComments` slot did — but the mismatched dep was the
    // identical trap, and would become a leak the moment anyone hoists
    // `taskActivities` into `useTM`.
    const [taskActivities, setTaskActivities] = useState<TaskActivityProps[]>([]);
    const [isLoadingTaskActivities, setIsLoadingTaskActivities] = useState(false);
    // The last load failed (MIP-1276); the feed offers Retry instead of "No activity".
    const [taskActivitiesFailed, setTaskActivitiesFailed] = useState(false);
    useEffect(() => {
        if (descriptionOnly()) return;
        if (!Number.isFinite(previewTaskId) || previewTaskId <= 0) {
            setTaskActivities([]);
            setTaskActivitiesFailed(false);
            return;
        }
        let cancelled = false;
        const ticket = landing.join(previewTaskId, "activity");
        (async () => {
            setIsLoadingTaskActivities(true);
            const rows = await loadTaskActivities(myself, previewTaskId, accessToken);
            ticket.land(() => {
                if (cancelled) return;
                if (rows === null && cachedTaskViewOf(previewTaskId)?.activities) {
                    setIsLoadingTaskActivities(false);
                    return;
                }
                // A failure empties the list: the rows on screen may belong to the
                // task opened before this one, and the feed shows Retry for empty.
                setTaskActivities(rows ?? []);
                setTaskActivitiesFailed(rows === null);
                setIsLoadingTaskActivities(false);
            });
        })();
        return () => {
            cancelled = true;
            ticket.cancel();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [previewTaskId, activityRefreshNonce]);

    // Every block of the preview has started its loads for this task once the
    // working copy has caught up with the requested one (a commit's child
    // effects run before this one). From here the writes of the open run as
    // soon as nothing is outstanding. See taskOpenLanding.ts.
    useEffect(() => {
        if (
            !isMilestoneMode &&
            hasPreviewTaskId &&
            Number(taskEditState.currentTaskId) === previewTaskId
        ) {
            landing.seal(previewTaskId);
        }
    }, [landing, previewTaskId, hasPreviewTaskId, isMilestoneMode, taskEditState.currentTaskId]);

    // When the two lists below were asked for: a milestone preview that takes
    // over right away does not ask again.
    const [listsAskedAt] = useState(() => Date.now());

    // Get team members
    const [isOpenTeamMembersList, setIsOpenTeamMembersList] = useState(false);
    useEffect(() => {
        const { myself, accessToken, useTEM } = latestRef.current;
        updateTeamMembersOptions({
            myself: myself,
            accessToken: accessToken,
            setTeamMembers: useTEM.setTeamMembers,
        });
    }, [isOpenTeamMembersList, latestRef]);

    // Get team projects
    const [isOpenProjectList, setIsOpenProjectList] = useState(false);
    useEffect(() => {
        if (descriptionOnly()) return;
        const { myself, accessToken, usePM } = latestRef.current;
        updateProjectOptions({
            myself: myself,
            accessToken: accessToken,
            setTeamProjects: usePM.setTeamProjects,
        });
    }, [isOpenProjectList, latestRef]);

    // Get Project tags
    const [projectTags, setProjectTags] = useState<TagListProps[]>([]);
    const [isOpenTagList, setIsOpenTagList] = useState(false);
    useEffect(() => {
        if (descriptionOnly()) return;
        const { myself, accessToken, taskEditState } = latestRef.current;
        if (taskEditState.tmpCurrentTaskContent?.project) {
            updateTagOptions({
                myself: myself,
                accessToken: accessToken,
                projectId: taskEditState.tmpCurrentTaskContent.project.projectId,
                setProjectTags: setProjectTags,
            });
        }
    }, [isOpenTagList, latestRef]);

    // Scroll management — `taskCommentLines` is hoisted via `useTM`
    // (same rationale as `taskComments`) so the chat-thread editor
    // and the task-preview editor agree on line count without an
    // extra prop bridge.
    const taskCommentLines = useTM.taskCommentLines;
    const setTaskCommentLines = useTM.setTaskCommentLines;
    const sheetRef = useRef<HTMLDivElement | null>(null);

    // For the timing recorder: the clicked task is on screen (MIP-3000).
    useMarkTaskDrawn(
        isMilestoneMode ? null : useTM.currentPreviewTaskId,
        taskEditState.tmpCurrentTaskContent?.id,
        sheetRef
    );

    // Scroll to top when the task preview is initially opened
    useEffect(() => {
        setTimeout(() => {
            const sheet = sheetRef.current;
            if (sheet) {
                sheet.scrollTop = 0;
            }
        }, 100);
    }, []);

    // Scroll to top when another task is opened
    useEffect(() => {
        setTimeout(() => {
            const sheet = sheetRef.current;
            if (sheet) {
                sheet.scrollTop = 0;
            }
        }, 100);
    }, [useTM.currentPreviewTaskId]);

    // NOTE: two earlier effects that scrolled `sheetRef` to its bottom
    // (on every `taskCommentLines` change and on every `tabIndex`
    // change) were removed. They forced the outer task-preview sheet to
    // jump to its bottom on every newline while composing a multi-line
    // comment AND on any tab-index state cascade (e.g. the post-send
    // refetch path through `setTabIndexBasedOnContent`), which produced
    // the "page moves a lot" feel users reported on send. The Virtuoso
    // list now uses `followOutput="auto"` to handle its own
    // scroll-to-newest, so we don't need a parallel outer-sheet scroll.

    // Milestone preview takes over when `isMilestoneMode` is true (see the
    // computation near the top of this component). We bail out early so the
    // task-edit machinery below doesn't try to load a task that doesn't
    // exist in milestone mode. The milestone branch reuses TaskMainBlock +
    // TaskBodyBlock so the visual language matches a regular task; only the
    // persistence layer differs (it routes through
    // `useSM.updateExistingMilestone` instead of the task-update pipeline).
    if (isMilestoneMode) {
        const milestoneId =
            useTM.currentPreviewKind === "milestone" && useTM.currentPreviewMilestoneId !== -1
                ? useTM.currentPreviewMilestoneId
                : (reroutedMilestoneId as number);
        return (
            <MilestonePreviewInner
                // One instance per milestone: the unsaved description, its flags and its save
                // timer must never carry over to the next one (MIP-2443).
                key={milestoneId}
                hostZIndex={hostZIndex}
                listsAskedAt={listsAskedAt}
                milestoneId={milestoneId}
                myself={myself}
                setMyself={setMyself}
                socket={socket}
                useCM={useCM}
                useNM={useNM}
                usePM={usePM}
                useSM={useSM}
                useTEM={useTEM}
                useTM={useTM}
                useUISM={useUISM}
            />
        );
    }

    // `guardStaleTaskId` / `holdSwitchWithLoader`: treat a working-copy /
    // requested-id mismatch as "still loading" so we never render the
    // previously-loaded (stale) task under the new selection. The switch
    // effect (Effect ~341) syncs `tmpCurrentTaskContent` to the incoming task
    // once `loadTask` lands, closing the window — within a frame on an IDB
    // cache hit, 1-2 s cold. Hosts that set neither flag render off the
    // working copy alone (unchanged). See `getTaskPreviewPaneState`.
    const paneState = getTaskPreviewPaneState({
        workingCopyId: taskEditState.tmpCurrentTaskContent?.id,
        requestedId: useTM.currentPreviewTaskId,
        guard: !!guardStaleTaskId || !!holdSwitchWithLoader,
        // Also where a copy was just let go of above, so that host says why too.
        releaseOnLoadFailure:
            !!holdSwitchWithLoader ||
            (!taskEditState.tmpCurrentTaskContent?.id && letGoOf === useTM.currentPreviewTaskId),
        loadFailedTaskId: useTM.previewLoadFailedTaskId,
    });

    const failedView = (
        <TaskLinkUnavailableHost
            teamProjects={usePM.teamProjects}
            useTM={useTM}
            onJoinProject={onJoinProject}
        />
    );

    const renderDescription = () => (
        <Box
            data-preview-part="description"
            sx={{
                p: 2,
                borderRadius: "12px",
                background: isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)",
                border: "1px solid",
                borderColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)",
                minHeight: 150,
            }}
        >
            <TaskBodyBlock
                key={`TaskBodyBlock-${taskEditState.tmpCurrentTaskContent.id}`}
                body={taskEditState.body}
                flushRef={bodyFlushRef}
                myself={myself}
                projectId={taskEditState.tmpCurrentTaskContent.project?.projectId}
                setBody={handleEditorBodySync}
                setMyself={setMyself}
                setTaskBodyEdited={taskEditState.setTaskBodyEdited}
                setTaskBodySaved={taskEditState.setTaskBodySaved}
                socket={socket}
                // Non-empty: this view only renders when the pane state has a working copy.
                taskId={taskEditState.tmpCurrentTaskContent.id as number}
                useCM={useCM}
                useTEM={useTEM}
                useUISM={useUISM}
                onThinChange={handleThinChange}
            />
        </Box>
    );

    return (
        <TaskPreviewSwitchGate
            failedView={failedView}
            holdOutgoing={!!holdSwitchWithLoader}
            isDark={isDark}
            loadingLabel={t.tasks.preview.loadingTask}
            state={paneState}
            // Chat swaps the editor for its loader: what it had not synced would go with it.
            onTaskViewRemoved={flushBody}
        >
            {() => (
                <TaskPreviewLayout
                    ref={sheetRef}
                    isDark={isDark}
                    accent={
                        <Box
                            sx={{
                                position: "absolute",
                                top: 0,
                                left: 0,
                                right: 0,
                                height: "3px",
                                background: isDark
                                    ? "linear-gradient(90deg, var(--gp-brand-800) 0%, var(--gp-brand-700) 50%, var(--gp-brand-600) 100%)"
                                    : "linear-gradient(90deg, var(--gp-brandalt-400) 0%, var(--gp-brandalt-500) 50%, var(--gp-brand-400) 100%)",
                                borderRadius: "16px 16px 0 0",
                                opacity: 0.8,
                            }}
                        />
                    }
                    header={
                        <>
                            <TaskTitleBlock
                                hostZIndex={hostZIndex}
                                isMilestone={previewTaskKind === "milestone"}
                                isPreviewMode={true}
                                isSubTask={previewTaskKind === "subtask"}
                                myself={myself}
                                setTaskClosed={setTaskClosed}
                                setTaskContent={taskEditState.setTmpCurrentTaskContent}
                                setTaskStatusUpdated={taskEditState.setTaskStatusUpdated}
                                setTaskTitle={taskEditState.setTaskTitle}
                                setTaskUpdated={taskEditState.setTaskUpdated}
                                taskContent={taskEditState.tmpCurrentTaskContent}
                                taskTitle={taskEditState.taskTitle}
                                useCM={useCM}
                                useNM={useNM}
                                usePM={usePM}
                                useSM={useSM}
                                useTM={useTM}
                                useUISM={useUISM}
                                onDeleteTask={handleDeleteTask}
                            />
                            {previewTaskKind !== "milestone" && (
                                <TaskBodyNudge
                                    storedBody={taskEditState.body}
                                    taskId={taskEditState.tmpCurrentTaskContent.id as number}
                                    userId={myself.userId}
                                    editorThin={
                                        editorThin?.taskId === shownTaskId
                                            ? (editorThin?.thin ?? null)
                                            : null
                                    }
                                    eligible={canStillBeStarted(
                                        taskEditState.tmpCurrentTaskContent,
                                        myself.userId
                                    )}
                                />
                            )}
                        </>
                    }
                    mainContent={
                        descriptionOnly() ? (
                            renderDescription()
                        ) : (
                            <>
                                <SectionHeader isDark={isDark}>
                                    {t.tasks.preview.taskDetails}
                                </SectionHeader>
                                <Box
                                    sx={{
                                        p: 2,
                                        borderRadius: "12px",
                                        background: isDark
                                            ? "rgba(255,255,255,0.02)"
                                            : "rgba(0,0,0,0.015)",
                                        border: "1px solid",
                                        borderColor: isDark
                                            ? "rgba(255,255,255,0.04)"
                                            : "rgba(0,0,0,0.04)",
                                    }}
                                >
                                    <TaskMainBlock
                                        assignee={assignee}
                                        hostZIndex={hostZIndex}
                                        isMilestone={previewTaskKind === "milestone"}
                                        isOpenProjectList={isOpenProjectList}
                                        isOpenTagList={isOpenTagList}
                                        isOpenTeamMembersList={isOpenTeamMembersList}
                                        isPreviewMode={true}
                                        isSubTask={previewTaskKind === "subtask"}
                                        myself={myself}
                                        projectTags={projectTags}
                                        reporter={reporter}
                                        setAssignee={setAssignee}
                                        setIsOpenProjectList={setIsOpenProjectList}
                                        setIsOpenTagList={setIsOpenTagList}
                                        setIsOpenTeamMembersList={setIsOpenTeamMembersList}
                                        setMyself={setMyself}
                                        setReporter={setReporter}
                                        setTaskContent={taskEditState.setTmpCurrentTaskContent}
                                        setTaskStatusUpdated={taskEditState.setTaskStatusUpdated}
                                        setTaskUpdated={taskEditState.setTaskUpdated}
                                        socket={socket}
                                        taskContent={taskEditState.tmpCurrentTaskContent}
                                        useCM={useCM}
                                        usePM={usePM}
                                        useSM={useSM}
                                        useTEM={useTEM}
                                        useTM={useTM}
                                        useUISM={useUISM}
                                        onDeleteTask={handleDeleteTask}
                                    />
                                </Box>

                                <SectionDivider isDark={isDark} />

                                <Stack direction="row">
                                    {/* Body Section */}
                                    <SectionHeader isDark={isDark}>
                                        {t.tasks.preview.description}
                                    </SectionHeader>
                                    {/* Custom Bar */}
                                    <TaskCustomBarBlock
                                        taskBodySaved={taskEditState.taskBodySaved}
                                    />
                                </Stack>
                                {renderDescription()}

                                {/* Subtasks Section */}
                                <TaskSubTasksBlock
                                    currentTaskContent={taskEditState.tmpCurrentTaskContent}
                                    hostZIndex={hostZIndex}
                                    leading={<SectionDivider isDark={isDark} />}
                                    myself={myself}
                                    SectionHeader={SectionHeader}
                                    setMyself={setMyself}
                                    socket={socket}
                                    useCM={useCM}
                                    usePM={usePM}
                                    useTEM={useTEM}
                                    useTM={useTM}
                                    useUISM={useUISM}
                                />
                            </>
                        )
                    }
                    tabs={
                        <TaskTabBlock
                            editTargetComment={editTargetComment}
                            hostZIndex={hostZIndex}
                            isInEdit={isInEdit}
                            isLoadingTaskActivities={isLoadingTaskActivities}
                            myself={myself}
                            setEditTargetComment={setEditTargetComment}
                            setIsInEdit={setIsInEdit}
                            setMyself={setMyself}
                            setTabIndex={setTabIndex}
                            setTaskCommentLines={setTaskCommentLines}
                            setTaskComments={setTaskComments}
                            setTaskContent={taskEditState.setTmpCurrentTaskContent}
                            setTaskUpdated={taskEditState.setTaskUpdated}
                            setTodoFromMessageBubble={setTodoFromMessageBubble}
                            socket={socket}
                            tabIndex={tabIndex}
                            taskActivities={taskActivities}
                            taskActivitiesFailed={taskActivitiesFailed}
                            taskCommentLines={taskCommentLines}
                            taskComments={taskComments}
                            taskContent={taskEditState.tmpCurrentTaskContent}
                            taskNotes={taskNotes}
                            tmpCurrentTaskContent={taskEditState.tmpCurrentTaskContent}
                            useCM={useCM}
                            useNM={useNM}
                            useTEM={useTEM}
                            useTM={useTM}
                            useUISM={useUISM}
                            onAttachmentDeleted={handleAttachmentDeleted}
                            onRetryTaskActivities={() => setActivityRefreshNonce((n) => n + 1)}
                        />
                    }
                />
            )}
        </TaskPreviewSwitchGate>
    );
};

/**
 * The task preview. It owns one `OpenLanding` (see taskOpenLanding.ts) and
 * provides it to the blocks below, so the side loaders of an open (comments,
 * activity, notes, dependencies, children, deliveries, the parent task) land
 * in one render pass instead of one each. Blocks rendered anywhere else have
 * no landing and write at once.
 */
export const TaskPreview = (props: TaskPreviewProps) => {
    useDemandProjectExtras(props.useSM);
    const [landing] = useState(createOpenLanding);
    useEffect(() => () => landing.dispose(), [landing]);
    // Read-only is decided from the task's OWN project, not the host's selected one (MIP-1933).
    return (
        <ProjectReadOnlyGate projectId={props.useTM.currentPreviewTask?.project?.projectId}>
            <TaskOpenLandingContext.Provider value={landing}>
                <TaskPreviewBody {...props} landing={landing} />
            </TaskOpenLandingContext.Provider>
        </ProjectReadOnlyGate>
    );
};

/** How long the task preview's member and project lists count as just asked. */
const LISTS_FRESH_MS = 10_000;

type MilestonePreviewInnerProps = {
    listsAskedAt: number;
    milestoneId: number;
    /** See TaskPreviewProps.hostZIndex. */
    hostZIndex?: number;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    usePM: ProjectManagementState;
    useSM: SprintMilestoneManagementState;
    useTM: TaskManagementState;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    useNM: NoteManagementState;
};

// Milestone collaborators ride the payload in the same embedded-user
// shape as assignees; resolve them to UserProps the same way (prefer a
// live team-member hit so avatar/status are populated, else synthesise).
const milestoneCollaboratorsToUserProps = (
    m: Milestone,
    teamMembers: UserProps[]
): UserProps[] => {
    return (m.collaborators ?? [])
        .map<UserProps | null>((c) => {
            if (!c.userId) return null;
            const found = teamMembers.find((u) => String(u.userId) === String(c.userId));
            if (found) return found;
            return {
                userId: String(c.userId),
                userName: c.username || c.email || "",
                userEmail: c.email || "",
                avatarImgPath: c.profileImageUrl || "",
                teamId: "",
                teamName: "",
                tsLastSeen: "",
                tsJoined: "",
            } as unknown as UserProps;
        })
        .filter((u): u is UserProps => u != null);
};

// A title that cannot be edited is drawn as text: a long one wraps instead of being cut.
const READ_ONLY_TITLE_SX = { whiteSpace: "normal", overflowWrap: "anywhere" } as const;

const MilestonePreviewInner = ({
    listsAskedAt,
    milestoneId,
    hostZIndex,
    socket,
    myself,
    setMyself,
    usePM,
    useSM,
    useTM,
    useTEM,
    useCM,
    useUISM,
    useNM,
}: MilestonePreviewInnerProps) => {
    // Re-render when the member rebinds the shortcut printed below (MIP-2413).
    useShortcutsVersion();
    const { accessToken } = useAuth();
    // Milestone -> task (MIP-1042).
    const convert = useConvertTaskMilestone({ accessToken, useTM, useSM });
    // ...which asks first, in the app's own dialog.
    const [openConvertToTask, setOpenConvertToTask] = useState(false);
    const [openDeleteMilestone, setOpenDeleteMilestone] = useState(false);
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const styles = isDark ? TaskHeaderStyles.dark : TaskHeaderStyles.light;
    const { t } = useTranslation(withTasks);
    // "Check thread" — a milestone created from a DM/GM/MDM thread
    // carries the thread linkage on its backing task; open that thread
    // in the UrlLinkModal (same behavior as the task header's button).
    const urlLinkModal = useUrlLinkModal();
    // Per-milestone notification mute. A milestone's comment notifications
    // flow through its BACKING TASK (comments live on it), so the mute
    // target is the backing task id — the same `targetType: "task"` the
    // task header mutes, just resolved from `milestone.taskId`.
    const notifCtx = useNotificationsContext();

    const milestone: Milestone | null = useMemo(() => {
        const projectId = usePM.currentProject?.projectId;
        const fromCurrent = projectId
            ? (useSM.projectMilestones[projectId]?.find((m) => m.milestoneId === milestoneId) ??
              null)
            : null;
        if (fromCurrent) return fromCurrent;
        // Fallback: scan every project bucket. The refreshMilestone
        // effect below upserts under the milestone's OWN project id,
        // which needn't match the host page's currentProject — e.g. a
        // milestone-backing task opened in the UrlLinkModal from a chat
        // page (Spotlight chip, task-note link). Without this the
        // lookup missed forever and the 3s auto-close below killed the
        // preview even though the data had loaded fine.
        for (const bucket of Object.values(useSM.projectMilestones)) {
            const hit = bucket?.find((m) => m.milestoneId === milestoneId);
            if (hit) return hit;
        }
        return null;
    }, [usePM.currentProject?.projectId, useSM.projectMilestones, milestoneId]);

    // The user is looking at this milestone: Recents lists its backing task first
    // (MIP-1063). Only once the milestone has loaded and says which task backs it.
    useRecordTaskOpen(milestone?.taskId ?? null);
    // A milestone's assignee who is not on its project reads it and nothing more: the server
    // takes its writes from the project's members (MIP-3621).
    const outside = useIsOutsideProject(milestone?.projectId, usePM.teamProjects);
    // A reminder on a milestone is for its project's members too.
    const reminder = useTaskReminder(
        myself.userId,
        outside ? null : milestone?.taskId,
        hostZIndex
    );

    // The project this milestone actually belongs to, which needn't be the
    // page's current project — see the fallback scan above. Now that a
    // milestone can be MOVED between projects, this is also what the
    // project picker has to show: seeding it from `currentProject` instead
    // would make the save path's project diff read as a MOVE on any
    // unrelated edit whenever the two disagreed.
    const milestoneProject = useMemo(() => {
        if (milestone?.projectId == null) return usePM.currentProject;
        return (
            usePM.teamProjects.find((p) => p.projectId === milestone.projectId) ??
            usePM.currentProject
        );
    }, [milestone?.projectId, usePM.teamProjects, usePM.currentProject]);

    // Per-status task counts for this milestone, computed from
    // `useTM.allTasks` (the Milestone payload only carries `tasksTotal`
    // / `tasksClosed`, not the per-status breakdown). The chips always add
    // up to the total: a status without a chip of its own falls into
    // "Other" (see countMilestoneTaskStatuses). Excludes the milestone's own
    // backing task row; a task under a Closed ancestor counts as Closed, one
    // under a Deleted ancestor is left out (milestoneTaskStatuses, MIP-1389).
    // MIP-2000: while the project's Closed rows are not loaded, the Closed chip takes the
    // server's count for the milestone.
    const closedRowsHeld = scopeCovers(
        useProjectStatusScope(milestone?.projectId ?? usePM.currentProject?.projectId).loaded,
        ["Closed"]
    );
    const milestoneTaskCounts = useMemo(() => {
        if (!milestone) return null;
        // Its tasks cannot be listed from outside the project: the server's counts alone.
        if (outside) {
            return {
                entries: milestone.tasksClosed
                    ? [{ status: "Closed" as const, count: milestone.tasksClosed }]
                    : [],
                total: milestone.tasksTotal ?? 0,
            };
        }
        const counted = countMilestoneTaskStatuses(
            milestoneTaskStatuses(useTM.allTasks, milestone.milestoneId)
        );
        return closedRowsHeld ? counted : withServerClosedCount(counted, milestone.tasksClosed);
    }, [milestone, useTM.allTasks, closedRowsHeld, outside]);

    // The description the editor opens with; `null` until it has been read. The list leaves it
    // out (MIP-3076), so it usually arrives with the read below. No editor exists before then:
    // an empty one over a description that is still on its way would be typed into and saved
    // in its place. Once read it is only replaced by what the editor holds.
    const [bodyDraft, setBodyDraft] = useState<PartialBlock[] | null>(null);
    const [bodyLoadFailed, setBodyLoadFailed] = useState(false);
    // Live body for the save loop. `bodyDraft` STATE only seeds the editor;
    // the editor's debounced sync writes this ref so a mid-session sync
    // doesn't re-render the whole preview subtree (same pattern as the task
    // branch's `currentBodyRef`).
    const bodyDraftRef = useRef<PartialBlock[]>([]);
    const bodyLoadedRef = useRef(false);
    // What the server holds, as far as this preview knows.
    const storedBodyRef = useRef<PartialBlock[]>([]);
    const hasUnsentWords = () =>
        JSON.stringify(bodyDraftRef.current) !== JSON.stringify(storedBodyRef.current);
    const takeDescription = (description: unknown) => {
        if (description === undefined || bodyLoadedRef.current) return;
        bodyLoadedRef.current = true;
        bodyDraftRef.current = (description as PartialBlock[] | null) ?? [];
        storedBodyRef.current = bodyDraftRef.current;
        setBodyDraft(bodyDraftRef.current);
    };

    // Pull the latest copy from the server when this milestone is
    // first opened so child-task aggregates and assignees are fresh.
    const sprintsRef = useLatestRef(useSM);
    const pullMilestone = async () => {
        if (milestoneId === -1) return;
        setBodyLoadFailed(false);
        const fresh = await sprintsRef.current.refreshMilestone(milestoneId);
        if (fresh) {
            takeDescription(fresh.description);
            // Only over the server's own copy, read just now.
            void repairBodyRef.current(fresh);
        }
        // Nothing came back, and nothing was held either: say so, with a retry.
        if (!bodyLoadedRef.current) setBodyLoadFailed(true);
    };
    // Assigned below, where the save is.
    const repairBodyRef = useRef<(fresh: Milestone) => Promise<void>>(async () => {});
    const pullMilestoneRef = useLatestRef(pullMilestone);
    useEffect(() => {
        void pullMilestoneRef.current();
    }, [milestoneId, pullMilestoneRef]);
    // A copy already held with its description opens the editor at once.
    const heldDescriptionRef = useLatestRef(takeDescription);
    useEffect(() => {
        heldDescriptionRef.current(milestone?.description);
    }, [milestone?.description, heldDescriptionRef]);

    // An old link to a milestone that became a task (MIP-1042) follows the answer
    // to the task it became (or to the milestone it became again).
    useFollowConvertedMilestone(
        milestoneId !== -1 ? useSM.convertedMilestones[milestoneId] : undefined,
        useTM
    );

    // Load the BACKING TASK's dependency edges (MIP-1415). A milestone's edges
    // are stored on its backing task, and the dependency block and the Manage
    // dependencies modal read `useTM.taskDependencies[milestone.taskId]`. The
    // task preview's own loader (TaskPreviewBody) keys on
    // `useTM.currentPreviewTask`, which opening a milestone clears, so in
    // milestone mode nothing ever filled that entry: the edges showed only if
    // something else had loaded them earlier in the session. No `land`: the
    // open-landing batch is armed for the task preview only.
    //
    // Keyed on the backing task id (a number), not on the milestone object:
    // a change in the edges re-pulls the milestone, which hands this component
    // a new `milestone` object with the SAME task id, so this does not run
    // again.
    const backingTaskId = milestone?.taskId ?? null;
    useEffect(() => {
        if (backingTaskId == null || !Number.isFinite(backingTaskId) || backingTaskId <= 0) {
            return;
        }
        if (descriptionOnly()) return;
        void useTM.loadTaskDependenciesFor(backingTaskId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [backingTaskId]);

    // Re-pull the milestone when its BACKING TASK's dependency edges
    // change. A dependency add/remove auto-flips the milestone's status
    // (Blocked ↔ Open) server-side (task_blocking.sync_blocked_status),
    // but this preview reads its own /milestone/ payload — the task table
    // updates via useTM.refreshTaskStatuses, yet this separate path only
    // surfaces the new status on a refetch. Keyed on the edges object,
    // which gets a fresh identity when add/remove reloads it.
    const backingDepsKey =
        milestone?.taskId != null ? useTM.taskDependencies[milestone.taskId] : undefined;
    // The first arrival of the edges is not a change: the open above has just
    // pulled the milestone.
    const seenDepsRef = useRef(backingDepsKey);
    useEffect(() => {
        const seen = seenDepsRef.current;
        seenDepsRef.current = backingDepsKey;
        if (seen === undefined || seen === backingDepsKey) return;
        if (milestoneId !== -1) {
            useSM.refreshMilestone(milestoneId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [backingDepsKey]);

    // The milestone's backing task carries comments / notes /
    // attachments / body. We hold a fresh copy in local state because
    // those tabs need a `TaskProps` (with attachments expanded) which
    // the lightweight `Milestone` shape doesn't carry.
    const [backingTask, setBackingTask] = useState<TaskProps | null>(null);

    const backingAskedRef = useRef<number | null>(null);

    // Read by the loaders below, which must not run again when one of these is renewed.
    const loadWithRef = useLatestRef({ myself, accessToken, useTM, useTEM, usePM });

    // Load the backing task whenever the milestone (or its taskId)
    // changes so attachments + tags + assignee info are accurate.
    useEffect(() => {
        const taskId = milestone?.taskId;
        const projectId = milestone?.projectId;
        if (taskId == null || projectId == null) {
            setBackingTask(null);
            return;
        }
        const { myself, accessToken } = loadWithRef.current;
        let cancelled = false;
        (async () => {
            // The first load of this backing task asks the server: a cached copy cannot be
            // trusted for files, because a milestone's updated time does not move when one is
            // added (MIP-2752). Later reloads may use the cache, which that load refreshed.
            // Not shown from the cache first: a late answer could undo a file removed or added
            // here in the meantime.
            const first = backingAskedRef.current !== taskId;
            let loaded: TaskProps[] = await loadSpecificTask(
                myself,
                projectId,
                taskId,
                accessToken,
                { forceRefresh: first }
            );
            // Offline: the cached copy is better than none.
            if (first && !loaded.length) {
                loaded = await loadSpecificTask(myself, projectId, taskId, accessToken);
            } else if (loaded.length) {
                backingAskedRef.current = taskId;
            }
            if (!cancelled && loaded.length) {
                setBackingTask(loaded[0]);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [milestone?.taskId, milestone?.projectId, milestone?.tsUpdatedAt, loadWithRef]);

    // Edit state. We mirror the milestone fields locally and persist on
    // change events (debounced for body, immediate for everything else).
    // Title adopts external renames (e.g. inline from the task table) while
    // no local edit is pending — see the hook for why it can't just re-seed.
    const { titleDraft, setTitleDraft, markTitleSaved } = useAdoptableTitleDraft(
        milestoneId,
        milestone?.title
    );
    // Assigned below, where the save is. See `saveMilestoneNow`.
    const saveSoonRef = useRef<() => void>(() => {});
    const handleMilestoneBodySync = useCallback((next: PartialBlock[]) => {
        bodyDraftRef.current = next;
        // The phone app may destroy its screen at any moment: do not wait for the timer.
        if (inWebPart()) saveSoonRef.current();
    }, []);
    const [bodyEdited, setBodyEdited] = useState(false);
    const [bodySaved, setBodySaved] = useState(false);

    // Deferred App-root sync for body autosaves. Persisting every 3s while
    // edited is unchanged (durability), but the state writes each save used
    // to make — the milestone-list upsert (which feeds this preview's own
    // `milestone` memo, so it also rebuilt the whole preview subtree via
    // the tsUpdatedAt-keyed effect), the currentMilestone mirror, and the
    // allTasks row bump ("Updated" column) — now land ONCE, on the first
    // idle tick after the last save (or on switch/unmount), instead of
    // re-rendering the App while the user is still typing. The pending
    // payload is the latest server response, so a late flush syncs exactly
    // what was persisted. `syncMilestoneToAllTasks` is declared further
    // down; the flush closure only reads it at call time, post-render.
    const pendingMilestoneSyncRef = useRef<Milestone | null>(null);
    const flushPendingMilestoneSync = () => {
        const pending = pendingMilestoneSyncRef.current;
        if (!pending) return;
        pendingMilestoneSyncRef.current = null;
        useSM.applyMilestoneToState(pending);
        syncMilestoneToAllTasks(pending);
    };
    const flushPendingMilestoneSyncRef = useRef(flushPendingMilestoneSync);
    flushPendingMilestoneSyncRef.current = flushPendingMilestoneSync;
    // Unmount-only flush (the interval effect's own cleanup re-runs on
    // every `bodyEdited` flip, so it can't host this without re-creating
    // the per-save sync this defers).
    useEffect(() => () => flushPendingMilestoneSyncRef.current(), []);
    const [taskContentLike, setTaskContentLike] = useState<TaskProps>(() =>
        milestoneToTaskProps(milestone ?? ({} as Milestone), milestoneProject)
    );
    // Opens the React Flow task-graph modal anchored on this milestone.
    const [openTaskDiagram, setOpenTaskDiagram] = useState(false);
    // Single-assignee state mirrors the normal-task UX. Milestones
    // still use the multi-assignee API under the hood, but the picker
    // is restricted to a single user for parity with regular tasks.
    // Starts unassigned (`null`) so a freshly-opened milestone preview
    // doesn't briefly show "myself" as the assignee before the actual
    // milestone data resolves; the assignee sync effect below populates
    // it from the loaded milestone.
    const [assignee, setAssignee] = useState<UserProps | null>(null);
    // Reporter follows the same lookup pattern as assignee but resolves
    // from the milestone's FK reporter (single user, like normal tasks).
    const [reporter, setReporter] = useState<UserProps | null>(null);
    const [uploadedFiles, setUploadedFiles] = useState<TaskProps["attachments"]>([]);

    // Same one-shot tab-index init the regular-task branch uses, keyed
    // off the milestone's backing taskId so opening / re-opening a
    // milestone initializes once and subsequent comment / note /
    // attachment edits don't relocate the user's tab.
    const { tabIndex, setTabIndex, markCommentsLoaded, markNotesLoaded, reportFileCount } =
        useInitialTabIndex(milestone?.taskId);

    // The body draft is not reset here: this preview is mounted once per milestone, and
    // `takeDescription` seeds it once.
    //
    // The title is NOT reset here either: it is the one draft an external edit can
    // legitimately move (the task table renames milestones inline), so
    // `useAdoptableTitleDraft` owns both its identity reset and its adoption
    // of external renames. It applies the same unsaved-edit guard.
    const bodyResetRef = useLatestRef({ milestone });
    useEffect(() => {
        const { milestone } = bodyResetRef.current;
        if (!milestone) return;
        // Land any deferred sync still pending for the PREVIOUS milestone
        // before this one takes over the draft state (the pending payload
        // carries its own ids, so flushing here is always safe).
        flushPendingMilestoneSyncRef.current();
    }, [milestone?.milestoneId, bodyResetRef]);

    // Sync the derived UI state (assignee / reporter / task-shaped
    // mirror used by the shared sub-blocks, plus attachments + tab
    // index) whenever the milestone refreshes, the team roster
    // updates, or the backing task finishes loading. These slots are
    // not driven by a free-text input, so re-running here is safe and
    // is in fact required so external changes propagate into the
    // preview.
    //
    // Roster changes are keyed on the fields this sync actually reads
    // (membership, name, avatar) rather than the `teamMembers` array
    // identity: the 60s team poll and socket presence updates replace
    // the array every time, and each re-run built a fresh
    // `taskContentLike` object — re-rendering the whole preview
    // subtree and re-firing every effect keyed on it.
    const teamMembersSyncKey = useMemo(
        () =>
            useTEM.teamMembers
                .map((u) => `${u.userId}:${u.userName}:${u.avatarImgPath}`)
                .join("|"),
        [useTEM.teamMembers]
    );
    const syncRef = useLatestRef({ milestone, milestoneProject, teamMembers: useTEM.teamMembers });
    useEffect(() => {
        const { milestone, milestoneProject, teamMembers } = syncRef.current;
        if (!milestone) return;
        const firstAssignee = milestoneFirstAssignee(milestone, teamMembers);
        setAssignee(firstAssignee);
        const resolvedReporter = milestoneReporterToUserProps(milestone, teamMembers);
        setReporter(resolvedReporter);
        setTaskContentLike(
            milestoneToTaskProps(
                // A row from the list has no description: use the one the editor holds.
                milestone.description === undefined
                    ? { ...milestone, description: bodyDraftRef.current }
                    : milestone,
                milestoneProject,
                backingTask?.attachments ?? [],
                firstAssignee,
                resolvedReporter,
                milestoneCollaboratorsToUserProps(milestone, teamMembers)
            )
        );
        setUploadedFiles(backingTask?.attachments ?? []);
    }, [
        milestone?.milestoneId,
        milestone?.tsUpdatedAt,
        // A project move changes which project the picker must show, and
        // `tsUpdatedAt` alone wouldn't re-seed it if the resolved project
        // arrived (team projects finished loading) after the milestone did.
        milestoneProject?.projectId,
        teamMembersSyncKey,
        backingTask?.id,
        backingTask?.attachments,
        bodyDraft,
        syncRef,
    ]);

    // Comments + notes for the backing task (not the milestone id).
    // Comments are read from `useTM` (shared shape with the chat
    // thread's Comments tab) but the load effect lives below — the
    // milestone preview keys off `milestone.taskId` directly because
    // `currentPreviewTask` is undefined in milestone mode.
    //
    // Refetches key off `genos:task-touched` events scoped to the
    // backing task — same rationale as the regular-mode subscription
    // (see the sibling comment in `TaskPreview`).
    const [commentRefreshNonce, setCommentRefreshNonce] = useState(0);
    const [activityRefreshNonce, setActivityRefreshNonce] = useState(0);
    useEffect(() => {
        const backingTaskId = milestone?.taskId;
        if (backingTaskId == null) return;
        return onTaskTouched(({ taskId, kind }) => {
            if (taskId !== backingTaskId) return;
            if (kind === "comment") {
                setCommentRefreshNonce((n) => n + 1);
                setActivityRefreshNonce((n) => n + 1);
            } else if (kind === "update") {
                setActivityRefreshNonce((n) => n + 1);
            }
        });
    }, [milestone?.taskId]);
    useEffect(
        () =>
            onCommentsResync(() => {
                setCommentRefreshNonce((n) => n + 1);
                setActivityRefreshNonce((n) => n + 1);
            }),
        []
    );
    const taskComments = useTM.taskComments;
    const setTaskComments = useTM.setTaskComments;
    const [taskNotes, setTaskNotes] = useState<TaskNoteProps[]>([]);
    const taskCommentLines = useTM.taskCommentLines;
    const setTaskCommentLines = useTM.setTaskCommentLines;
    const [isInEdit, setIsInEdit] = useState(false);
    const [editTargetComment, setEditTargetComment] = useState<TaskCommentProps>();

    const marksRef = useLatestRef({ markCommentsLoaded, markNotesLoaded });

    useEffect(() => {
        const { myself, accessToken, useTM } = loadWithRef.current;
        const { setTaskComments } = useTM;
        const { markCommentsLoaded } = marksRef.current;
        const taskId = milestone?.taskId;
        if (descriptionOnly()) return;
        if (taskId == null) {
            setTaskComments([]);
            markCommentsLoaded(0);
            return;
        }
        // Cancelled-flag guard, mirroring the task preview's loader.
        // `taskComments` is a SHARED slot: without this, navigating away
        // mid-flight let this milestone's load land AFTER the task preview
        // had already loaded the child task's comments, overwriting them —
        // the timing-dependent half of the "milestone comments show up
        // under the task" bug (the half that made it intermittent).
        let cancelled = false;
        (async () => {
            const loaded = await loadTaskComments(myself, taskId, accessToken);
            if (cancelled) return;
            const comments = loaded ?? [];
            setTaskComments(comments);
            markCommentsLoaded(comments.length);
        })();
        return () => {
            cancelled = true;
        };
    }, [milestone?.taskId, commentRefreshNonce, loadWithRef, marksRef]);

    useEffect(() => {
        const { myself, accessToken } = loadWithRef.current;
        const { markNotesLoaded } = marksRef.current;
        const taskId = milestone?.taskId;
        const projectId = milestone?.projectId;
        if (descriptionOnly()) return;
        if (taskId == null || projectId == null) {
            setTaskNotes([]);
            markNotesLoaded(0);
            return;
        }
        (async () => {
            const loaded = await loadTaskNotes(myself, projectId, taskId, accessToken);
            const notes = loaded ?? [];
            setTaskNotes(notes);
            markNotesLoaded(notes.length);
        })();
    }, [milestone?.taskId, milestone?.projectId, useNM.taskNoteMeta, loadWithRef, marksRef]);

    useEffect(() => {
        reportFileCount((uploadedFiles ?? []).length);
    }, [uploadedFiles, reportFileCount]);

    // Mirror the regular-task hoist for activities so milestone previews
    // get the same snappy Activity-tab switching (see comment above the
    // sibling effect in `TaskPreview`).
    const [taskActivities, setTaskActivities] = useState<TaskActivityProps[]>([]);
    const [isLoadingTaskActivities, setIsLoadingTaskActivities] = useState(false);
    const [taskActivitiesFailed, setTaskActivitiesFailed] = useState(false);
    useEffect(() => {
        const taskId = milestone?.taskId;
        if (descriptionOnly()) return;
        if (taskId == null) {
            setTaskActivities([]);
            setTaskActivitiesFailed(false);
            return;
        }
        let cancelled = false;
        (async () => {
            setIsLoadingTaskActivities(true);
            const { myself, accessToken } = loadWithRef.current;
            const rows = await loadTaskActivities(myself, taskId, accessToken);
            if (cancelled) return;
            setTaskActivities(rows ?? []);
            setTaskActivitiesFailed(rows === null);
            setIsLoadingTaskActivities(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [milestone?.taskId, activityRefreshNonce, loadWithRef]);

    // Single-callback replacement for the older two-flag deletion
    // pattern (`isAttachmentDeleted` / `deletedAttachmentId`). Both the
    // persisted list and the milestone's working copy are updated
    // together so there's no observable in-between state.
    const handleAttachmentDeleted = useCallback((attachmentId: number) => {
        setUploadedFiles((prev) => prev.filter((a) => a.attachment_id !== attachmentId));
        setTaskContentLike((prev) => ({
            ...prev,
            attachments: (prev.attachments ?? []).filter((a) => a.attachment_id !== attachmentId),
        }));
    }, []);

    // Project tags / autocomplete options follow the same loading
    // pattern as TaskPreview so the row dropdowns render correctly.
    const [projectTags, setProjectTags] = useState<TagListProps[]>(() =>
        rememberedProjectTags(myself.teamId, taskContentLike?.project?.projectId)
    );
    const [isOpenTeamMembersList, setIsOpenTeamMembersList] = useState(false);
    const [isOpenProjectList, setIsOpenProjectList] = useState(false);
    const [isOpenTagList, setIsOpenTagList] = useState(false);
    // This preview is mounted again for every milestone, so mounting must not ask for lists
    // the app already holds, or that the task preview around it asked for just now. Opening
    // a list always asks.
    const justAskedRef = useRef(Date.now() - listsAskedAt < LISTS_FRESH_MS);
    const skipMembersRef = useRef(justAskedRef.current || useTEM.teamMembers.length > 0);
    const skipProjectsRef = useRef(justAskedRef.current || usePM.teamProjects.length > 0);
    const skipTagsRef = useRef(projectTags.length > 0);
    const membersListUsedRef = useRef(false);
    const projectListUsedRef = useRef(false);
    const tagListUsedRef = useRef(false);
    const taskContentRef = useLatestRef(taskContentLike);
    useEffect(() => {
        if (skipMembersRef.current && !isOpenTeamMembersList && !membersListUsedRef.current)
            return;
        membersListUsedRef.current = true;
        const { myself, accessToken, useTEM } = loadWithRef.current;
        updateTeamMembersOptions({
            myself,
            accessToken,
            setTeamMembers: useTEM.setTeamMembers,
        });
    }, [isOpenTeamMembersList, loadWithRef]);
    useEffect(() => {
        if (descriptionOnly()) return;
        if (skipProjectsRef.current && !isOpenProjectList && !projectListUsedRef.current) return;
        projectListUsedRef.current = true;
        const { myself, accessToken, usePM } = loadWithRef.current;
        updateProjectOptions({
            myself,
            accessToken,
            setTeamProjects: usePM.setTeamProjects,
        });
    }, [isOpenProjectList, loadWithRef]);
    useEffect(() => {
        if (descriptionOnly()) return;
        if (skipTagsRef.current && !isOpenTagList && !tagListUsedRef.current) return;
        tagListUsedRef.current = true;
        const { myself, accessToken } = loadWithRef.current;
        const taskContentLike = taskContentRef.current;
        if (taskContentLike?.project) {
            updateTagOptions({
                myself,
                accessToken,
                projectId: taskContentLike.project.projectId,
                setProjectTags,
            });
        }
    }, [isOpenTagList, loadWithRef, taskContentRef]);

    // Mirror a freshly-updated milestone onto its backing-task row in
    // `useTM.allTasks` so `DraggableTaskTable` (and anything else
    // reading the table-shaped task list, like the sprint board)
    // re-renders without a full page reload.
    //
    // The table cares about a flattened `TaskTableProps` shape, not
    // the rich `Milestone` shape, so we patch matching fields directly.
    // We always rebuild the row from the server response (rather than
    // diffing per-call-site) so:
    //   - Title saves, body auto-saves and the multi-field
    //     `persistFromTaskContent` path all stay in sync through a
    //     single function.
    //   - Clearing the assignee (`assignees: []`) properly nukes the
    //     row's assignee fields instead of leaving the previous
    //     assignee dangling.
    //   - `tags`/`concatTags` are recomputed together so the tag
    //     column doesn't drift away from the chip list.
    const syncMilestoneToAllTasks = (updated: Milestone) => {
        const backingId = updated.taskId;
        if (backingId == null) return;
        const firstAssignee = updated.assignees?.[0];
        const hasAssignee = firstAssignee?.userId != null;
        const tags = (updated.tags as TagListProps[] | null) ?? [];
        // Match the backend's `concatTags` format ("/tag1/tag2/")
        // exactly so the table's tag-search filter keeps working.
        const concatTags =
            tags.length > 0 ? "/" + tags.map((tg) => tg.tagName).join("/") + "/" : null;
        useTM.setAllTasks((prev) =>
            prev.map((t) =>
                String(t.id) === String(backingId)
                    ? {
                          ...t,
                          title: updated.title ?? t.title,
                          status: updated.status ?? t.status,
                          customStatusId: updated.customStatusId ?? null,
                          priority: updated.priority ?? t.priority,
                          effortLevel: updated.effortLevel ?? t.effortLevel,
                          dueDate: updated.dueDate ?? t.dueDate,
                          tags,
                          concatTags,
                          updatedAt: updated.tsUpdatedAt ?? t.updatedAt,
                          assigneeId: hasAssignee ? String(firstAssignee.userId) : null,
                          assigneeName: hasAssignee
                              ? firstAssignee.username || firstAssignee.email || ""
                              : null,
                          assigneeEmail: hasAssignee ? firstAssignee.email || "" : null,
                          assigneeImgPath: hasAssignee
                              ? firstAssignee.profileImageUrl || ""
                              : null,
                          milestoneId: updated.milestoneId,
                          sprintId: updated.sprintId ?? t.sprintId,
                          customFieldValues: updated.customFieldValues ?? t.customFieldValues,
                      }
                    : t
            )
        );
    };

    // Persist non-body field changes (sprint, due date, tags, ...) by
    // diffing the synthetic taskContentLike against the server-side
    // milestone whenever we get a "taskUpdated" signal. We keep this
    // handler intentionally narrow: only fields that the milestone API
    // accepts are forwarded.
    const persistFromTaskContent = async (next: TaskProps) => {
        if (!milestone) return;
        const projectId = milestone.projectId;

        // Attachments staged in TaskTabBlock arrive here with negative
        // client-side ids. The regular-task save path uploads these in
        // `sendUpdatedSpecificTask`, but milestone metadata is patched
        // through a different endpoint (PATCH /milestone/<id>/) that
        // doesn't accept files — so without this pass, picking files in
        // the Attachments tab silently went nowhere. We route uploads
        // through the milestone's *backing* task id so the persisted row
        // is reachable via the same `/task/attachment/` listing the
        // backing task already uses.
        const backingTaskId = milestone.taskId;
        if (backingTaskId != null) {
            const pending = next.attachments?.filter((a) => a.attachment_id < 0) ?? [];
            if (pending.length > 0) {
                // Snapshot the negative ids we're about to persist so
                // the post-upload merge only strips THESE rows from
                // `taskContentLike` — any new negative ids added during
                // the round-trip survive and ride the next save cycle
                // (see the matching pattern in useSendUpdatedTask).
                const sentNegativeIds = new Set(pending.map((a) => a.attachment_id));
                let uploadedAttachments: TaskProps["attachments"] = [];
                try {
                    const uploaded = await uploadTaskAttachments(
                        backingTaskId,
                        pending,
                        accessToken
                    );
                    uploadedAttachments = uploaded.map(attachmentFromUpload);
                } catch (err) {
                    // Don't block the metadata diff below on an upload
                    // failure — the user's tag / sprint / status edits
                    // are independent of the attachment payload.
                    console.error("Milestone attachment upload failed:", err);
                }
                // ALWAYS strip the sent negative-id rows, even when the
                // upload errored or returned 0 rows. The milestone
                // retrigger effect below watches `taskContentLike.attachments`
                // for any remaining `< 0` ids and re-fires the save —
                // without this prune, a single rejected upload would
                // spin React into a "Maximum update depth exceeded"
                // crash. Losing the in-flight rows on failure is the
                // correct UX (they would have been visible only as
                // pending tiles anyway).
                const merge = (prev: TaskProps["attachments"]) => [
                    ...prev.filter((a) => !sentNegativeIds.has(a.attachment_id)),
                    ...uploadedAttachments,
                ];
                setUploadedFiles((prev) => merge(prev));
                setTaskContentLike((prev) => ({
                    ...prev,
                    attachments: merge(prev.attachments ?? []),
                }));
            }
        }

        if (outside) return;

        const patch: Parameters<typeof useSM.updateExistingMilestone>[0] = {
            milestoneId: milestone.milestoneId,
        };
        if (next.startDate !== undefined && next.startDate !== milestone.startDate) {
            patch.startDate = next.startDate || null;
        }
        if (next.dueDate !== undefined && next.dueDate !== milestone.dueDate) {
            patch.dueDate = next.dueDate || null;
        }
        if (
            (next.priority?.priority ?? null) !== (milestone.priority ?? null) ||
            (next.priority?.code ?? null) !== (milestone.priorityCode ?? null)
        ) {
            patch.priority = next.priority?.priority ?? null;
            patch.priorityCode = next.priority?.code ?? null;
        }
        // Effort level mirrors priority: a string label + its numeric
        // code. Only diff when either side actually changed so the
        // network roundtrip stays minimal.
        if (
            (next.effortLevel?.level ?? null) !== (milestone.effortLevel ?? null) ||
            (next.effortLevel?.code ?? null) !== (milestone.effortLevelCode ?? null)
        ) {
            patch.effortLevel = next.effortLevel?.level || null;
            patch.effortLevelCode =
                next.effortLevel?.code != null && next.effortLevel.code >= 0
                    ? next.effortLevel.code
                    : null;
        }
        // One of the project's statuses picked in the picker (MIP-2493).
        if (
            next.customStatusPick != null &&
            next.customStatusPick !== (milestone.customStatusId ?? null)
        ) {
            patch.customStatusId = next.customStatusPick;
        }
        // Status update from ACTaskStatus picker.
        if ((next.status?.status ?? null) !== (milestone.status ?? null)) {
            patch.status = next.status?.status || undefined;
            patch.statusCode = next.status?.code ?? null;
        }
        if (JSON.stringify(next.tags ?? []) !== JSON.stringify(milestone.tags ?? [])) {
            patch.tags = next.tags ?? [];
        }
        // Links diff: persist `DynamicURLManager` edits the same way
        // tags do. Without this, adding a link in the milestone
        // preview would update local state but the very next
        // server-driven reset (e.g. another field's PATCH bumping
        // `tsUpdatedAt`) would wipe it back to `[]`.
        if (
            JSON.stringify(next.links ?? []) !==
            JSON.stringify(((milestone.links as TaskProps["links"]) ?? []) as unknown[])
        ) {
            patch.links = next.links ?? [];
        }
        // Project move. Unlike a sub-task, a milestone tops its own
        // hierarchy, so it can change project — and the server takes its
        // backing task, every task filed under it, and their sub-trees
        // along, landing them all with no sprint (sprints are per-project).
        // The `teamProjects` membership check means only a value that could
        // have come from the picker is ever treated as a move.
        const nextProjectId = next.project?.projectId;
        const movedFromProjectId =
            nextProjectId != null &&
            nextProjectId !== milestone.projectId &&
            usePM.teamProjects.some((p) => p.projectId === nextProjectId)
                ? milestone.projectId
                : null;
        if (movedFromProjectId != null) {
            patch.projectId = nextProjectId;
        }
        const nextSprintId = (next as unknown as { sprintId?: number | null }).sprintId;
        // A project move already clears the sprint server-side, and the
        // sprint the picker still shows belongs to the project being left.
        if (
            movedFromProjectId == null &&
            nextSprintId !== undefined &&
            nextSprintId !== milestone.sprintId
        ) {
            patch.sprintId = nextSprintId ?? null;
        }
        // Folder (MIP-847). A project move leaves it behind server-side, so it is
        // only diffed when the project stays put.
        const nextFolderId = (next as unknown as { folderId?: number | null }).folderId;
        if (
            movedFromProjectId == null &&
            nextFolderId !== undefined &&
            (nextFolderId ?? null) !== (milestone.folderId ?? null)
        ) {
            patch.folderId = nextFolderId ?? null;
        }
        // Custom-field values (CustomFieldsBlock edits). Only diff when
        // the working copy actually carries a map — undefined means the
        // block never loaded, and PATCHing {} then would wipe stored
        // values on the backing task.
        if (
            next.customFieldValues != null &&
            !customFieldValuesEqual(next.customFieldValues, milestone.customFieldValues ?? {})
        ) {
            patch.customFieldValues = next.customFieldValues;
        }
        // Single-assignee: persist as a single-element list against the
        // milestone's multi-assignee API. An empty list clears it.
        const assigneeChange = milestoneAssigneePatch(next, milestone);
        if (assigneeChange !== undefined) {
            patch.assigneeIds = assigneeChange;
        }
        // Reporter diff (single-user FK on the milestone). Mirrors the
        // assignee diff above so a swap from picker -> server is sent
        // exactly once and only when something actually changed.
        const reporterChange = milestoneReporterPatch(next, milestone);
        if (reporterChange !== undefined) {
            patch.reporterId = reporterChange;
        }
        // Collaborators diff (backing-task M2M exposed on the milestone).
        // Compare id SETS so reordering / identity churn doesn't trigger a
        // spurious PATCH — only send when the membership actually changed.
        const nextCollabIds = (next.collaborators ?? []).map((c) => String(c.userId)).sort();
        const currentCollabIds = (milestone.collaborators ?? [])
            .map((c) => String(c.userId))
            .sort();
        if (JSON.stringify(nextCollabIds) !== JSON.stringify(currentCollabIds)) {
            patch.collaborators = (next.collaborators ?? []).map((c) => c.userId);
        }
        // No actual changes worth a network round-trip.
        if (Object.keys(patch).length <= 1) return;
        // A collaborator who could not open the milestone (MIP-1567; the picker
        // does not offer them, so this is a race with a member being removed)
        // is refused with the whole PATCH. The reason is shown by the service.
        // What is left to do here: take that person off the working copy, so
        // the next save does not send them again and fail too, and send the
        // rest of this patch now. One person is dropped per round, so it ends.
        let updated = null;
        const dropped = new Set<string>();
        for (;;) {
            let refusedId: string | null = null;
            let moveRefused = false;
            updated = await useSM.updateExistingMilestone(patch, projectId, undefined, undefined, {
                refusal: {
                    people: next.collaborators,
                    onCollaboratorRefused: (id) => {
                        refusedId = id.toLowerCase();
                    },
                    onMoveRefused: () => {
                        moveRefused = true;
                    },
                },
            });
            if (updated) break;
            if (moveRefused && patch.projectId !== undefined) {
                // The move was refused whole (an assignee in the moved set is
                // not on the destination): the milestone is where it was. Put
                // the picker back, and the tags it cleared on the way, and
                // send the person's OTHER edits again without the move. The
                // project is gone from the patch, so this cannot repeat.
                const othersLeft = dropRefusedMove(patch);
                setTaskContentLike((prev) => ({
                    ...prev,
                    ...(milestoneProject ? { project: milestoneProject } : {}),
                    tags: (milestone.tags as TagListProps[]) ?? [],
                }));
                if (!othersLeft) break;
                continue;
            }
            if (refusedId == null || dropped.has(refusedId)) break;
            dropped.add(refusedId);
            const stillThere = (c: { userId: string }) =>
                !dropped.has(String(c.userId).toLowerCase());
            setTaskContentLike((prev) => ({
                ...prev,
                collaborators: (prev.collaborators ?? []).filter(stillThere),
            }));
            if (patch.collaborators !== undefined) {
                const kept = (next.collaborators ?? []).filter(stillThere).map((c) => c.userId);
                // Back to what is stored: nothing to send for collaborators.
                if (
                    JSON.stringify([...kept].map(String).sort()) ===
                    JSON.stringify(currentCollabIds)
                ) {
                    delete patch.collaborators;
                } else {
                    patch.collaborators = kept;
                }
            }
            if (Object.keys(patch).length <= 1) break;
        }
        if (updated) {
            // The pick is stored: it must not be sent again.
            if (next.customStatusPick != null) {
                setTaskContentLike((prev) =>
                    prev.customStatusPick === next.customStatusPick
                        ? { ...prev, customStatusPick: undefined }
                        : prev
                );
            }
            syncMilestoneToAllTasks(updated);
            // `patch.projectId` is gone when the move was refused and the rest
            // of the patch was sent without it: nothing moved then.
            if (movedFromProjectId != null && patch.projectId !== undefined) {
                // The move rewrote far more rows than this preview tracks —
                // the backing task, every task in the milestone, all their
                // sub-tasks, and each one's re-minted `<CODE>-<n>`. Re-pull
                // both projects instead of trying to mirror that locally.
                //
                // The move also dropped the collaborators who cannot open
                // their task in the destination (MIP-1587). The milestone's
                // own list comes back pruned in `updated` (and re-seeds this
                // preview); the cached copies of the tasks under it do not,
                // so forget them while the source rows still say which
                // tasks travelled.
                if (updated.taskId != null) {
                    await forgetCachedSubtree(updated.taskId, movedFromProjectId);
                }
                emitTasksBulkChanged(movedFromProjectId);
                emitTasksBulkChanged(updated.projectId);
            }
        }
    };

    // Title save on blur / Enter (InlineTitleEdit hands over the trimmed text).
    const saveTitle = async (next: string) => {
        if (!milestone) return;
        if (next === milestone.title) {
            // Nothing to persist — and the draft already matches the store,
            // so the input is no longer dirty. Let external renames back in.
            markTitleSaved();
            return;
        }
        const updated = await useSM.updateExistingMilestone(
            { milestoneId: milestone.milestoneId, title: next },
            milestone.projectId
        );
        if (updated) {
            // Only now does the store hold what the input shows. Marking it
            // saved on a FAILED update instead would let the next external
            // refresh discard the user's still-unpersisted text.
            markTitleSaved();
            syncMilestoneToAllTasks(updated);
        }
    };

    // One-click status transition triggered by the header buttons
    // ("Start Milestone" / "Complete Milestone"). Mirrors the task-side
    // pattern in `TaskTitleBlock` but routes through the milestone API
    // (`PATCH /api/v2/milestone/<id>/`) so the authoritative milestone
    // record is updated; `syncMilestoneToAllTasks` then mirrors the new
    // status onto the backing task row so the table / sprint board /
    // dashboard re-render without a refresh.
    const handleMilestoneStatusChange = async (newStatus: string, statusId?: number) => {
        if (!milestone) return;
        const meta = statuses.find((s) => s.status === newStatus);
        const statusChanges = milestone.status !== newStatus;
        const rowChanges = statusId != null && statusId !== (milestone.customStatusId ?? null);
        if (!meta || (!statusChanges && !rowChanges)) return;
        // The fields the status picker sends (MIP-2603: one path for both).
        const updated = await useSM.updateExistingMilestone(
            {
                milestoneId: milestone.milestoneId,
                ...(statusChanges && { status: newStatus, statusCode: meta.code }),
                ...(rowChanges && { customStatusId: statusId }),
            },
            milestone.projectId
        );
        if (updated) {
            syncMilestoneToAllTasks(updated);
        }
    };

    // Closes the milestone preview: the header's X, and the delete below.
    const closeMilestonePreview = () => {
        useTM.setIsTaskPreviewVisible(false);
        useTM.setCurrentPreviewKind("task");
        useTM.setCurrentPreviewMilestoneId(-1);
        // Do NOT clear the table's milestone SCOPE here.
        // Clicking a milestone in the sidebar sets both the
        // preview AND the scope; tying the scope's lifetime
        // to the preview meant closing the preview silently
        // reset the filter (most visibly for a past
        // milestone, whose tasks are hidden by default and
        // so vanished). The scope is an explicit filter —
        // cleared via the "Milestone: …" chip in the filter
        // bar, not by closing the preview.
        // The note pane counts: closing a milestone opened from a note must
        // not bring the table back beside (or, in Focus, over) the note.
        if (shouldFallBackToTable(useTM, useNM.isTaskNotePaneVisible)) {
            useTM.setIsTaskTableVisible(true);
        }

        // When the milestone preview was opened from a
        // task note (NoteHeaderActions → onOpenTask
        // flips `useNM.isTaskVisibleInNote=true`), the
        // surrounding `TaskPreviewPanel` is gated by
        // that NM flag rather than by `useTM`. So the
        // `setIsTaskPreviewVisible(false)` above has no
        // visible effect — the panel only unmounts
        // when we also clear the NM flag. Mirror the
        // close path in `TaskTitleBlock.tsx`.
        if (useNM.setIsTaskVisibleInNote) {
            useNM.setIsTaskVisibleInNote(false);
        }
    };

    // Picking "Deleted" in the status picker (MIP-1303): the milestone is hidden
    // behind an Undo toast and `{milestoneId, status}` is sent when the toast is
    // gone. The working copy never holds "Deleted": its autosave diffs the status
    // and would write it at once.
    const deleteTask = useDeleteTask({ useTM, useSM });
    const handleDeleteMilestone = () => {
        if (!milestone || milestone.taskId == null) return;
        deleteTask(
            {
                id: milestone.taskId,
                projectId: milestone.projectId,
                isMilestone: true,
                milestoneId: milestone.milestoneId,
            },
            { afterHide: closeMilestonePreview }
        );
    };

    // Auto-save body every 3s when edited (mirrors TaskPreview's loop).
    // Reads the body from `bodyDraftRef` at fire time — see the ref's
    // declaration for why the sync no longer flows through state.
    const bodyFlushRef = useRef<(() => void) | null>(null);
    /** Who to tell about a mention, and where the link leads. */
    const mentionMetaOf = (of: Milestone) =>
        of.taskId != null
            ? {
                  taskId: of.taskId,
                  projectId: of.projectId,
                  projectName: usePM.currentProject?.projectName ?? "",
                  displayId: of.displayId ?? null,
              }
            : undefined;
    /** Sends the description as the editor holds it now. `leaving` applies the answer to the
     *  app's state at once, as there is no later idle tick to do it. */
    const saveMilestoneBody = async (leaving: boolean) => {
        // Never before the description was read: there is nothing of this person's to send.
        if (!milestone || !bodyLoadedRef.current) return null;
        bodyFlushRef.current?.();
        const sent = bodyDraftRef.current;
        const startedAt = Date.now();
        const key = milestoneBodyKey(milestone.milestoneId);
        const ended = trackNoteBodySave(key, sent);
        let retry = true;
        const updated = await useSM.updateExistingMilestone(
            {
                milestoneId: milestone.milestoneId,
                description: sent,
            },
            milestone.projectId,
            socket,
            mentionMetaOf(milestone),
            {
                deferStateSync: !leaving,
                refusal: { onNotSaved: (again) => (retry = again) },
            }
        );
        ended();
        if (updated) {
            storedBodyRef.current = sent;
            settleUnsavedNoteBody(myself.userId, key, sent, { startedAt, typed: true });
        }
        return { updated, sent, retry };
    };
    /** For the moments after which a save may never land: keeps the words in this browser until
     *  a save is known to have stored them (MIP-3840). True when there are unsent words. */
    const keepIfUnsaved = (): boolean => {
        if (!milestone || !bodyEdited || !bodyLoadedRef.current) return false;
        bodyFlushRef.current?.();
        if (!hasUnsentWords()) return false;
        keepUnsavedNoteBody(
            myself.userId,
            milestoneBodyKey(milestone.milestoneId),
            bodyDraftRef.current,
            bodyFingerprint(storedBodyRef.current)
        );
        return true;
    };
    // The timer lives as long as the unsaved edit does, so it calls through a ref: a retry
    // must use the current access token and milestone, not the ones it started with.
    const saveMilestoneBodyRef = useRef(saveMilestoneBody);
    saveMilestoneBodyRef.current = saveMilestoneBody;
    const [milestoneBackoff] = useState(createRetryBackoff);
    const bodyEditedRef = useLatestRef(bodyEdited);
    // One save of the description at a time: the older text must not land last.
    const savingRef = useRef(false);
    const inFlightRef = useRef<Promise<unknown>>(Promise.resolve());
    // Asked for while one was on its way: the newer words go when it is over.
    const missedSaveRef = useRef(false);
    const saveMilestoneNow = async () => {
        if (!bodyEditedRef.current || !milestoneBackoff.ready()) return;
        if (savingRef.current) {
            missedSaveRef.current = true;
            return;
        }
        savingRef.current = true;
        let result: Awaited<ReturnType<typeof saveMilestoneBody>>;
        try {
            const run = saveMilestoneBodyRef.current(false);
            inFlightRef.current = run;
            result = await run;
        } finally {
            savingRef.current = false;
        }
        if (!result) return;
        if (!result.updated) {
            // Not saved: stay "edited" so the next tick sends it again.
            setBodySaved(false);
            if (result.retry) milestoneBackoff.failed();
            else setBodyEdited(false);
            return;
        }
        milestoneBackoff.reset();
        pendingMilestoneSyncRef.current = result.updated;
        // Words typed while it was in flight are not in what was sent (MIP-2443).
        bodyFlushRef.current?.();
        const unsent = hasUnsentWords();
        setBodyEdited(unsent);
        setBodySaved(!unsent);
        if (unsent && missedSaveRef.current) saveSoonRef.current();
        missedSaveRef.current = false;
    };
    const saveMilestoneNowRef = useLatestRef(saveMilestoneNow);
    // A turn later: the editor's sync also runs from inside a save that is being built.
    saveSoonRef.current = () => void setTimeout(() => void saveMilestoneNowRef.current(), 0);
    useEffect(() => {
        const id = setInterval(() => {
            // The session went idle (a full tick with nothing to save): land the deferred
            // sync now.
            if (!bodyEditedRef.current) flushPendingMilestoneSyncRef.current();
            else void saveMilestoneNowRef.current();
        }, 3000);
        return () => clearInterval(id);
    }, [bodyEdited, milestone?.milestoneId, bodyEditedRef, saveMilestoneNowRef]);
    // The page hidden, closed or reloaded (MIP-3840).
    useLeavingPage(
        () => {
            keepIfUnsaved();
            void saveMilestoneNow();
        },
        () => {
            if (!keepIfUnsaved() || !milestone) return;
            const stored = bodyFingerprint(storedBodyRef.current);
            if (mentionsChanged(bodyDraftRef.current, stored)) return;
            sendAsPageGoes(accessToken, "PATCH", `/milestone/${milestone.milestoneId}/`, {
                description: bodyDraftRef.current,
            });
        }
    );
    // Opening the milestone: save what an earlier visit could not. Not over words being typed
    // now, whose own save is the newer one.
    repairBodyRef.current = async (fresh) => {
        const body = milestoneBodyToRepair(myself.userId, fresh.milestoneId, fresh.description);
        if (!body || bodyEditedRef.current || savingRef.current) return;
        savingRef.current = true;
        const startedAt = Date.now();
        const key = milestoneBodyKey(fresh.milestoneId);
        const ended = trackNoteBodySave(key, body);
        let retry = true;
        const run = sprintsRef.current.updateExistingMilestone(
            { milestoneId: fresh.milestoneId, description: body },
            fresh.projectId,
            socket,
            mentionMetaOf(fresh),
            { refusal: { onNotSaved: (again) => (retry = again) } }
        );
        inFlightRef.current = run;
        try {
            const updated = await run;
            if (!updated) {
                // Refused for good: asking again on every open would not change that.
                if (!retry) forgetUnsavedNoteBody(myself.userId, key);
                return;
            }
            // The editor was seeded with the old text: the next save must not be built on it.
            if (!bodyEditedRef.current) bodyDraftRef.current = body;
            storedBodyRef.current = body;
            settleUnsavedNoteBody(myself.userId, key, body, { startedAt, typed: false });
        } finally {
            ended();
            savingRef.current = false;
        }
    };
    // Closing the preview or opening another milestone: save what the timer had not.
    const saveOnLeaveRef = useRef<() => void>(() => {});
    saveOnLeaveRef.current = () => {
        if (!bodyEdited) return;
        keepIfUnsaved();
        const save = () =>
            void saveMilestoneBody(true).then((result) => {
                if (result?.updated) syncMilestoneToAllTasks(result.updated);
            });
        if (savingRef.current) void inFlightRef.current.then(save, save);
        else save();
    };
    useEffect(() => () => saveOnLeaveRef.current(), []);

    // When TaskMainBlock signals taskUpdated, propagate.
    const [taskUpdated, setTaskUpdated] = useState(false);
    const persistRef = useLatestRef({ persistFromTaskContent, taskContentLike });
    useEffect(() => {
        if (!taskUpdated) return;
        const { persistFromTaskContent, taskContentLike } = persistRef.current;
        // Await persistFromTaskContent before flipping `taskUpdated`
        // back to false. The previous fire-and-forget form let the
        // retrigger effect below see (`taskUpdated=false`,
        // attachments still contain `< 0` ids) BEFORE the async strip
        // landed, which immediately re-flipped `setTaskUpdated(true)`
        // and rebounded into the save trigger. The synchronous loop
        // outran the actual upload fetch, so React threw "Maximum
        // update depth exceeded" before any POST left the browser —
        // the dropped file disappeared from the panel with no server
        // log. Awaiting keeps the strip in the same continuation as
        // the false-flip so retrigger sees a clean attachments list.
        let cancelled = false;
        (async () => {
            await persistFromTaskContent(taskContentLike);
            if (!cancelled) setTaskUpdated(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [taskUpdated, persistRef]);

    // Re-trigger the save when attachments still contain negative-id
    // rows after a save just completed. Matches the regular-task
    // sibling — without it, a file dropped during an in-flight upload
    // would coalesce its `setTaskUpdated(true)` into the already-true
    // flag and never get POSTed.
    useEffect(() => {
        if (taskUpdated) return;
        const hasPending = (taskContentLike.attachments ?? []).some((a) => a.attachment_id < 0);
        if (hasPending) setTaskUpdated(true);
    }, [taskUpdated, taskContentLike.attachments]);

    // Auto-close the preview after 3s when the milestone can't be
    // resolved (e.g. landed on a stale URL after a hard refresh while
    // the store is still hydrating). Lives in a `useEffect` rather than
    // inline in the `if (!milestone)` render branch so:
    //   - We don't schedule a fresh timeout on every render of the
    //     loading state (the inline `setTimeout` would queue dozens of
    //     redundant `setIsTaskPreviewVisible(false)` calls).
    //   - And, critically, we keep the hook-call order stable across
    //     renders. The previous layout had a `useEffect` *after* the
    //     `if (!milestone)` early return, so on the first render
    //     (milestone still loading → null) React saw fewer hooks than
    //     on the next render (milestone resolved → all hooks run),
    //     tripping "change in the order of Hooks" after a hard refresh.
    useEffect(() => {
        if (milestone) return;
        const { useTM } = loadWithRef.current;
        const id = setTimeout(() => {
            useTM.setIsTaskPreviewVisible(false);
        }, 3000);
        return () => clearTimeout(id);
    }, [milestone, loadWithRef]);

    if (!milestone) {
        return <TaskPaneLoading isDark={isDark} label={t.tasks.preview.loadingMilestone} />;
    }

    const renderDescription = () => (
        <Box
            data-preview-part="description"
            sx={{
                p: 2,
                borderRadius: "12px",
                background: isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)",
                border: "1px solid",
                borderColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)",
                minHeight: 150,
            }}
        >
            {bodyDraft !== null ? (
                <TaskBodyBlock
                    key={`MilestoneBody-${milestone.milestoneId}`}
                    body={bodyDraft}
                    flushRef={bodyFlushRef}
                    myself={myself}
                    projectId={milestone.projectId}
                    readOnly={outside}
                    setBody={handleMilestoneBodySync}
                    setMyself={setMyself}
                    setTaskBodyEdited={setBodyEdited}
                    setTaskBodySaved={setBodySaved}
                    socket={socket}
                    // Body-attachment uploads (`POST /task/body/attachment/`)
                    // resolve through `TaskBodyAttachmentFact.task` →
                    // `TaskMaster.task_id`. Milestones don't have their
                    // own row in TaskMaster, but each one is backed by
                    // a real task row whose id is `milestone.taskId`.
                    // Passing `milestoneId` here used to make the FK
                    // lookup fail (silently-broken image / file
                    // uploads in the milestone body editor); the
                    // backing task id is what the server actually
                    // accepts. We fall back to `milestoneId` only as a
                    // belt-and-suspenders for partial server payloads
                    // where `taskId` hasn't been backfilled yet.
                    taskId={milestone.taskId ?? milestone.milestoneId}
                    useCM={useCM}
                    useTEM={useTEM}
                    useUISM={useUISM}
                />
            ) : bodyLoadFailed ? (
                <ErrorState
                    data-error="milestone-description"
                    size="sm"
                    title={t.tasks.preview.descriptionLoadFailed}
                    onRetry={() => void pullMilestone()}
                />
            ) : waitsLikeApp() ? (
                <AppWaiting label={t.tasks.preview.loadingDescription} />
            ) : (
                <Stack alignItems="center" justifyContent="center" sx={{ minHeight: 118 }}>
                    <LoadingIndicator isDark={isDark} label={t.tasks.preview.loadingDescription} />
                </Stack>
            )}
        </Box>
    );

    const previewLayout = (
        <TaskPreviewLayout
            isDark={isDark}
            accent={
                <Box
                    sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 3,
                        background:
                            "linear-gradient(90deg, var(--gp-brand-800) 0%, var(--gp-brand-700) 50%, var(--gp-brand-600) 100%)",
                        borderRadius: "16px 16px 0 0",
                    }}
                />
            }
            header={
                <>
                    {/* Wraps: with the id chip added the row is wider than a
                        narrow preview pane (the pane can be as small as 30%
                        of the window), which clipped the action icons on
                        the right. */}
                    <Stack
                        alignItems="center"
                        direction="row"
                        sx={{
                            mb: 1.5,
                            flexWrap: "wrap",
                            gap: 1,
                            // Hosted in UrlLinkModal: keep clear of its floating Move to
                            // page / Close, which sit in this corner (MIP-1169).
                            ...(hostZIndex != null && { pr: MODAL_CHROME_CLEARANCE }),
                            ...headerTouchTargetsSx,
                        }}
                    >
                        <FlagRoundedIcon sx={{ color: "#f97316", fontSize: 18 }} />
                        <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                            {t.tasks.titleBlock.milestoneBadge}
                        </Typography>
                        {!outside && (
                            <QuickStatusButtons
                                customStatusId={milestone.customStatusId}
                                hostZIndex={hostZIndex}
                                kind="milestone"
                                projectId={milestone.projectId}
                                status={milestone.status}
                                onPick={(category, statusId) =>
                                    void handleMilestoneStatusChange(category, statusId)
                                }
                            />
                        )}
                        <PreviewTaskIdChip
                            key={`milestone-id-${milestone.milestoneId}`}
                            task={{ displayId: milestone.displayId, id: milestone.taskId }}
                        />
                        {/* The same icon + word as the task table (MIP-1157). */}
                        <StatusLabel
                            key={`milestone-status-${milestone.status}`}
                            customStatusId={milestone.customStatusId}
                            projectId={milestone.projectId}
                            status={milestone.status as string}
                        />
                        {reminder.chip}
                        <Box sx={{ flex: 1 }} />
                        {/* Together, so a long row wraps all the buttons, never one alone. */}
                        <Stack alignItems="center" direction="row" sx={{ gap: 1, ml: "auto" }}>
                            {/* Check thread — only for milestones created from
                            a chat thread (linkage lives on the backing
                            task row). Opens the origin thread in the
                            UrlLinkModal; mirrors TaskTitleBlock's button
                            for regular tasks. */}
                            {milestone.chatType != null &&
                                milestone.chatId != null &&
                                milestone.threadId != null && (
                                    <AppTooltip title={t.tasks.titleBlock.checkThread}>
                                        <IconButton
                                            size="sm"
                                            variant="plain"
                                            onClick={() => {
                                                const typePath = {
                                                    1: "dm",
                                                    2: "gm",
                                                    3: "pm",
                                                    4: "mdm",
                                                }[milestone.chatType as number];
                                                if (!typePath) return;
                                                urlLinkModal?.openModalByHref(
                                                    `/workspace/chat/${typePath}/${milestone.chatId}/thread/${milestone.threadId}`
                                                );
                                            }}
                                        >
                                            <QuestionAnswerRoundedIcon
                                                sx={{ fontSize: 20, color: styles.textColor }}
                                            />
                                        </IconButton>
                                    </AppTooltip>
                                )}
                            {/* Diagram trigger — opens the React Flow task
                            graph anchored on this milestone. Gated on
                            `taskId` (the backing TaskMaster row) because
                            the diagram walks the parent_task_id tree
                            from there. */}
                            {!outside &&
                                milestone.taskId != null &&
                                milestone.projectId != null && (
                                    <AppTooltip
                                        title={fmt(t.tasks.tooltips.openTaskGraphWithShortcut, {
                                            shortcut: shortcutText("global.taskGraph"),
                                        })}
                                    >
                                        <IconButton
                                            size="sm"
                                            variant="plain"
                                            onClick={() => setOpenTaskDiagram(true)}
                                        >
                                            <AccountTreeRoundedIcon
                                                sx={{ fontSize: 20, color: styles.textColor }}
                                            />
                                        </IconButton>
                                    </AppTooltip>
                                )}
                            {(() => {
                                // The milestone as the subject of "Ask Genos about this
                                // milestone" (MIP-1057): a milestone is its backing task to the
                                // server, so the id is `taskId`, NEVER `milestoneId`.
                                const askRequest = askGenosTaskRequest({
                                    id: milestone.taskId,
                                    projectId: milestone.projectId,
                                    displayId: milestone.displayId,
                                    title: milestone.title,
                                    isMilestone: true,
                                });
                                const items: MoreMenuItem[] = [
                                    // Page-hosted only: the link-preview modal sits above the window
                                    // this opens, so it would open behind it.
                                    askGenosMenuItem({
                                        ask: askRequest,
                                        label: t.tasks.preview.menu.askGenos,
                                        visible: hostZIndex == null && !outside,
                                    }),
                                    {
                                        id: "copyMilestoneLink",
                                        kind: "copyLink",
                                        label: t.tasks.preview.menu.copyMilestoneLink,
                                        icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
                                        onClick: async () => {
                                            if (milestone.projectId && milestone.milestoneId) {
                                                const milestoneUrl = siteUrl(
                                                    `/workspace/tasks/project/${milestone.projectId}/milestone/${milestone.milestoneId}`
                                                );
                                                try {
                                                    await navigator.clipboard.writeText(
                                                        milestoneUrl
                                                    );
                                                } catch (err) {
                                                    console.error("Failed to copy link:", err);
                                                }
                                            }
                                        },
                                    },
                                    reminder.menuItem,
                                    {
                                        // Starred milestones list under "Favorites" in the
                                        // task sidebar (MIP-1053).
                                        id: "favoriteMilestone",
                                        kind: "favorite",
                                        label: useSM.isMilestoneFavorited(milestone.milestoneId)
                                            ? t.tasks.sidebar.removeFromFavorites
                                            : t.tasks.sidebar.addToFavorites,
                                        icon: useSM.isMilestoneFavorited(milestone.milestoneId) ? (
                                            <StarRoundedIcon
                                                sx={{ fontSize: 18, color: "#f59e0b" }}
                                            />
                                        ) : (
                                            <StarOutlineRoundedIcon sx={{ fontSize: 18 }} />
                                        ),
                                        onClick: () =>
                                            void useSM.toggleMilestoneFavorite(milestone),
                                        // Removing one kept from before is still theirs.
                                        visible:
                                            !outside ||
                                            useSM.isMilestoneFavorited(milestone.milestoneId),
                                    },
                                    {
                                        id: "newTask",
                                        visible: !outside,
                                        kind: "newTask",
                                        label: t.tasks.preview.menu.newTask,
                                        icon: <AssignmentRoundedIcon sx={{ fontSize: 18 }} />,
                                        onClick: () => {
                                            if (milestone.taskId == null) return;
                                            useTM.setIsCreatingTask({
                                                flag: true,
                                                parentTaskId: milestone.taskId,
                                                rootTaskId: milestone.taskId,
                                                creationKind: "task",
                                                milestoneId: milestone.milestoneId,
                                            });
                                            useTM.setIsTaskTableVisible(false);
                                        },
                                    },
                                    {
                                        id: "openNote",
                                        kind: "openNote",
                                        label: t.tasks.preview.menu.openNote,
                                        icon: <NoteAltRoundedIcon sx={{ fontSize: 18 }} />,
                                        onClick: () => {
                                            if (
                                                useNM.setIsTaskNoteVisible &&
                                                milestone.projectId &&
                                                milestone.taskId != null
                                            ) {
                                                useTM.setIsTaskTableVisible(false);
                                                useNM.setIsTaskNoteVisible(true);
                                                void useNM.openOrCreateTaskNote(
                                                    milestone.projectId,
                                                    milestone.taskId,
                                                    milestone.title
                                                );
                                            }
                                        },
                                    },
                                    {
                                        id: "manageTags",
                                        visible: !outside,
                                        kind: "tags",
                                        label: t.tasks.preview.menu.manageTags,
                                        icon: <LocalOfferRoundedIcon sx={{ fontSize: 18 }} />,
                                        onClick: () => {
                                            useTM.setOpenManageTags(true);
                                        },
                                    },
                                    {
                                        id: "newProject",
                                        kind: "newProject",
                                        label: t.tasks.preview.menu.newProject,
                                        icon: <AddIcon sx={{ fontSize: 18 }} />,
                                        onClick: () => {
                                            usePM.setOpenCreateProject(true);
                                        },
                                    },
                                    {
                                        // Mutes the milestone's notifications by
                                        // muting its backing task (where comments
                                        // + their fan-out live) — same targetType
                                        // /store the task header's mute uses.
                                        id: "muteMilestone",
                                        kind: "mute",
                                        label:
                                            notifCtx &&
                                            milestone.taskId != null &&
                                            notifCtx.isTargetMutedByKey("task", milestone.taskId)
                                                ? t.services.notifications.muteButton.unmute
                                                : t.services.notifications.muteButton.mute,
                                        icon:
                                            notifCtx &&
                                            milestone.taskId != null &&
                                            notifCtx.isTargetMutedByKey(
                                                "task",
                                                milestone.taskId
                                            ) ? (
                                                <NotificationsOffRoundedIcon
                                                    sx={{ fontSize: 18 }}
                                                />
                                            ) : (
                                                <NotificationsActiveRoundedIcon
                                                    sx={{ fontSize: 18 }}
                                                />
                                            ),
                                        visible: !!notifCtx && milestone.taskId != null,
                                        onClick: () => {
                                            if (!notifCtx || milestone.taskId == null) return;
                                            const id = String(milestone.taskId);
                                            if (notifCtx.isTargetMutedByKey("task", id)) {
                                                notifCtx.unmuteTarget("task", id);
                                            } else {
                                                notifCtx.muteTarget({
                                                    targetType: "task",
                                                    targetId: id,
                                                    label: milestone.title,
                                                });
                                            }
                                        },
                                    },
                                    {
                                        id: "convertToTask",
                                        visible: !outside,
                                        kind: "convert",
                                        label: t.tasks.preview.menu.convertToTask,
                                        icon: <SwapHorizRoundedIcon sx={{ fontSize: 18 }} />,
                                        onClick: () => setOpenConvertToTask(true),
                                    },
                                    {
                                        id: "deleteMilestone",
                                        visible: !outside,
                                        kind: "delete",
                                        label: t.tasks.preview.menu.deleteMilestone,
                                        icon: <DeleteRoundedIcon sx={{ fontSize: 18 }} />,
                                        danger: true,
                                        onClick: () => setOpenDeleteMilestone(true),
                                    },
                                ];
                                return (
                                    <MoreMenu
                                        iconFontSize={20}
                                        items={items}
                                        menuMinWidth={220}
                                        placement="bottom-end"
                                        triggerSize={32}
                                        // Modal-hosted milestone preview: lift
                                        // the dropdown above the UrlLinkModal
                                        // (same fix as the task header's menu).
                                        zIndex={hostZIndex != null ? hostZIndex + 1 : undefined}
                                    />
                                );
                            })()}

                            {/* In a modal the dialog's own ✕ closes (MIP-1169). */}
                            {hostZIndex == null && (
                                <AppTooltip title={t.tasks.preview.closeTooltip}>
                                    <IconButton
                                        color="danger"
                                        size="sm"
                                        variant="plain"
                                        onClick={closeMilestonePreview}
                                    >
                                        <CancelIcon
                                            sx={{
                                                fontSize: "20px",
                                                color: isDark ? "#f87171" : "#dc2626",
                                            }}
                                        />
                                    </IconButton>
                                </AppTooltip>
                            )}
                        </Stack>
                    </Stack>

                    {/* Per-status task progress for this milestone.
                        Hidden when the milestone has no child tasks so
                        empty milestones don't show a row of zeros.
                        Colors mirror the milestone status palette used
                        on the sidebar / picker (Open=blue, WIP=orange,
                        Blocked=rose, Pending=purple, Closed=green) so the
                        chips read consistently across the app. A chip shows
                        only for a count above zero; "Other" (grey) holds
                        any status without a chip so they add up to the total. */}
                    {milestoneTaskCounts && milestoneTaskCounts.total > 0 && (
                        <Stack
                            direction="row"
                            spacing={0.75}
                            sx={{
                                flexWrap: "wrap",
                                alignItems: "center",
                                rowGap: 0.75,
                                mb: 1.5,
                            }}
                        >
                            <Typography
                                level="body-xs"
                                sx={{
                                    fontWeight: 700,
                                    textTransform: "uppercase",
                                    letterSpacing: "0.05em",
                                    color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)",
                                    mr: 0.25,
                                }}
                            >
                                {t.tasks.preview.taskProgress}
                            </Typography>
                            {milestoneTaskCounts.entries.map(({ status: s, count }) => {
                                return (
                                    <Box
                                        key={s}
                                        sx={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 0.75,
                                            height: "1.5rem",
                                            px: 1,
                                            borderRadius: g.radius.sm,
                                            border: `1px solid ${g.border.default}`,
                                            fontSize: "var(--g-type-body-xs-size)",
                                            color: g.text.secondary,
                                        }}
                                    >
                                        {s === "Other" ? (
                                            t.tasks.preview.taskProgressOther
                                        ) : (
                                            <StatusLabel status={s} />
                                        )}
                                        <Box
                                            component="span"
                                            sx={{
                                                fontWeight: 600,
                                                color: g.text.primary,
                                                fontVariantNumeric: "tabular-nums",
                                            }}
                                        >
                                            {count}
                                        </Box>
                                    </Box>
                                );
                            })}
                            <Typography
                                level="body-xs"
                                sx={{
                                    opacity: 0.6,
                                    color: isDark ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.55)",
                                    ml: 0.5,
                                }}
                            >
                                ·{" "}
                                {fmt(t.tasks.preview.totalCount, {
                                    count: milestoneTaskCounts.total,
                                })}
                            </Typography>
                        </Stack>
                    )}

                    <InlineTitleEdit
                        ariaLabel={t.tasks.titleBlock.titlePlaceholder}
                        level="h3"
                        placeholder={t.tasks.titleBlock.titlePlaceholder}
                        readOnly={outside}
                        sx={outside ? READ_ONLY_TITLE_SX : undefined}
                        value={titleDraft}
                        variant="field"
                        onCancel={markTitleSaved}
                        onCommit={(next) => void saveTitle(next)}
                        onDraftChange={setTitleDraft}
                    />
                </>
            }
            mainContent={
                descriptionOnly() ? (
                    renderDescription()
                ) : (
                    <>
                        <SectionHeader isDark={isDark}>
                            {t.tasks.preview.milestoneDetails}
                        </SectionHeader>
                        <Box
                            sx={{
                                p: 2,
                                borderRadius: "12px",
                                background: isDark
                                    ? "rgba(255,255,255,0.02)"
                                    : "rgba(0,0,0,0.015)",
                                border: "1px solid",
                                borderColor: isDark
                                    ? "rgba(255,255,255,0.04)"
                                    : "rgba(0,0,0,0.04)",
                            }}
                        >
                            <TaskMainBlock
                                assignee={assignee}
                                hostZIndex={hostZIndex}
                                isMilestone={true}
                                isOpenProjectList={isOpenProjectList}
                                isOpenTagList={isOpenTagList}
                                isOpenTeamMembersList={isOpenTeamMembersList}
                                isPreviewMode={true}
                                myself={myself}
                                projectTags={projectTags}
                                reporter={reporter}
                                savesByDiff={true}
                                setAssignee={setAssignee}
                                setIsOpenProjectList={setIsOpenProjectList}
                                setIsOpenTagList={setIsOpenTagList}
                                setIsOpenTeamMembersList={setIsOpenTeamMembersList}
                                setMyself={setMyself}
                                setReporter={setReporter}
                                setTaskUpdated={setTaskUpdated}
                                socket={socket}
                                taskContent={taskContentLike}
                                useCM={useCM}
                                usePM={usePM}
                                useSM={useSM}
                                useTEM={useTEM}
                                useTM={useTM}
                                useUISM={useUISM}
                                setTaskContent={(next) => {
                                    setTaskContentLike(next);
                                    setTaskUpdated(true);
                                }}
                                onDeleteTask={handleDeleteMilestone}
                            />
                        </Box>

                        {/* Same slot as the task branch: after the metadata
                        block, before the description. */}
                        <LinkedPrSection
                            accessToken={accessToken}
                            isDark={isDark}
                            links={taskContentLike.links}
                        />

                        <SectionDivider isDark={isDark} />

                        <Stack direction="row">
                            <SectionHeader isDark={isDark}>
                                {t.tasks.preview.description}
                            </SectionHeader>
                            <TaskCustomBarBlock taskBodySaved={bodySaved} />
                        </Stack>
                        {renderDescription()}

                        {/* Tasks-in-this-milestone. Structurally identical to
                        a normal task's "Sub Tasks" block — the only
                        difference is that the parent here is the
                        milestone's backing task (taskContentLike.id =
                        milestone.taskId), so children created via the "+
                        Task" button are persisted with that as their
                        parent_task_id. */}
                        <TaskSubTasksBlock
                            buttonLabel={t.tasks.preview.taskButton}
                            currentTaskContent={taskContentLike}
                            emptyText={t.tasks.preview.emptyMilestoneTasks}
                            forceLoad={true}
                            hostZIndex={hostZIndex}
                            leading={<SectionDivider isDark={isDark} />}
                            myself={myself}
                            SectionHeader={SectionHeader}
                            setMyself={setMyself}
                            socket={socket}
                            title={t.tasks.preview.tasksInThisMilestone}
                            useCM={useCM}
                            usePM={usePM}
                            useTEM={useTEM}
                            useTM={useTM}
                            useUISM={useUISM}
                        />
                    </>
                )
            }
            tabs={
                // Comments / notes / attachments — same as a normal task.
                // The milestone's backing task id flows through
                // `taskContentLike.id`, so all task-* endpoints operate
                // transparently on the milestone. Suppress the entire
                // tabs wrapper while the backing task id is missing.
                milestone.taskId != null ? (
                    <TaskTabBlock
                        editTargetComment={editTargetComment}
                        hostZIndex={hostZIndex}
                        isInEdit={isInEdit}
                        isLoadingTaskActivities={isLoadingTaskActivities}
                        myself={myself}
                        setEditTargetComment={setEditTargetComment}
                        setIsInEdit={setIsInEdit}
                        setMyself={setMyself}
                        setTabIndex={setTabIndex}
                        setTaskCommentLines={setTaskCommentLines}
                        setTaskComments={setTaskComments}
                        setTaskContent={setTaskContentLike}
                        setTaskUpdated={setTaskUpdated}
                        socket={socket}
                        tabIndex={tabIndex}
                        taskActivities={taskActivities}
                        taskActivitiesFailed={taskActivitiesFailed}
                        taskCommentLines={taskCommentLines}
                        taskComments={taskComments}
                        taskContent={taskContentLike}
                        taskNotes={taskNotes}
                        tmpCurrentTaskContent={taskContentLike}
                        useCM={useCM}
                        useNM={useNM}
                        useTEM={useTEM}
                        useTM={useTM}
                        useUISM={useUISM}
                        onAttachmentDeleted={handleAttachmentDeleted}
                        onRetryTaskActivities={() => setActivityRefreshNonce((n) => n + 1)}
                    />
                ) : null
            }
        />
    );

    // Modal portals to body, so it lives as a sibling of the
    // TaskPreviewLayout. Gated on `taskId` (the milestone's backing
    // TaskMaster row) because that's the diagram's root.
    return (
        <>
            {previewLayout}
            {/* Delete milestone. Above a modal-hosted preview (UrlLinkModal), else the default. */}
            <ConfirmDialog
                cancelLabel={t.common.actions.cancel}
                confirmLabel={t.common.actions.delete}
                entityName={milestone.title}
                open={openDeleteMilestone}
                title={t.tasks.preview.confirmDeleteMilestone}
                zIndex={hostZIndex != null ? hostZIndex + 10 : undefined}
                closeOnConfirm
                destructive
                onClose={() => setOpenDeleteMilestone(false)}
                onConfirm={async () => {
                    await useSM.removeMilestone(milestone.milestoneId, milestone.projectId);
                    useTM.setCurrentPreviewKind("task");
                    useTM.setCurrentPreviewMilestoneId(-1);
                    useTM.setIsTaskPreviewVisible(false);
                    // Same dual-gate trap as the milestone Close
                    // button: when the preview was opened from a
                    // task note, the surrounding `TaskPreviewPanel`
                    // is mounted by `useNM.isTaskVisibleInNote`
                    // rather than `useTM`, so flipping `useTM`
                    // alone leaves the panel showing a now-deleted
                    // milestone. Clear the NM flag too.
                    if (useNM.setIsTaskVisibleInNote) {
                        useNM.setIsTaskVisibleInNote(false);
                    }
                }}
            />
            {reminder.dialog}
            <ModalConvertTaskMilestone
                direction="toTask"
                name={milestone.title}
                open={openConvertToTask}
                // Above a modal-hosted preview (UrlLinkModal), else the default.
                zIndex={hostZIndex != null ? hostZIndex + 10 : undefined}
                onClose={() => setOpenConvertToTask(false)}
                onConfirm={async () => {
                    await convert.toTask(milestone.milestoneId, milestone.projectId);
                }}
            />

            {milestone.taskId != null && milestone.projectId != null && (
                <LazyTaskDiagram
                    myself={myself}
                    open={openTaskDiagram}
                    projectId={milestone.projectId}
                    rootLabel={milestone.title || t.app.diagram.milestoneFallback}
                    rootTaskId={milestone.taskId}
                    usePM={usePM}
                    useSM={useSM}
                    useTM={useTM}
                    // Modal-hosted milestone previews (UrlLinkModal) must
                    // lift the graph above the host dialog or it opens
                    // invisibly behind it — see diagramZIndex.ts.
                    zIndex={hostZIndex != null ? hostZIndex + DIAGRAM_LIFT : undefined}
                    onClose={() => setOpenTaskDiagram(false)}
                />
            )}
        </>
    );
};
