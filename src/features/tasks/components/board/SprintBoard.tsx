import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import Button from "@mui/joy/Button";
import Stack from "@mui/joy/Stack";
import { useColorScheme } from "@mui/joy/styles";
import Switch from "@mui/joy/Switch";
import Typography from "@mui/joy/Typography";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { DataState } from "../../../../components/ui/feedback/DataState";
import { useAuth } from "../../../../context/authState";
import { useTaskSortPreferences } from "../../../../hooks/common/taskSortPreferencesState";
import { useLeadingDebouncedCallback } from "../../../../hooks/common/useLeadingDebouncedCallback";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { useProjectStatuses } from "../../../../hooks/tasks/useProjectStatuses";
import { SprintMilestoneManagementState } from "../../../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { useTasksSyncFailure } from "../../../../services/syncStatus";
import { UserProps } from "../../../../types/admin";
import { TagListProps, TaskTableProps } from "../../../../types/tasks";
import { hasAppBar, useAppBar } from "../../../webPart/appBar";
import { webPartView } from "../../../webPart/webPart";
import { LazyTaskDiagram } from "../../diagram/components/LazyTaskDiagram";
import { useIsOutsideProject } from "../../hooks/useIsOutsideProject";
import { readTaskAhead } from "../../services/cachedTaskDraw";
import { createQuickTask } from "../../services/createQuickTask";
import { emitTasksBulkChanged, emitTaskTouched } from "../../services/taskEvents";
import { reportTaskNotSaved } from "../../services/taskNotSavedError";
import { withMirroredValues } from "../../services/taskSaveFields";
import { updateTaskFromTable } from "../../services/updateTaskFromTable";
import { isWidening, useProjectStatusScope } from "../../state/projectStatusScopeStore";
import { FilterProps } from "../../types/TaskTableTypes";
import { milestonesByTaskIdWithLiveProgress } from "../../utils/boardMilestoneProgress";
import { pickScopedMilestoneId, quickAddParentFor } from "../../utils/boardQuickAdd";
import { quickAddColumnId } from "../../utils/boardStatusColumns";
import { buildOptimisticQuickTask } from "../../utils/optimisticQuickTask";
import { PREVIEW_SWITCH_DEBOUNCE_MS } from "../../utils/previewSwitchDebounce";
import { keptCustomStatusId, statusRowName } from "../../utils/projectStatus";
import { QuickAddDraft } from "../../utils/quickAddDraft";
import { buildComparator } from "../../utils/sortTask";
import { bucketBoardColumns, buildBoardDisplaySet } from "../../utils/sprintBoardDisplay";
import { formatTaskDisplayId } from "../../utils/taskDisplayId";
import { taskFilterStorageKey } from "../../utils/taskFilterStorage";
import { statuses } from "../../utils/taskMeta";
import { TaskFilterMenu } from "../table/TaskFilterMenu";
import { SprintBoardColumn } from "./SprintBoardColumn";
import { boardBuckets, boardColumns, getBoardContainerStyles } from "./sprintBoardHelpers";
import { SprintBoardQuickAddCard } from "./SprintBoardQuickAddCard";
import { SprintBoardSkeleton } from "./SprintBoardSkeleton";
import { useBoardDragScrollLock } from "./useBoardDragScrollLock";
import { useBoardRovingNav } from "./useBoardRovingNav";

const NO_TAGS: TagListProps[] = [];
// After a quick-add create, how long the filter pipeline gets to put the new
// card on the board before we conclude the active filters hide it.
const QUICK_ADD_VISIBILITY_CHECK_MS = 800;

type SprintBoardProps = {
    teamMembers: UserProps[];
    setTeamMembers: (value: UserProps[]) => void;
    teamMemberProfiles: Record<string, UserProps>;
    myself: UserProps;
    usePM: ProjectManagementState;
    useSM: SprintMilestoneManagementState;
    useTM: TaskManagementState;
    socket?: Socket | null;
};

