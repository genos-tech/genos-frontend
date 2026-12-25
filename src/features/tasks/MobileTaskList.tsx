import { useEffect, useMemo, type RefObject } from "react";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import { Box, Stack, Typography } from "@mui/joy";

import { TaskCard } from "./components/card";
import { effectiveStatusOf, selectAncestorVerdicts } from "./utils/closedByAncestor";
import { useRenderOnScroll } from "./utils/renderOnScroll";

import { FAB_CLEARANCE_VAR } from "../../components/layout/spotlightFabPosition";
import { DataState } from "../../components/ui/feedback/DataState";
import { SkeletonRows } from "../../components/ui/feedback/Skeleton";
import { ProjectManagementState } from "../../hooks/common/useProjectManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { useTranslation } from "../../i18n";
import { withTasks } from "../../i18n/sections/tasks";
import { useSyncFailure, useTasksSyncFailure } from "../../services/syncStatus";
import { TaskTableProps } from "../../types/tasks";
import { AppWaiting } from "../webPart/AppWaiting";
import { waitsLikeApp } from "../webPart/waitingState";
import { isFinishedStatus } from "./meta/taskStatuses";

type MobileTaskListProps = {
    usePM: ProjectManagementState;
    useTM: TaskManagementState;
};

// Vertical card list — mobile replacement for the desktop
// DraggableTaskTable (16 sortable/draggable columns). Each card is the shared
// TaskCard (MIP-1124), which shows the most-load-bearing fields only: title,
// status, priority, assignee, due date, milestone flag, tags. Tapping a card
// opens the task preview overlay.
export const MobileTaskList = ({ usePM, useTM }: MobileTaskListProps) => {
    const { t } = useTranslation(withTasks);
    const projectId = usePM.currentProject?.projectId;
    const sync = useTasksSyncFailure(projectId);
    const projectsSync = useSyncFailure("projects");
    // In the phone app, the first wait of the project's screen looks as the app's own.
    const waiting = waitsLikeApp() ? <AppWaiting /> : <SkeletonRows count={5} />;

    // Project-scoped, top-level rows. Closed and Deleted are hidden —
    // an "active work" view by default; reopening or re-listing is a
    // desktop concern. A row whose milestone is Closed or Deleted is hidden
    // too, whatever its own status says (MIP-1389).
    //
    // A milestone picked in the sidebar narrows the list, as it does the desktop
    // table (MIP-2875): the milestone's own row and the tasks directly in it.
    // A second tap on the sidebar row lifts the scope. A finished milestone picked
    // there lists its history, as on desktop.
    const scopeId = useTM.tableMilestoneFilterId;
    const backing = useMemo(
        () =>
            scopeId == null
                ? undefined
                : useTM.allTasks.find((t) => t.isMilestone === true && t.milestoneId === scopeId),
        [useTM.allTasks, scopeId]
    );
    // A finished milestone's rows may not be loaded yet (the first load asks for ongoing
    // statuses only), its own row included.
    const finishedScope = backing != null && isFinishedStatus(backing.status);
    const needsHistory = scopeId != null && (backing == null || finishedScope);
    const { ensureProjectStatuses } = useTM;
    useEffect(() => {
        if (projectId && needsHistory) void ensureProjectStatuses(projectId, null);
        // Keyed on what is asked for; the loader's identity changes every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId, needsHistory, scopeId]);

    const tasks = useMemo<TaskTableProps[]>(() => {
        if (!projectId) return [];
        const verdicts = selectAncestorVerdicts(useTM.allTasks);
        const backingId = backing?.id ?? null;
        const inView = (t: TaskTableProps) => {
            if (scopeId == null) return t.parentTaskId == null;
            const underBacking = backingId != null && String(t.parentTaskId) === String(backingId);
            return underBacking || (t.parentTaskId == null && t.milestoneId === scopeId);
        };
        return useTM.allTasks.filter(
            (t) =>
                t.projectId === projectId &&
                inView(t) &&
                effectiveStatusOf(t, verdicts) !== "Deleted" &&
                (finishedScope || !isFinishedStatus(effectiveStatusOf(t, verdicts)))
        );
    }, [useTM.allTasks, projectId, scopeId, backing, finishedScope]);

    // A project can have hundreds of cards, and drawing them all at once holds a phone for
    // seconds: draw the first ones and add more as the list is scrolled (MIP-3743).
    const { limit, onScroll, scroller } = useRenderOnScroll(tasks.length);

    const openTask = (taskId: string | null) => {
        if (!taskId) return;
        const idNum = Number(taskId);
        if (!Number.isFinite(idNum)) return;
        useTM.setCurrentPreviewTaskId(idNum);
        useTM.setIsTaskPreviewVisible(true);
    };

    if (!projectId) {
        // The project list never loaded: "pick a project" would send them to an empty list (MIP-1298).
        if (projectsSync.failed) {
            return (
                <DataState
                    hasData={false}
                    loading={projectsSync.retrying}
                    skeleton={waiting}
                    errorState={{
                        "data-error": "mobile-no-project",
                        onRetry: projectsSync.retry,
                        title: t.common.feedback.sync.projectsFailed,
                    }}
                    error
                />
            );
        }
        return (
            <Box sx={{ p: 3, textAlign: "center" }}>
                <Typography level="body-sm" sx={{ opacity: 0.7 }}>
                    {t.tasks.mobile.pickProject}
                </Typography>
            </Box>
        );
    }

    if (tasks.length === 0) {
        // A failed refresh is not "no open tasks" (MIP-1298).
        return (
            <DataState
                error={sync.failed}
                hasData={false}
                loading={sync.retrying || (sync.loading && useTM.allTasks.length === 0)}
                skeleton={waiting}
                empty={{
                    "data-empty": "mobile-tasks",
                    icon: <AssignmentRoundedIcon />,
                    title: t.tasks.mobile.noOpenTasks,
                }}
                errorState={{
                    "data-error": "mobile-tasks",
                    onRetry: sync.retry,
                    title: t.common.feedback.sync.tasksFailed,
                }}
            />
        );
    }

    return (
        <Stack
            ref={scroller as RefObject<HTMLDivElement>}
            spacing={1}
            sx={{
                p: 1,
                // Room under the last card for the floating "Open Genos"
                // button on a phone (0 elsewhere): MIP-1404.
                pb: `calc(8px + var(${FAB_CLEARANCE_VAR}, 0px))`,
                overflowY: "auto",
                flex: 1,
                minHeight: 0,
            }}
            onScroll={onScroll}
        >
            {tasks.slice(0, limit).map((task) => (
                <TaskCard
                    key={task.id ?? task.title}
                    dueWhenEmpty={false}
                    task={task}
                    showStatus
                    onOpen={() => openTask(task.id)}
                />
            ))}
        </Stack>
    );
};
