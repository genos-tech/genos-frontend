import { useEffect, useRef, useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import { Box, Button, Input, List, ListItem, ListItemButton, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Virtuoso } from "react-virtuoso";
import { Socket } from "socket.io-client";

import { AvatarWithStatus } from "../../../../../components/ui/avatars/avatarWithStatus";
import { DataState } from "../../../../../components/ui/feedback/DataState";
import { ErrorState } from "../../../../../components/ui/feedback/ErrorState";
import { Spinner } from "../../../../../components/ui/feedback/Skeleton";
import { useAuth } from "../../../../../context/authState";
import { ChatManagementState } from "../../../../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../../../../hooks/common/UrlLinkModalContext";
import { useLatestRef } from "../../../../../hooks/common/useLatestRef";
import type { ProjectManagementState } from "../../../../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../hooks/common/useUIStateManagement";
import { TaskManagementState } from "../../../../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { UserProps } from "../../../../../types/admin";
import { TaskProps } from "../../../../../types/tasks";
import { joinOpenLanding, useTaskOpenLanding } from "../../../hooks/TaskOpenLandingContext";
import { useIsOutsideProject } from "../../../hooks/useIsOutsideProject";
import { cachedTaskViewOf } from "../../../services/cachedTaskDraw";
import {
    ACTIVE_CHILD_STATUSES,
    HIDDEN_CHILD_STATUSES,
    isScopedChildTasks,
} from "../../../services/childTaskStatuses";
import { createQuickTask } from "../../../services/createQuickTask";
import { loadSpecificChildTasks } from "../../../services/loadSpecificChildTasks";
import {
    emitTasksBulkChanged,
    emitTaskTouched,
    onTasksBulkChanged,
    onTaskTouched,
} from "../../../services/taskEvents";
import { TaskIdText } from "../../card";
import { StatusLabel } from "../../meta/StatusLabel";
import { TaskRowMoreTags, TaskRowTags } from "./TaskRowTags";

// A list this long is windowed (MIP-1985): a milestone with ~800 tasks drew ~590 rows (8,800 DOM nodes)
// inside this 300px scroller. Shorter lists keep the plain markup.
export const VIRTUALIZE_SUBTASKS_AT = 50;
const SUBTASKS_MAX_HEIGHT = 300;

type TaskSubTasksBlockProps = {
    SectionHeader: React.ComponentType<{ children: React.ReactNode; isDark: boolean }>;
    useTEM: TeamManagementState;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    currentTaskContent: TaskProps;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    useTM: TaskManagementState;
    usePM?: ProjectManagementState;
    // Drawn above the section, and hidden with it.
    leading?: React.ReactNode;
    // When true, child tasks are loaded regardless of whether
    // `useTM.currentPreviewTaskId` matches `currentTaskContent.id`.
    // Use this for milestone preview where the milestone state lives
    // under `currentPreviewMilestoneId` instead.
    forceLoad?: boolean;
    // Section title and button label override. Milestones render this
    // as "Tasks in this milestone" / "Task" while normal tasks keep
    // the default "Sub Tasks" / "Sub Task".
    title?: string;
    buttonLabel?: string;
    emptyText?: string;
    // Set when rendering inside the UrlLinkModal (threaded from
    // ModalTaskView / ModalMilestoneView via TaskPreview). Child rows
    // then re-target the modal via openModalByHref instead of setting
    // the host page's global preview id — which the modal ignores, so
    // without this, clicking a sub-task in the modal did nothing.
    hostZIndex?: number;
};
/** The sub-task list kept on this device, in the shape the block holds it. */
const cachedChildren = (taskId: number | undefined) => {
    const answer = cachedTaskViewOf(taskId)?.childTasks;
    if (!answer) return null;
    if (!isScopedChildTasks(answer)) return { rows: answer, hidden: 0, all: true };
    const hidden = HIDDEN_CHILD_STATUSES.reduce((n, s) => n + (answer.statusCounts?.[s] ?? 0), 0);
    return { rows: answer.tasks, hidden, all: false };
};

/** Not drawn for a person outside the project: its sub tasks are not theirs to read or add. */
export const TaskSubTasksBlock = (props: TaskSubTasksBlockProps) => {
    const outside = useIsOutsideProject(
        props.currentTaskContent.project?.projectId,
        props.usePM?.teamProjects
    );
    if (outside) return null;
    return (
        <>
            {props.leading}
            <SubTasksSection {...props} />
        </>
    );
};

const SubTasksSection = (props: TaskSubTasksBlockProps) => {
    const { t } = useTranslation(withTasks);
    const {
        SectionHeader,
        useTEM,
        socket,
        myself,
        setMyself,
        currentTaskContent,
        useUISM,
        useCM,
        useTM,
        forceLoad = false,
        title = t.tasks.subTasks.title,
        buttonLabel = t.tasks.subTasks.buttonLabel,
        emptyText = t.tasks.subTasks.emptyText,
        hostZIndex,
    } = props;
    const { accessToken } = useAuth();
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const urlLinkModal = useUrlLinkModal();
    const [childTasks, setChildTasks] = useState<TaskProps[]>([]);
    // What the last child-list request said, and for which task: "ok" (the list, possibly
    // empty) or "failed". Until the current task has an answer the block is LOADING, and
    // only an answer of "ok" with no rows may say "No sub tasks yet": a failed request is
    // not an empty list (MIP-1308).
    const [childLoad, setChildLoad] = useState<{ key: string; failed: boolean } | null>(null);
    // The task the rows in `childTasks` belong to: a failure never keeps another task's rows,
    // and another task's rows are not drawn while this one's list is loading.
    const [childrenOf, setChildrenOf] = useState<string | null>(null);
    const childrenOfRef = useRef<string | null>(null);
    // MIP-1994: the first request carries only the active statuses; the Closed (and Deleted)
    // sub-tasks, usually most of a big milestone, are fetched when the user asks for them.
    // `hiddenCount` is the server's count of them; `showHidden` is per task.
    const [showHidden, setShowHidden] = useState(false);
    const [hiddenCount, setHiddenCount] = useState(0);
    const [hiddenLoaded, setHiddenLoaded] = useState(false);
    const openLanding = useTaskOpenLanding();

    // Inline quick-create state. The button up top toggles `isQuickAdding`;
    // when on, an inline title input takes its place. Enter on a non-empty
    // trimmed value POSTs a title-only task, refetches the child list, and
    // keeps focus so the user can type-Enter-type-Enter through several
    // sub-tasks without re-clicking. Escape (or blur with an empty value)
    // hides the input and restores the button.
    const [isQuickAdding, setIsQuickAdding] = useState(false);
    const [quickTitle, setQuickTitle] = useState("");
    const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);
    const [quickError, setQuickError] = useState<string | null>(null);

    // Mirror the loaded child ids so the touched-event listener can tell
    // whether an "update" concerns a subtask we're currently showing,
    // without re-subscribing every time the list changes.
    const childTaskIdsRef = useRef<Set<number>>(new Set());
    useEffect(() => {
        childTaskIdsRef.current = new Set(
            childTasks.map((c) => c.id).filter((id): id is number => id != null)
        );
    }, [childTasks]);

    // External refresh signal via the `genos:task-touched` bus; the local
    // quick-add path refetches directly and doesn't need this.
    const [childRefreshNonce, setChildRefreshNonce] = useState(0);
    useEffect(() => {
        const parentTaskId = currentTaskContent.id;
        if (parentTaskId == null) return;
        return onTaskTouched(({ taskId, kind }) => {
            // A subtask was added / moved / reparented under this parent.
            if (kind === "children" && taskId === parentTaskId) {
                setChildRefreshNonce((n) => n + 1);
                return;
            }
            // A subtask currently shown here was edited elsewhere (its own
            // preview, a modal task view, or another client) — refetch so
            // its row (status, title, assignee) reflects the change right
            // away instead of after a reload. The load path's cache is
            // invalidated on "update" too (see loadSpecificChildTasks), so
            // this refetch hits fresh data.
            if (kind === "update" && childTaskIdsRef.current.has(taskId)) {
                setChildRefreshNonce((n) => n + 1);
            }
        });
    }, [currentTaskContent.id]);

    // A project move is the one change this block cannot hear about on
    // the touched bus: that event names a single task, and which tasks
    // travelled with a move is known only to the server. The bulk signal
    // fires for the source and the destination once the move has landed —
    // which is exactly when the list this block loaded mid-move (empty,
    // because it asked under the destination project before the server had
    // moved anything there) has to be asked for again. Scoped to our own
    // project so the two emits of a single move cost one refetch.
    useEffect(() => {
        const ownProjectId = currentTaskContent.project?.projectId;
        return onTasksBulkChanged(({ projectId }) => {
            if (projectId != null && ownProjectId != null && projectId !== ownProjectId) return;
            setChildRefreshNonce((n) => n + 1);
        });
    }, [currentTaskContent.project?.projectId]);

    // Read by the load below without re-running it.
    const childLoadRef = useLatestRef({
        myself,
        accessToken,
        openLanding,
        currentPreviewTaskId: useTM.currentPreviewTaskId,
    });
    const projectId = currentTaskContent.project?.projectId;
    useEffect(() => {
        const { myself, accessToken, openLanding, currentPreviewTaskId } = childLoadRef.current;
        // Cancelled-flag guard: slow child-task responses for an old
        // taskId must not overwrite the freshly-selected task's
        // sub-tree when the user click-storms cards faster than the
        // backend round-trip.
        let cancelled = false;
        // Load when either the row is the active task preview, or
        // the parent explicitly opted in via `forceLoad` (milestone
        // preview, where `currentPreviewTaskId` is intentionally
        // -1).
        const shouldLoad =
            projectId !== undefined &&
            currentTaskContent.id != null &&
            (forceLoad || currentPreviewTaskId === currentTaskContent.id);
        // Inside a task preview the list lands together with the preview's
        // other loaders (see taskOpenLanding.ts); anywhere else the ticket
        // writes at once.
        const ticket = shouldLoad
            ? joinOpenLanding(openLanding, Number(currentTaskContent.id), "children")
            : null;
        (async () => {
            if (!ticket) return;
            const key = `${currentTaskContent.id}:${projectId!}`;
            const answer = await loadSpecificChildTasks(
                myself,
                projectId!,
                currentTaskContent.id!,
                accessToken,
                showHidden
                    ? [...ACTIVE_CHILD_STATUSES, ...HIDDEN_CHILD_STATUSES]
                    : ACTIVE_CHILD_STATUSES
            );
            // A scoped answer is `{ tasks, statusCounts }`; an older server answers the bare list.
            const result = isScopedChildTasks(answer) ? answer.tasks : answer;
            const hidden = isScopedChildTasks(answer)
                ? HIDDEN_CHILD_STATUSES.reduce((n, s) => n + (answer.statusCounts?.[s] ?? 0), 0)
                : 0;
            ticket.land(() => {
                if (cancelled) return;
                if (result === undefined) {
                    // The request failed (the loader says so with `undefined`; a real
                    // answer is an array). Keep this task's rows, drop another task's.
                    if (childrenOfRef.current !== key) {
                        childrenOfRef.current = key;
                        setChildrenOf(key);
                        setChildTasks([]);
                    }
                    setChildLoad({ key, failed: true });
                    return;
                }
                childrenOfRef.current = key;
                setChildrenOf(key);
                setChildTasks(result?.length ? result : []);
                setHiddenCount(hidden);
                setHiddenLoaded(showHidden || !isScopedChildTasks(answer));
                setChildLoad({ key, failed: false });
            });
        })();
        return () => {
            cancelled = true;
            ticket?.cancel();
        };
        // Depend on the task/project ids, not the `currentTaskContent`
        // object: regular mode passes `tmpCurrentTaskContent`, whose
        // identity changes on every keystroke, and milestone mode
        // rebuilds `taskContentLike` on team-roster polls — both caused
        // a /task/childTasks/ refetch storm for an unchanged task.
    }, [currentTaskContent.id, projectId, forceLoad, childRefreshNonce, showHidden, childLoadRef]);

    // Another task starts with its Closed sub-tasks hidden again.
    useEffect(() => {
        const cached = cachedChildren(currentTaskContent.id);
        setShowHidden(false);
        setHiddenCount(cached?.hidden ?? 0);
        setHiddenLoaded(cached?.all ?? false);
    }, [currentTaskContent.id]);

    // Reset the quick-add UI when the user navigates between preview
    // cards. Without this, an open input on task A would survive a click
    // to task B and dump the next Enter into B's child set.
    useEffect(() => {
        setIsQuickAdding(false);
        setQuickTitle("");
        setQuickError(null);
    }, [currentTaskContent.id]);

    // Mirrors the load effect's own gate, so "loading" is only claimed for a task that loads.
    const loadsChildren =
        currentTaskContent.project != null &&
        currentTaskContent.id != null &&
        (forceLoad || useTM.currentPreviewTaskId === currentTaskContent.id);
    const loadKey = loadsChildren
        ? `${currentTaskContent.id}:${currentTaskContent.project!.projectId}`
        : null;
    // A task drawn from this device: its sub-tasks are in the first render of it (MIP-3000).
    // Set while rendering, so React redoes this block before anything is on screen.
    if (loadKey !== null && childrenOf !== loadKey) {
        const cached = cachedChildren(currentTaskContent.id);
        if (cached) {
            childrenOfRef.current = loadKey;
            setChildrenOf(loadKey);
            setChildTasks(cached.rows);
            setHiddenCount(cached.hidden);
            setHiddenLoaded(cached.all);
            setChildLoad({ key: loadKey, failed: false });
        }
    }
    const childAnswer = loadKey !== null && childLoad?.key === loadKey ? childLoad : null;
    const loadingChildren = loadKey !== null && childAnswer === null;
    const childrenFailed = childAnswer?.failed === true;
    // Rows only count as "something to show" for the task they belong to.
    const hasChildRows = childTasks.length > 0 && (loadKey === null || childrenOf === loadKey);

    // The "show closed" button waits for this task's answer, so it never names another task's count.
    const hasChildRowsOrEmpty = childAnswer !== null && !childrenFailed;

    const submitQuickTask = async () => {
        const trimmed = quickTitle.trim();
        if (trimmed === "") return;
        if (
            currentTaskContent.id == null ||
            currentTaskContent.rootTaskId == null ||
            currentTaskContent.project == null
        ) {
            return;
        }
        // Same milestone-inheritance the legacy onClick used: a quick
        // sub-task under a milestone backing row inherits that milestone's
        // id; a sub-task under a regular task in a milestone chain inherits
        // the chain's milestoneId (null when outside a milestone).
        const inheritedMilestoneId: number | null = currentTaskContent.milestoneId ?? null;

        setIsSubmittingQuick(true);
        setQuickError(null);
        try {
            await createQuickTask({
                myself,
                accessToken,
                projectId: currentTaskContent.project.projectId,
                title: trimmed,
                parentTaskId: currentTaskContent.id,
                rootTaskId: currentTaskContent.rootTaskId,
                milestoneId: inheritedMilestoneId,
            });
            // Refetch through the load effect (children event → nonce
            // bump) so the appended row carries every server-derived
            // field (displayId, project_task_number, etc.) without a
            // manual snake→camel map — and any other mounted sub-task
            // block for the same parent refreshes too.
            emitTaskTouched(currentTaskContent.id, "children");
            // Refresh the task's own project so an open table/board picks up
            // the new row too (cheap: the Redis-cached GetProjectTasksView is
            // invalidated by signal). Not through `isNewTaskCreated`: that
            // reload follows `localStorage.lastProjectId`, which can name
            // another project (MIP-1335).
            emitTasksBulkChanged(currentTaskContent.project.projectId);
            // Clear the input but keep it open + focused for the next
            // rapid add. Power-user pattern.
            setQuickTitle("");
        } catch {
            setQuickError(t.tasks.subTasks.quickAddError);
        } finally {
            setIsSubmittingQuick(false);
        }
    };

    const cancelQuickAdd = () => {
        setIsQuickAdding(false);
        setQuickTitle("");
        setQuickError(null);
    };

    const renderChildRow = (
        {
            assignee,
            project,
            id,
            displayId,
            title,
            status,
            customStatusId,
            tags,
        }: (typeof childTasks)[number],
        index: number
    ) => (
        <ListItem key={`listitem-${id}-${index}`}>
            {/* Sub-tasks can be unassigned: with no `avatarUser`, AvatarWithStatus draws the
                empty avatar. */}
            <AvatarWithStatus
                avatarUser={assignee ? useTEM.teamMemberProfiles[assignee.userId] : undefined}
                isYou={!!assignee && myself.userId === assignee.userId}
                myself={myself}
                setMyself={setMyself}
                showPulseDot={false}
                socket={socket}
                useCM={useCM}
                useUISM={useUISM}
            />
            <ListItemButton
                sx={{
                    marginLeft: "10px",
                    // Lets the title shrink and truncate instead of the row growing past the
                    // pane (MIP-2176).
                    minWidth: 0,
                }}
                onClick={() => {
                    if (!project?.projectId || !id) {
                        console.error("Failed to set the current project");
                        return;
                    }
                    // Modal-hosted → re-target
                    // the modal; the global
                    // preview id would change
                    // the page BEHIND it.
                    if (hostZIndex != null && urlLinkModal) {
                        urlLinkModal.openModalByHref(
                            `/workspace/tasks/project/${project.projectId}/task/${id}`
                        );
                        return;
                    }
                    useTM.setCurrentPreviewTaskId(id);
                }}
            >
                <TaskIdText
                    key={`id-chip-${id}-${index}`}
                    copyable={false}
                    task={{ id, displayId }}
                />
                <Box key={`status-chip-${id}-${index}`} sx={{ mx: "5px" }}>
                    <StatusLabel
                        customStatusId={customStatusId}
                        projectId={project?.projectId}
                        status={status.status}
                    />
                </Box>
                <Typography
                    sx={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        flex: 1, // takes what the capped tag chips leave
                        minWidth: "7ch", // the title keeps its room; the chips shrink first
                    }}
                    noWrap
                >
                    {`${title}`}
                </Typography>
                <TaskRowTags tags={tags} taskId={id} />
            </ListItemButton>
            {/* A sibling of the row button, not inside it: a button in a button is invalid. */}
            <TaskRowMoreTags tags={tags} />
        </ListItem>
    );

    return (
        <>
            <Stack
                direction="row"
                spacing={0}
                sx={{ alignItems: "center", justifyContent: "space-between", pb: 0.5 }}
            >
                <SectionHeader isDark={isDark}>{title}</SectionHeader>
                <Button
                    size="sm"
                    startDecorator={<AddIcon sx={{ fontSize: "18px" }} />}
                    onClick={() => {
                        if (
                            currentTaskContent.id !== undefined &&
                            currentTaskContent.rootTaskId != null
                        ) {
                            // When the parent is a milestone (or a task
                            // already inside a milestone chain), inherit
                            // its milestoneId so the child task lands in
                            // the same milestone context. The CreateTaskForm
                            // uses this to hide the Milestone toggle and
                            // pre-select the milestone in the picker.
                            const inheritedMilestoneId: number | null =
                                currentTaskContent.isMilestone === true
                                    ? (currentTaskContent.milestoneId ?? null)
                                    : (currentTaskContent.milestoneId ?? null);
                            useTM.setIsCreatingTask({
                                flag: true,
                                parentTaskId: currentTaskContent.id,
                                rootTaskId: currentTaskContent.rootTaskId,
                                creationKind: "task",
                                milestoneId: inheritedMilestoneId,
                            });

                            // Close task-home when creating a sub task.
                            useTM.setIsTaskTableVisible(false);
                        } else {
                            console.error("Task ID nod defined error.");
                        }
                    }}
                >
                    {buttonLabel}
                </Button>
            </Stack>

            <DataState
                error={childrenFailed}
                hasData={hasChildRows}
                loading={loadingChildren}
                size="xs"
                skeleton={null}
                errorState={{
                    title: t.tasks.subTasks.loadFailed,
                    onRetry: () => {
                        setChildLoad(null);
                        setChildRefreshNonce((n) => n + 1);
                    },
                    "data-error": "sub-tasks",
                }}
            >
                {childTasks.length > 0 && (
                    <Stack
                        className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                        direction="row"
                        sx={{
                            width: "100%",
                            minHeight: "40px",
                            maxHeight: "300px",
                            overflowY: "scroll",
                        }}
                    >
                        <ListItem sx={{ width: "100%" }} nested>
                            <List sx={{ gap: 0.5 }}>
                                {childTasks.length >= VIRTUALIZE_SUBTASKS_AT ? (
                                    <Virtuoso
                                        data={childTasks}
                                        defaultItemHeight={44}
                                        style={{ height: SUBTASKS_MAX_HEIGHT }}
                                        computeItemKey={(index, child) =>
                                            `listitem-${child.id}-${index}`
                                        }
                                        itemContent={(index, child) => (
                                            <Box sx={{ pb: 0.5 }}>
                                                {renderChildRow(child, index)}
                                            </Box>
                                        )}
                                    />
                                ) : (
                                    childTasks.map(renderChildRow)
                                )}
                            </List>
                        </ListItem>
                    </Stack>
                )}

                {childTasks.length === 0 && hiddenCount === 0 && (
                    <Typography level="body-sm" sx={{ mb: 2, textAlign: "center" }}>
                        {emptyText}
                    </Typography>
                )}
            </DataState>
            {hiddenCount > 0 && !hiddenLoaded && hasChildRowsOrEmpty && (
                <Button
                    color="neutral"
                    data-testid="sub-tasks-show-hidden"
                    loading={showHidden}
                    size="sm"
                    sx={{ alignSelf: "flex-start", mb: 1 }}
                    variant="plain"
                    onClick={() => setShowHidden(true)}
                >
                    {t.tasks.subTasks.showHidden.replace("{count}", String(hiddenCount))}
                </Button>
            )}
            {/* A refresh that failed after rows were shown keeps them (DataState ignores the
                error then): say the list may be stale, with a way to ask again. */}
            {childrenFailed && hasChildRows && (
                <ErrorState
                    data-error="sub-tasks-stale"
                    size="xs"
                    title={t.tasks.subTasks.loadFailed}
                    onRetry={() => {
                        setChildLoad(null);
                        setChildRefreshNonce((n) => n + 1);
                    }}
                />
            )}

            {/* Quick Task row. Always visible at the bottom regardless of
                whether the list above has items or is empty. Collapsed:
                a subtle "+ Quick Task" row that mirrors the look of the
                child task rows above. Expanded: an inline title input
                that creates a title-only task on Enter and immediately
                refetches the list so the new row appears above. */}
            <Box sx={{ mt: 1 }}>
                {!isQuickAdding ? (
                    <ListItemButton
                        sx={{
                            borderRadius: "8px",
                            border: "1px dashed",
                            borderColor: isDark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.15)",
                            color: isDark ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.6)",
                            gap: 1,
                            py: 0.75,
                            px: 1.25,
                            transition: "all 0.15s ease",
                            "&:hover": {
                                borderColor: isDark
                                    ? "rgba(var(--gp-brandalt-400-rgb), 0.6)"
                                    : "rgba(var(--gp-brand-700-rgb), 0.5)",
                                color: isDark ? "var(--gp-brandalt-400)" : "var(--gp-brand-700)",
                                backgroundColor: isDark
                                    ? "rgba(var(--gp-brand-700-rgb), 0.06)"
                                    : "rgba(var(--gp-brand-700-rgb), 0.04)",
                            },
                        }}
                        onClick={() => {
                            if (
                                currentTaskContent.id == null ||
                                currentTaskContent.rootTaskId == null
                            ) {
                                console.error("Task ID not defined error.");
                                return;
                            }
                            setQuickError(null);
                            setQuickTitle("");
                            setIsQuickAdding(true);
                        }}
                    >
                        <AddIcon sx={{ fontSize: "18px" }} />
                        <Typography level="body-sm" sx={{ fontWeight: 500, color: "inherit" }}>
                            {t.tasks.subTasks.quickAddLabel}
                        </Typography>
                    </ListItemButton>
                ) : (
                    <Stack direction="column" spacing={0.5}>
                        <Input
                            disabled={isSubmittingQuick}
                            endDecorator={isSubmittingQuick ? <Spinner /> : null}
                            placeholder={t.tasks.subTasks.quickAddPlaceholder}
                            size="sm"
                            sx={{ borderRadius: "8px" }}
                            value={quickTitle}
                            slotProps={{
                                input: {
                                    "aria-label": t.tasks.subTasks.quickAddPlaceholder,
                                },
                            }}
                            autoFocus
                            onBlur={() => {
                                // Blur with an empty input cancels. If the
                                // user typed something, keep the input open
                                // so a misclick doesn't drop their draft.
                                if (quickTitle.trim() === "" && !isSubmittingQuick) {
                                    cancelQuickAdd();
                                }
                            }}
                            onChange={(e) => {
                                setQuickTitle(e.target.value);
                                if (quickError) setQuickError(null);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !isSubmittingQuick) {
                                    e.preventDefault();
                                    void submitQuickTask();
                                } else if (e.key === "Escape" && !isSubmittingQuick) {
                                    e.preventDefault();
                                    cancelQuickAdd();
                                }
                            }}
                        />
                        {quickError && (
                            <Typography level="body-xs" sx={{ color: "danger.500", px: 0.5 }}>
                                {quickError}
                            </Typography>
                        )}
                    </Stack>
                )}
            </Box>
        </>
    );
};
