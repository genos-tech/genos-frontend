import { memo, useMemo, useRef } from "react";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import { List, ListItem } from "@mui/joy";

import { navNestedListSx } from "../../../../components/ui/nav/navStyles";
import { SectionHeader } from "../../../../components/ui/nav/SectionHeader";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { SearchTeamTasksResponse } from "../../../../types/tasks";
import { MILESTONE_LIST_STATUSES } from "../../sprint-milestone/utils/sortMilestones";
import { useFilteredMilestoneIds } from "../../state/milestoneFilterStore";
import { groupRecentTasks, RecentTaskGroup } from "../../utils/groupRecentTasks";
import { Toggler } from "./common";
import { openMilestoneFromSidebar } from "./openMilestone";
import { RecentProjectGroup } from "./RecentProjectGroup";
import type { SidebarRecentsPM, SidebarRecentsSM, SidebarRecentsTM } from "./useSidebarSlices";

// The managers arrive as slices (MIP-971): this list needs the open task id and the
// milestone scope (for the highlight) and what opening a row calls, nothing else.
type RecentsListItemProps = {
    recentTasks: SearchTeamTasksResponse[];
    usePM: SidebarRecentsPM;
    useSM: SidebarRecentsSM;
    useTM: SidebarRecentsTM;
};

export const RecentsListItem = memo(function RecentsListItem(props: RecentsListItemProps) {
    const { recentTasks, usePM, useSM, useTM } = props;
    const { t } = useTranslation(withTasks);

    // Group by projectId (NOT name: same-named projects must not merge).
    const groupedTasks = useMemo(() => groupRecentTasks(recentTasks), [recentTasks]);

    // A recent milestone row is its backing task, so match the filtered milestones by that.
    const projectId = usePM.currentProject?.projectId;
    const filteredIds = useFilteredMilestoneIds(projectId, useTM.tableMilestoneFilterId);
    const milestones = projectId == null ? undefined : useSM.projectMilestones[projectId];
    const filteredMilestoneTaskIds = useMemo(
        () =>
            new Set(
                (milestones ?? []).flatMap((m) =>
                    filteredIds.has(m.milestoneId) && m.taskId != null ? [m.taskId] : []
                )
            ),
        [milestones, filteredIds]
    );

    // The managers and the click as they are now, for the milestone click that has
    // to wait for its project's milestones.
    const now = useRef({ usePM, useTM });
    now.current = { usePM, useTM };
    const lastClick = useRef(0);

    const openTask = (group: RecentTaskGroup, task: SearchTeamTasksResponse) => {
        if (group.projectId) {
            usePM.setCurrentProject({
                projectId: group.projectId,
                projectName: group.projectName,
                projectTags: [],
                systemUserId: group.systemUserId,
            });
            useTM.setCurrentPreviewTaskId(task.taskId);
            useTM.setIsTaskPreviewVisible(true);
        } else {
            console.error("Failed to set the current project");
        }
    };

    // A milestone row does what a Favorites click does: preview plus table/board scope
    // (MIP-2860). A row whose milestone cannot be found opens as a task row does.
    const openRow = async (group: RecentTaskGroup, task: SearchTeamTasksResponse) => {
        const click = ++lastClick.current;
        if (task.isMilestone !== true) return openTask(group, task);

        const isThisRow = (m: { taskId?: number | null }) => m.taskId === task.taskId;
        let milestone = useSM.projectMilestones[group.projectId]?.find(isThisRow);
        if (!milestone) {
            const before = now.current;
            const loaded = await useSM.loadMilestonesForProject(group.projectId, {
                statuses: MILESTONE_LIST_STATUSES,
            });
            // Something else was opened while this loaded: leave it there.
            const after = now.current;
            if (
                click !== lastClick.current ||
                after.usePM.currentProject?.projectId !== before.usePM.currentProject?.projectId ||
                after.useTM.currentPreviewTaskId !== before.useTM.currentPreviewTaskId ||
                after.useTM.tableMilestoneFilterId !== before.useTM.tableMilestoneFilterId
            ) {
                return;
            }
            milestone = loaded.find(isThisRow);
        }
        // The sidebar can only switch to a project it lists.
        const { currentProject, teamProjects } = now.current.usePM;
        const reachable =
            currentProject?.projectId === group.projectId ||
            teamProjects?.some((p) => p.projectId === group.projectId);
        if (!milestone || !reachable) return openTask(group, task);
        openMilestoneFromSidebar(now.current, milestone.milestoneId, group.projectId);
    };

    return (
        <ListItem sx={{ p: 0 }} nested>
            <Toggler
                defaultExpanded={false}
                storageKey="recents"
                renderToggle={({ open, setOpen }) => (
                    <SectionHeader
                        as="div"
                        expanded={open}
                        icon={<AccessTimeIcon />}
                        label={t.tasks.sidebar.recents}
                        onToggleExpanded={() => setOpen(!open)}
                    />
                )}
            >
                <List sx={navNestedListSx}>
                    {groupedTasks.map((group) => (
                        <RecentProjectGroup
                            key={`project-group-${group.projectId}`}
                            filteredMilestoneTaskIds={filteredMilestoneTaskIds}
                            group={group}
                            selectedTaskId={useTM.currentPreviewTaskId}
                            onOpenTask={(g, task) => void openRow(g, task)}
                        />
                    ))}
                </List>
            </Toggler>
        </ListItem>
    );
});