export const SprintBoard = (props: SprintBoardProps) => {
    const { teamMembers, teamMemberProfiles, myself, usePM, useSM, useTM, socket } = props;
    const { mode: colorMode } = useColorScheme();
    const { accessToken } = useAuth();
    const { t } = useTranslation(withTasks);
    // The first read of the project's tasks: in flight, or failed (MIP-1298's shared sync state).
    const syncFailure = useTasksSyncFailure(usePM.currentProject?.projectId);
    // MIP-2000: the board shows every status (its Closed column too), so its filter bar asks for
    // them all; until they are held the skeleton stands in for a half-filled board.
    const statusWidening = isWidening(useProjectStatusScope(usePM.currentProject?.projectId));

    // Normalize mode
    const mode: "light" | "dark" | undefined =
        colorMode === "light" || colorMode === "dark" ? colorMode : undefined;

    // Filtered tasks from TaskFilterMenu
    const [filteredTasks, setFilteredTasks] = useState<TaskTableProps[]>([]);

    // Subscription to TaskFilterMenu's per-task "subtask passes the
    // filter" set. The table consumes this too (via its expand chevron);
    // the board uses it to honor the user's "Show child tasks" toggle —
    // when on, every non-root that matched the active filter is added
    // to the columns alongside the root rows already in `filteredTasks`.
    const [visibleChildTaskIds, setVisibleChildTaskIds] = useState<Set<string> | null>(null);
    // Depth toggle. The board shows ONE layer by default (see the organize
    // effect): milestone cards (+ orphan root tasks) when no milestone scope
    // is active, or the scoped milestone's DIRECT tasks when it is. Turning
    // this on reveals exactly ONE more layer — the milestones' tasks, or those
    // tasks' subtasks — and stops there (2-depth max). Deeper descendants stay
    // hidden. The label adapts: "Show tasks" (no scope) / "Show subtasks"
    // (scoped). Replaces the old flatten-everything "Show child tasks" toggle.
    const [expandExtraDepth, setExpandExtraDepth] = useState<boolean>(false);
    const [isMilestoneFilterActive, setIsMilestoneFilterActive] = useState<boolean>(false);
    const [isMemberFilterActive, setIsMemberFilterActive] = useState<boolean>(false);
    // A milestone is "scoped" via the dropdown milestone filter
    // (`isMilestoneFilterActive`, published by TaskFilterMenu) OR the sidebar's
    // Milestones folder (`useTM.tableMilestoneFilterId`).
    const scoped = isMilestoneFilterActive || useTM.tableMilestoneFilterId != null;
    // Hide the depth toggle only under a Member filter, where the board shows
    // flat assignee matches (fe #225) and a per-layer depth would be
    // meaningless. It shows in BOTH the scoped and unscoped cases otherwise.
    const depthToggleVisible = !isMemberFilterActive;
    // Tooltip that spells out what's on the board NOW and what flipping the
    // toggle will add/hide — adapts on both scope (tasks vs subtasks) and the
    // current on/off state.
    const depthTooltip = scoped
        ? expandExtraDepth
            ? t.tasks.board.depthTooltipSubtasksOn
            : t.tasks.board.depthTooltipSubtasksOff
        : expandExtraDepth
          ? t.tasks.board.depthTooltipTasksOn
          : t.tasks.board.depthTooltipTasksOff;
    // The phone app's board has one bar, the app's: the switch is a line of its menu (MIP-3842).
    const depthInAppBar = hasAppBar() && webPartView() === "board";
    useAppBar(
        10,
        depthInAppBar && depthToggleVisible
            ? {
                  menu: [
                      [
                          {
                              id: "depth",
                              label: scoped ? t.tasks.board.showSubtasks : t.tasks.board.showTasks,
                              icon: "tasks",
                              on: expandExtraDepth,
                              onPress: () => setExpandExtraDepth((shown) => !shown),
                          },
                      ],
                  ],
              }
            : null
    );

    // Per-column sort tiers. Sourced from the shared
    // `useTaskSortPreferences` hook so the Settings modal is the only
    // surface that mutates them. Empty array = no sort (preserve
    // filter-pipeline ordering). Up to 2 tiers; the shared comparator
    // builder applies them in order and tie-breaks on id at the end.
    const { sprintBoardSortTiers } = useTaskSortPreferences();
    const sortColumn = useMemo(() => {
        if (sprintBoardSortTiers.length === 0) {
            return (tasks: TaskTableProps[]): TaskTableProps[] => tasks;
        }
        const comparator = buildComparator(sprintBoardSortTiers);
        return (tasks: TaskTableProps[]): TaskTableProps[] => {
            if (tasks.length < 2) return tasks;
            return [...tasks].sort(comparator);
        };
    }, [sprintBoardSortTiers]);

    // Project-tag filters. Tags are loaded into
    // `usePM.currentProject.projectTags` by TaskSidebarMain on project change —
    // read from there instead of refetching /api/v2/project/tag/ on every
    // allTasks change (which fired on every task update too, not just project
    // switches).
    const [predefinedTagsFilters, setPredefinedTagsFilters] = useState<FilterProps[]>([]);
    useEffect(() => {
        const projectTags: TagListProps[] = usePM.currentProject?.projectTags || [];
        if (projectTags.length === 0) {
            setPredefinedTagsFilters([]);
            return;
        }
        const allTagFilter: FilterProps = {
            label: "All",
            labelKey: "all",
            filterModel: { items: [] },
            lightModeColor: "#6b7280",
            darkModeColor: "#9ca3af",
        };
        const tagBasedFilters: FilterProps[] = projectTags.map((tag) => ({
            label: tag.tagName,
            filterModel: {
                items: [
                    {
                        field: "concatTags",
                        operator: "contains",
                        value: `/${tag.tagName}/`,
                    },
                ],
            },
            lightModeColor: tag.tagColor,
            darkModeColor: tag.tagColor,
        }));
        setPredefinedTagsFilters([allTagFilter, ...tagBasedFilters]);
    }, [usePM.currentProject?.projectTags]);

    // "One column per status" (MIP-2495): the project's setting, and only once its statuses
    // are read. Null draws the category columns, as a project without the option always has.
    // A card holding a status the list lacks (a teammate added it) reads the list again: in
    // this view the cards draw no status mark of their own to do that.
    const boardProjectId = usePM.currentProject?.projectId;
    const [unknownStatusId, setUnknownStatusId] = useState<number | null>(null);
    const projectStatusList = useProjectStatuses(boardProjectId, unknownStatusId);
    useEffect(() => {
        if (!projectStatusList.boardColumnsPerStatus) return;
        const known = new Set(projectStatusList.statuses.map((s) => s.statusId));
        const unknown = filteredTasks.find(
            (task) => task.customStatusId != null && !known.has(task.customStatusId)
        );
        setUnknownStatusId(unknown?.customStatusId ?? null);
    }, [filteredTasks, projectStatusList]);
    const statusRows =
        projectStatusList.boardColumnsPerStatus && projectStatusList.statuses.length > 0
            ? projectStatusList.statuses
            : null;

    // Local state for board tasks organized by column. One bucket per
    // entry in COLUMNS (incl. `blocked`) — a status without a bucket
    // here is silently dropped by `dispatchToColumn`, which is exactly
    // why Blocked cards never appeared on the board before.
    const [boardTasks, setBoardTasks] = useState<Record<string, TaskTableProps[]>>({
        open: [],
        wip: [],
        blocked: [],
        pending: [],
        closed: [],
        rejected: [],
    });
    const shownColumns = boardColumns(statusRows, boardTasks);

    // Organize the board's cards into status columns. The card SET is chosen
    // by the depth model in `buildBoardDisplaySet` (pure + unit-tested — see
    // its docstring and the toggle comment above); here we just bucket the
    // result by status and sort each column.
    useEffect(() => {
        const display = buildBoardDisplaySet({
            filteredTasks: filteredTasks || [],
            visibleChildTaskIds,
            allTasks: useTM.allTasks,
            scoped,
            memberFilterActive: isMemberFilterActive,
            expandExtraDepth,
        });
        // By EFFECTIVE status: a card under a Closed ancestor sits in Closed, one under
        // a Deleted ancestor is not drawn (MIP-1389).
        const organized: Record<string, TaskTableProps[]> = boardBuckets(
            statusRows,
            bucketBoardColumns(display, useTM.allTasks)
        );

        // Sort each column independently. `sortColumn` is a no-op when
        // `sortBy === "default"`, so paying for an extra useMemo +
        // function call here is cheap.
        for (const columnId of Object.keys(organized)) {
            organized[columnId] = sortColumn(organized[columnId]);
        }

        setBoardTasks(organized);
    }, [
        filteredTasks,
        visibleChildTaskIds,
        useTM.allTasks,
        sortColumn,
        scoped,
        isMemberFilterActive,
        expandExtraDepth,
        statusRows,
    ]);

    // Sync the dragged task's new status onto the open preview pane so
    // the user immediately sees the change there. Mirrors the manual
    // update DraggableTaskTable.handleRowUpdate does — looks up the
    // status object by label since `currentPreviewTask.status` is a
    // structured object (not a string).
    const syncPreviewStatus = useCallback(
        (taskId: string, newStatus: string, statusId?: number) => {
            const preview = useTM.currentPreviewTask;
            if (!preview || String(preview.id) !== taskId) return;
            const statusObj = statuses.find((s) => s.status === newStatus) ?? preview.status;
            useTM.setCurrentPreviewTask(
                withMirroredValues(preview, {
                    ...preview,
                    customStatusId:
                        statusId ??
                        keptCustomStatusId(
                            preview.status?.status,
                            newStatus,
                            preview.customStatusId
                        ),
                    status: statusObj,
                })
            );
        },
        [useTM]
    );

    const { boardRef, lockColumnScroll, unlockColumnScroll } = useBoardDragScrollLock();
    // One Tab stop per column, arrows between cards and columns (MIP-1402).
    const boardNavRef = useBoardRovingNav(boardRef);

    // Handle drag end. Two modes: task vs milestone — milestones are
    // persisted via the milestone API (`useSM.updateExistingMilestone`),
    // not the task API, since the authoritative status lives on
    // MilestoneMaster. Without that branch the backing task gets
    // updated but the milestone record drifts and the next reload
    // resets the card back to its old status.
    const handleDragEnd = async (result: DropResult) => {
        const { source, destination, draggableId } = result;

        if (!destination) return;
        if (source.droppableId === destination.droppableId && source.index === destination.index) {
            return;
        }

        const sourceColumn = source.droppableId;
        const destColumn = destination.droppableId;

        if (sourceColumn === destColumn) {
            const columnTasks = [...boardTasks[sourceColumn]];
            const [movedTask] = columnTasks.splice(source.index, 1);
            columnTasks.splice(destination.index, 0, movedTask);
            setBoardTasks({ ...boardTasks, [sourceColumn]: columnTasks });
            return;
        }

        // Cross-column move: snapshot the original layout so we can roll
        // back on error.
        const previousBoardTasks = boardTasks;
        const sourceTasks = [...(boardTasks[sourceColumn] ?? [])];
        const destTasks = [...(boardTasks[destColumn] ?? [])];
        const [movedTask] = sourceTasks.splice(source.index, 1);
        const destColumnConfig = shownColumns.find((col) => col.id === destColumn);
        const newStatus = destColumnConfig?.status || movedTask.status;
        // A status column names the status itself (MIP-2495), which is a write even when the
        // category stays: Open to Ready.
        const pickedStatusId = destColumnConfig?.row?.statusId;
        const customStatusIdAfter = (previous: TaskTableProps) =>
            pickedStatusId ??
            keptCustomStatusId(previous.status, newStatus, previous.customStatusId);
        const updatedMovedTask: TaskTableProps = {
            ...movedTask,
            status: newStatus,
            customStatusId: customStatusIdAfter(movedTask),
            customStatusPick: pickedStatusId,
        };
        destTasks.splice(destination.index, 0, updatedMovedTask);

        setBoardTasks({
            ...boardTasks,
            [sourceColumn]: sourceTasks,
            [destColumn]: destTasks,
        });

        if (!newStatus || !accessToken) {
            return;
        }

        // Functional setter + String() id coercion. The legacy
        // `task.id === draggableId` comparison silently failed when
        // `task.id` was a number (which it sometimes is post-fetch) —
        // allTasks stayed at the old status, the filter pipeline
        // re-classified the card back into the source column on the
        // next render, and the user saw "the card returns to Open".
        const idStr = String(draggableId);

        try {
            if (movedTask.isMilestone === true && movedTask.milestoneId != null) {
                const projectId = Number(movedTask.projectId);
                if (!Number.isFinite(projectId) || projectId <= 0) return;
                const updated = await useSM.updateExistingMilestone(
                    {
                        milestoneId: movedTask.milestoneId,
                        status: newStatus,
                        customStatusId: pickedStatusId,
                    },
                    projectId,
                    undefined,
                    undefined,
                    { refusal: { onNotSaved: (_retry, error) => reportTaskNotSaved(error) } }
                );
                if (!updated) {
                    setBoardTasks(previousBoardTasks);
                    return;
                }

                // Mirror the milestone shape onto the row format (same
                // mapping as DraggableTaskTable.handleRowUpdate). This
                // keeps useTM.allTasks in sync so the filter pipeline
                // doesn't bounce the card back to its old column.
                const firstAssignee = updated.assignees?.[0];
                const hasAssignee = firstAssignee?.userId != null;
                const tags = (updated.tags as TagListProps[] | null) ?? [];
                const concatTags =
                    tags.length > 0 ? "/" + tags.map((tg) => tg.tagName).join("/") + "/" : null;
                const mirrored: TaskTableProps = {
                    ...updatedMovedTask,
                    customStatusId: updated.customStatusId ?? null,
                    customStatusPick: undefined,
                    title: updated.title ?? updatedMovedTask.title,
                    status: (updated.status as string) ?? newStatus,
                    priority: updated.priority ?? updatedMovedTask.priority,
                    effortLevel: updated.effortLevel ?? updatedMovedTask.effortLevel,
                    tags,
                    concatTags,
                    updatedAt: updated.tsUpdatedAt ?? updatedMovedTask.updatedAt,
                    assigneeId: hasAssignee ? String(firstAssignee.userId) : null,
                    assigneeName: hasAssignee
                        ? firstAssignee.username || firstAssignee.email || ""
                        : null,
                    assigneeEmail: hasAssignee ? firstAssignee.email || "" : null,
                    assigneeImgPath: hasAssignee ? firstAssignee.profileImageUrl || "" : null,
                    milestoneId: updated.milestoneId,
                    sprintId: updated.sprintId ?? updatedMovedTask.sprintId,
                    isMilestone: true,
                    customFieldValues:
                        updated.customFieldValues ?? updatedMovedTask.customFieldValues,
                };
                useTM.setAllTasks((prev) =>
                    prev.map((task: TaskTableProps) =>
                        String(task.id) === idStr ? mirrored : task
                    )
                );
                // Milestone preview reads from useSM.projectMilestones,
                // which updateExistingMilestone already refreshes — no
                // extra wiring needed for the preview status here.
                return;
            }

            await updateTaskFromTable(
                updatedMovedTask,
                myself,
                socket || null,
                accessToken,
                teamMembers,
                // The card before the move: only its status is saved (MIP-2917).
                movedTask
            );

            useTM.setAllTasks((prev) =>
                prev.map((task: TaskTableProps) =>
                    // The server drops a custom status when the column changes.
                    String(task.id) === idStr
                        ? {
                              ...task,
                              status: newStatus,
                              customStatusId: customStatusIdAfter(task),
                          }
                        : task
                )
            );

            // Task preview shows TaskProps — update its status if it's
            // the dragged task. Milestone preview path is covered by the
            // updateExistingMilestone return-and-refresh flow above.
            syncPreviewStatus(idStr, newStatus, pickedStatusId);
        } catch (error) {
            console.error("[SprintBoard] Failed to update status:", error);
            setBoardTasks(previousBoardTasks);
        }
    };

    // Handle task click. Milestone backing rows must route through
    // `setCurrentPreviewMilestoneId` so the preview pane opens directly
    // in MilestonePreviewInner instead of briefly mounting TaskPreview
    // with `currentPreviewKind === "task"` before the reroute kicks in
    // (which also re-runs the `setIsTaskUpdated` cascade and mutates
    // `useTM.allTasks`). Regular tasks keep the old path.
    // Stabilize the click handler so `SprintBoardCard` (now React.memo) can
    // skip re-renders when nothing about a card has changed. Destructuring
    // pins the underlying useState setters — those are guaranteed stable by
    // React regardless of how often `useTM` is re-constructed by its hook.
    // Read by `handleTaskClick` without giving it a new identity when the pane opens or closes.
    const previewVisibleRef = useRef(useTM.isTaskPreviewVisible);
    previewVisibleRef.current = useTM.isTaskPreviewVisible;

    const {
        setIsTaskPreviewVisible,
        setCurrentPreviewKind,
        setCurrentPreviewMilestoneId,
        setCurrentPreviewTaskId,
    } = useTM;

    // Rapid card-click coalescing. Each click fans out a chain of TaskPreview
    // network requests; clicking 10 cards in a second pegged the backend and
    // broke card selection mid-flight. The fix decouples *visual* selection
    // (immediate: the pending ids below) from the *preview load*, which is
    // LEADING-edge debounced: a click with no other click in the last 150 ms
    // opens right after the next painted frame (the highlight and the pane
    // paint first), and a rapid sequence collapses to the first card plus the
    // card the user lands on, while the highlight still tracks every click.
    const [pendingTaskId, setPendingTaskId] = useState<number | null>(null);
    const [pendingMilestoneId, setPendingMilestoneId] = useState<number | null>(null);

    // The heavy half of a click: the writes that start the preview load. The
    // pending highlight is dropped in the same batch (one commit), because
    // the real preview state now says the same thing.
    const switchPreview = useCallback(
        (task: TaskTableProps) => {
            if (task.isMilestone === true && task.milestoneId != null) {
                setCurrentPreviewKind("milestone");
                setCurrentPreviewMilestoneId(task.milestoneId);
                setPendingMilestoneId(null);
            } else if (task.id) {
                setCurrentPreviewKind("task");
                setCurrentPreviewTaskId(parseInt(task.id));
                setPendingTaskId(null);
            }
        },
        [setCurrentPreviewKind, setCurrentPreviewMilestoneId, setCurrentPreviewTaskId]
    );
    const { call: scheduleSwitchPreview } = useLeadingDebouncedCallback(
        switchPreview,
        PREVIEW_SWITCH_DEBOUNCE_MS
    );

    // Card whose task graph is open (null = diagram closed). One shared
    // ModalTaskDiagram at the board level; cards request it through the
    // identity-stable callback below (SprintBoardCard is React.memo with
    // shallow equality, so the identity matters — same contract as
    // handleTaskClick).
    const [diagramTask, setDiagramTask] = useState<TaskTableProps | null>(null);
    const handleOpenDiagram = useCallback((task: TaskTableProps) => {
        if (task.id == null) return;
        setDiagramTask(task);
    }, []);

    const handleTaskClick = useCallback(
        (task: TaskTableProps) => {
            const isMile = task.isMilestone === true && task.milestoneId != null;
            // Step 1: instant visual feedback. Card highlights re-render
            // off these local pending IDs (see selectedTaskId /
            // selectedMilestoneId on SprintBoardColumn below). Pane
            // visibility is cheap and stays instant — only the heavy
            // fetch-triggering setters are deferred so opening the
            // preview pane from a closed state never feels delayed.
            if (isMile) {
                setPendingMilestoneId(task.milestoneId as number);
                setPendingTaskId(null);
            } else if (task.id) {
                setPendingTaskId(parseInt(task.id));
                setPendingMilestoneId(null);
                readTaskAhead(myself, parseInt(task.id));
            }
            // Only when it is closed: asking again bumps `previewOpenCount`, a signal for the
            // chat page, and that re-rendered the whole task page on every click (MIP-3032).
            if (!previewVisibleRef.current) setIsTaskPreviewVisible(true);

            // Step 2: start the load. The first click does it after the next
            // painted frame, not in this batch; successive rapid clicks
            // coalesce into a single load for the last card.
            scheduleSwitchPreview(task);
        },
        [myself, setIsTaskPreviewVisible, scheduleSwitchPreview]
    );

    // ---- Create a task from the Open column (MIP-901) --------------------
    const projectId = usePM.currentProject?.projectId ?? null;
    // A person outside the project adds nothing to it (MIP-3620).
    const outside = useIsOutsideProject(projectId, usePM.teamProjects);
    const projectTags = usePM.currentProject?.projectTags ?? NO_TAGS;
    // What a milestone card needs beyond its board row (MIP-1048): the
    // Milestone record (progress, tags, assignees, sprint) and the sprint's
    // name. Keyed by the BACKING TASK's id, which is the board row's own id:
    // it does not depend on the row carrying `milestoneId` (demo-seeded
    // milestones don't). Memoised so the memoised columns and cards keep
    // skipping renders.
    const projectMilestoneList =
        projectId != null ? useSM.projectMilestones[projectId] : undefined;
    const projectSprintList = projectId != null ? useSM.projectSprints[projectId] : undefined;
    // Progress is counted from the loaded task rows, so it follows a task
    // dragged to Closed at once (see milestonesByTaskIdWithLiveProgress).
    const milestonesByTaskId = useMemo(
        () => milestonesByTaskIdWithLiveProgress(projectMilestoneList ?? [], useTM.allTasks),
        [projectMilestoneList, useTM.allTasks]
    );
    const sprintNameById = useMemo(
        () => new Map((projectSprintList ?? []).map((s) => [s.sprintId, s.name])),
        [projectSprintList]
    );
    const quickAddColumn = statusRows ? quickAddColumnId(statusRows, "open") : "open";
    const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
    const toggleQuickAdd = useCallback(() => setIsQuickAddOpen((open) => !open), []);
    const closeQuickAdd = useCallback(() => setIsQuickAddOpen(false), []);
    // Set when the active filters hide the task that was just created.
    const [hiddenCreatedTask, setHiddenCreatedTask] = useState<TaskTableProps | null>(null);
    const hiddenCheckTimerRef = useRef<number | null>(null);
    const boardTasksRef = useRef(boardTasks);
    boardTasksRef.current = boardTasks;

    // A half-open card or a stale notice points at the wrong project.
    useEffect(() => {
        setIsQuickAddOpen(false);
        setHiddenCreatedTask(null);
    }, [projectId]);
    useEffect(
        () => () => {
            if (hiddenCheckTimerRef.current != null) {
                window.clearTimeout(hiddenCheckTimerRef.current);
            }
        },
        []
    );

    // The milestone the board is looking at, if exactly one: a new task is
    // filed under it (see `pickScopedMilestoneId`).
    const [selectedMilestoneIds, setSelectedMilestoneIdsState] = useState<number[]>([]);
    const setSelectedMilestoneIds = useCallback((ids: number[]) => {
        setSelectedMilestoneIdsState((prev) =>
            prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids
        );
    }, []);
    const scopedMilestoneId = pickScopedMilestoneId(
        useTM.tableMilestoneFilterId,
        selectedMilestoneIds
    );

    const quickAddFieldRules = useMemo(
        () =>
            useTM.taskFieldRules?.projectId === projectId
                ? (useTM.taskFieldRules?.rules ?? null)
                : null,
        [useTM.taskFieldRules, projectId]
    );
    const teamMemberIds = useMemo(() => teamMembers.map((m) => m.userId), [teamMembers]);

    // Errors are deliberately not caught here: the card shows its inline
    // error (including the plan-limit message) and keeps the typed draft.
    const handleQuickAddSubmit = async (draft: QuickAddDraft) => {
        if (projectId == null) throw new Error("Quick add: no project selected");
        const parent = quickAddParentFor(useTM.allTasks, scopedMilestoneId);
        const { taskId, displayId } = await createQuickTask({
            myself,
            accessToken,
            projectId: Number(projectId),
            title: draft.title,
            parentTaskId: parent ? Number(parent.id) : null,
            rootTaskId: parent ? (parent.rootTaskId ?? Number(parent.id)) : null,
            milestoneId: parent?.milestoneId ?? null,
            assigneeId: draft.assigneeId,
            status: draft.status,
            priority: draft.priority,
            effortLevel: draft.effortLevel,
            dueDate: draft.dueDate,
            tags: draft.tags,
        });
        if (taskId == null) return;
        const optimistic = buildOptimisticQuickTask({
            taskId,
            displayId,
            draft,
            parent,
            projectId: Number(projectId),
            teamId: myself.teamId,
            assignee: teamMembers.find((m) => m.userId === draft.assigneeId),
        });
        // Duplicate-guarded against the background reload landing first.
        useTM.setAllTasks((prev) =>
            prev.some((task) => String(task.id) === String(optimistic.id))
                ? prev
                : [...prev, optimistic]
        );
        if (parent) emitTaskTouched(Number(parent.id), "children");
        // Reconcile the open project's rows (see the table's quick-add: the
        // `isNewTaskCreated` reload can switch the project away and lose this
        // card, MIP-1335).
        emitTasksBulkChanged(Number(projectId));

        // Tag, member and sprint filters can hide the card that was just
        // made, which reads as "nothing happened". Once the filter pipeline
        // has had its turn, say so instead.
        setHiddenCreatedTask(null);
        if (hiddenCheckTimerRef.current != null) window.clearTimeout(hiddenCheckTimerRef.current);
        hiddenCheckTimerRef.current = window.setTimeout(() => {
            hiddenCheckTimerRef.current = null;
            const shown = Object.values(boardTasksRef.current).some((column) =>
                column.some((task) => String(task.id) === String(optimistic.id))
            );
            if (!shown) setHiddenCreatedTask(optimistic);
        }, QUICK_ADD_VISIBILITY_CHECK_MS);
    };

    return (
        <>
            <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <TaskFilterMenu
                    predefinedTagsFilters={predefinedTagsFilters}
                    savedFiltersProjectId={usePM.currentProject?.projectId}
                    savedFiltersTeamId={myself.teamId}
                    setCurrentDisplayingTasks={setFilteredTasks}
                    setIsMemberFilterActive={setIsMemberFilterActive}
                    setIsMilestoneFilterActive={setIsMilestoneFilterActive}
                    setSelectedMilestoneIds={setSelectedMilestoneIds}
                    setVisibleChildTaskIds={setVisibleChildTaskIds}
                    teamMembers={teamMembers}
                    useSM={useSM}
                    useTM={useTM}
                    filterStorageKey={taskFilterStorageKey(
                        "board",
                        usePM.currentProject?.projectId
                    )}
                    hideStatusFilter
                />
                {/* Depth toggle — reveals one more layer (2-depth max). Label
                    adapts on scope: "Show tasks" (no milestone scope, adds
                    milestones' tasks) / "Show subtasks" (milestone scoped, adds
                    the tasks' subtasks). Hidden under a Member filter. */}
                {depthToggleVisible && !depthInAppBar && (
                    <AppTooltip placement="bottom-start" title={depthTooltip}>
                        <Stack
                            alignItems="center"
                            component="label"
                            direction="row"
                            spacing={1}
                            sx={{
                                px: 1.5,
                                py: 0.5,
                                flexShrink: 0,
                                width: "fit-content",
                            }}
                        >
                            <Switch
                                checked={expandExtraDepth}
                                size="sm"
                                onChange={(event) => setExpandExtraDepth(event.target.checked)}
                            />
                            <Typography
                                component="span"
                                level="body-sm"
                                sx={{
                                    cursor: "pointer",
                                    color:
                                        mode === "dark"
                                            ? "rgba(255,255,255,0.7)"
                                            : "rgba(0,0,0,0.65)",
                                }}
                            >
                                {scoped ? t.tasks.board.showSubtasks : t.tasks.board.showTasks}
                            </Typography>
                        </Stack>
                    </AppTooltip>
                )}
                {hiddenCreatedTask && (
                    <Stack
                        alignItems="center"
                        direction="row"
                        role="status"
                        spacing={1}
                        sx={{ px: 1.5, py: 0.5, flexShrink: 0 }}
                    >
                        <Typography level="body-sm">
                            {fmt(t.tasks.board.quickAddHiddenByFilters, {
                                id: formatTaskDisplayId(hiddenCreatedTask),
                            })}
                        </Typography>
                        <Button
                            size="sm"
                            variant="soft"
                            onClick={() => {
                                handleTaskClick(hiddenCreatedTask);
                                setHiddenCreatedTask(null);
                            }}
                        >
                            {t.tasks.board.quickAddOpen}
                        </Button>
                        <Button
                            size="sm"
                            variant="plain"
                            onClick={() => setHiddenCreatedTask(null)}
                        >
                            {t.tasks.board.quickAddDismiss}
                        </Button>
                    </Stack>
                )}
                {/* The columns are the board. While the first read is in flight (or failed)
                    and the project has no task at all (a filter that hides every card is
                    still a board, so a reload must not replace it), a skeleton or the error
                    with Retry stands in
                    (never while the quick-add card is open: a background reload must not
                    unmount a title being typed into an empty project's first card):
                    five empty columns read as "this project has no tasks", which nothing
                    had checked (MIP-1308). An empty board AFTER a read is still the columns:
                    the quick-add "+" is how the first card gets made. */}
                <DataState
                    error={syncFailure.failed && useTM.allTasks.length === 0}
                    size="md"
                    errorState={{
                        "data-error": "sprint-board",
                        onRetry: syncFailure.retry,
                        title: t.common.feedback.sync.tasksFailed,
                    }}
                    hasData={
                        useTM.allTasks.length > 0 ||
                        Object.values(boardTasks).some((column) => column.length > 0)
                    }
                    loading={
                        (useTM.isLoadingTasks ||
                            statusWidening ||
                            (syncFailure.loading && useTM.allTasks.length === 0) ||
                            syncFailure.retrying) &&
                        !isQuickAddOpen
                    }
                    skeleton={
                        <SprintBoardSkeleton
                            containerStyle={getBoardContainerStyles(mode, shownColumns.length)}
                            label={t.tasks.table.loadingTasks}
                            columns={shownColumns.map((column) => ({
                                id: column.id,
                                title: column.row
                                    ? statusRowName(column.row, t.tasks)
                                    : t.tasks.board[column.titleKey],
                            }))}
                        />
                    }
                    fill
                >
                    <DragDropContext
                        onBeforeCapture={lockColumnScroll}
                        onDragEnd={(result) => {
                            // Also fires when a drag is cancelled (Esc, no drop).
                            unlockColumnScroll();
                            return handleDragEnd(result);
                        }}
                    >
                        <div
                            ref={boardNavRef}
                            className={`custom-scrollbar-${mode === "dark" ? "dark" : "light"}`}
                            style={getBoardContainerStyles(mode, shownColumns.length)}
                        >
                            {shownColumns.map((column) => {
                                // Pending state lights up the just-clicked
                                // card; the debounced setters catch the
                                // real `useTM.currentPreview*` state up
                                // ~150 ms later. When the click is a *mode
                                // switch* (e.g. milestone preview is open
                                // and the user clicks a regular task — or
                                // vice versa) the stale useTM values for
                                // the old mode would otherwise keep the
                                // previously-selected card highlighted
                                // until the timer fires, producing the
                                // "both cards selected for a second"
                                // glitch. The pending fields express
                                // intent: when one mode is pending, the
                                // other mode's highlight must be
                                // suppressed immediately.
                                const taskPending = pendingTaskId != null;
                                const milestonePending = pendingMilestoneId != null;
                                const selectedTaskId = milestonePending
                                    ? undefined
                                    : (pendingTaskId ?? useTM.currentPreviewTaskId);
                                const selectedMilestoneId = taskPending
                                    ? undefined
                                    : (pendingMilestoneId ?? useTM.currentPreviewMilestoneId);
                                const isMilestonePreviewActive = taskPending
                                    ? false
                                    : milestonePending
                                      ? true
                                      : useTM.currentPreviewKind === "milestone";
                                return (
                                    <SprintBoardColumn
                                        key={column.id}
                                        column={column}
                                        isMilestonePreviewActive={isMilestonePreviewActive}
                                        milestonesByTaskId={milestonesByTaskId}
                                        myself={myself}
                                        selectedMilestoneId={selectedMilestoneId}
                                        selectedTaskId={selectedTaskId}
                                        sprintNameById={sprintNameById}
                                        tasks={boardTasks[column.id] || []}
                                        teamMemberProfiles={teamMemberProfiles}
                                        quickAddSlot={
                                            column.id === quickAddColumn && isQuickAddOpen ? (
                                                <SprintBoardQuickAddCard
                                                    creatorUserId={myself.userId}
                                                    fieldRules={quickAddFieldRules}
                                                    projectTags={projectTags}
                                                    teamMemberIds={teamMemberIds}
                                                    projectId={
                                                        projectId != null
                                                            ? Number(projectId)
                                                            : null
                                                    }
                                                    onClose={closeQuickAdd}
                                                    onSubmit={handleQuickAddSubmit}
                                                />
                                            ) : null
                                        }
                                        onOpenDiagram={handleOpenDiagram}
                                        onTaskClick={handleTaskClick}
                                        onQuickAddClick={
                                            column.id === quickAddColumn &&
                                            projectId != null &&
                                            !outside
                                                ? toggleQuickAdd
                                                : undefined
                                        }
                                    />
                                );
                            })}
                        </div>
                    </DragDropContext>
                </DataState>
            </div>

            {/* Shared task-graph modal for the per-card footer trigger.
                Anchored on the card's OWN id — as every diagram caller is:
                the loader walks up the parent chain itself. Here the
                trigger only renders on root cards (parentTaskId null —
                root tasks / milestone backing rows), so the walk is a
                no-op. Page-hosted surface, so the diagram's default 9999
                layer applies (no zIndex). */}
            {diagramTask != null &&
                diagramTask.id != null &&
                (diagramTask.projectId ?? usePM.currentProject?.projectId) != null && (
                    <LazyTaskDiagram
                        myself={myself}
                        open={true}
                        rootTaskId={Number(diagramTask.id)}
                        usePM={usePM}
                        useSM={useSM}
                        useTM={useTM}
                        projectId={Number(
                            diagramTask.projectId ?? usePM.currentProject?.projectId
                        )}
                        rootLabel={`${formatTaskDisplayId(diagramTask)} · ${
                            diagramTask.title || t.tasks.diagram.untitled
                        }`}
                        onClose={() => setDiagramTask(null)}
                    />
                )}
        </>
    );
};
