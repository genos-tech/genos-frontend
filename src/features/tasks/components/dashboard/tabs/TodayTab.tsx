import { useAuth } from "../../../../../context/authState";
import type { TaskManagementState } from "../../../../../hooks/tasks/useTaskManagement";
import type { UserProps } from "../../../../../types/admin";
import type { ProjectProps } from "../../../../../types/tasks";
import { TodayAgentsCard } from "../../../../today/TodayAgentsCard";
import { TodayBriefing } from "../../../../today/TodayBriefing";
import { useAgentsToday } from "../../../../today/useAgentsToday";
import { useQuickActionView, useTodayQuickActions } from "../../../../today/useTodayQuickActions";
import { isClosingStatus, useChangeStatus } from "../../../quickStatus/useQuickStatusChange";
import type { TaskHomeData } from "../useTaskHomeData";

type TodayTabProps = Pick<TaskHomeData, "todayView"> & {
    useTM: TaskManagementState;
    myself: UserProps;
    projects: ProjectProps[];
};

/** The Today tab: the briefing, with "Mark done" / "Move to tomorrow" on the member's own rows (MIP-1992). */
export const TodayTab = ({ todayView, useTM, myself, projects }: TodayTabProps) => {
    const { accessToken } = useAuth();
    const { view } = useQuickActionView(todayView);
    const onAction = useTodayQuickActions({
        useTM,
        localDate: todayView.data?.window.localDate,
        data: todayView.data,
        projects,
    });
    const changeStatus = useChangeStatus();
    // "Your agents today" (MIP-2004): one request, and no card at all without agent activity.
    const agents = useAgentsToday(accessToken, myself.teamId, myself.userId);
    return (
        <TodayBriefing
            extra={<TodayAgentsCard data={agents} />}
            view={view}
            onAction={onAction}
            onStatus={(task, next, statusName, source) => {
                if (task.projectId == null) return;
                // A closing status takes the row off Today with Undo, like "Mark done".
                if (isClosingStatus(next.category)) {
                    onAction(task, "done", { next, statusName });
                    return;
                }
                changeStatus({
                    taskId: task.taskId,
                    projectId: task.projectId,
                    next,
                    loaded: {
                        category: task.status ?? "",
                        customStatusId: task.customStatusId ?? null,
                    },
                    label: `${task.displayId} ${task.title}`,
                    statusName,
                    source,
                });
            }}
        />
    );
};
