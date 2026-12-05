import { memo, useMemo } from "react";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import { List, ListItem } from "@mui/joy";

import { navNestedListSx } from "../../../../components/ui/nav/navStyles";
import { SectionHeader } from "../../../../components/ui/nav/SectionHeader";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { SearchTeamTasksResponse } from "../../../../types/tasks";
import { useFilteredMilestoneIds } from "../../state/milestoneFilterStore";
import { groupRecentTasks, RecentTaskGroup } from "../../utils/groupRecentTasks";
import { Toggler } from "./common";
import { RecentProjectGroup } from "./RecentProjectGroup";
import type { SidebarRecentsPM, SidebarRecentsSM, SidebarRecentsTM } from "./useSidebarSlices";

// The managers arrive as slices (MIP-971): this list needs the open task id (for
// the highlight) and three setters, nothing else.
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
                            onOpenTask={openTask}
                        />
                    ))}
                </List>
            </Toggler>
        </ListItem>
    );
});
