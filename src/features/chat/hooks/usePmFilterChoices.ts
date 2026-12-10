import { useCallback, useMemo } from "react";

import type { ProjectManagementState } from "../../../hooks/common/useProjectManagement";
import type { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import type { SprintMilestoneManagementState } from "../../../hooks/tasks/useSprintMilestoneManagement";
import type { ChatProps, ThreadProps } from "../../../types/chat";
import type { ProjectStatusDef } from "../../../types/tasks";
import {
    selectVisibleMilestones,
    selectVisibleSprints,
} from "../../tasks/sprint-milestone/utils/sortMilestones";
import type { PmFilterChoices } from "../components/pmFilter/PmFilterPanel";

type Args = {
    chat: ChatProps | ThreadProps | null | undefined;
    /** `useChatProjectId(chat)`. */
    projectId: number | null;
    usePM: Pick<ProjectManagementState, "teamProjects">;
    statusRows: readonly ProjectStatusDef[];
    useTEM: TeamManagementState;
    /** Absent where the host has no sprint and milestone state (a modal, say): those two choices
     *  are then not offered. */
    useSM?: SprintMilestoneManagementState;
};

const NONE: never[] = [];

/** What Customize lists, for the project of this chat, and a way to have it loaded. */
export const usePmFilterChoices = ({
    chat,
    projectId,
    statusRows,
    useTEM,
    useSM,
    usePM,
}: Args) => {
    // A chat's own `project` carries no tags (the adapter leaves them empty): the project list does.
    const tags =
        usePM.teamProjects?.find((p) => p.projectId === projectId)?.projectTags ??
        chat?.project?.projectTags;
    const milestonesOf = projectId != null ? useSM?.projectMilestones[projectId] : undefined;
    const sprintsOf = projectId != null ? useSM?.projectSprints[projectId] : undefined;
    const teamMembers = useTEM.teamMembers;

    const choices = useMemo<PmFilterChoices>(() => {
        const sprints = selectVisibleSprints(sprintsOf ?? NONE);
        const milestones = selectVisibleMilestones(milestonesOf ?? NONE, sprintsOf ?? NONE);
        return {
            statuses: statusRows,
            tags: (tags ?? NONE).map((t) => ({ name: t.tagName, color: t.tagColor })),
            members: teamMembers.map((m) => ({ id: m.userId, name: m.userName })),
            // A list this chat has not got is not offered, rather than offered empty.
            milestones:
                useSM && milestones.length
                    ? milestones.map((m) => ({ id: m.milestoneId, title: m.title }))
                    : null,
            sprints:
                useSM && sprints.length
                    ? sprints.map((s) => ({
                          id: s.sprintId,
                          name: s.name,
                          startDate: s.startDate,
                          endDate: s.endDate,
                      }))
                    : null,
        };
    }, [statusRows, tags, teamMembers, milestonesOf, sprintsOf, useSM]);

    const loadMilestonesForProject = useSM?.loadMilestonesForProject;
    const loadSprintsForProject = useSM?.loadSprintsForProject;
    /** Milestones and sprints load with the task screens; opening Customize here asks for them. */
    const ensureLoaded = useCallback(() => {
        if (projectId == null) return;
        if (milestonesOf === undefined) void loadMilestonesForProject?.(projectId);
        if (sprintsOf === undefined) void loadSprintsForProject?.(projectId);
    }, [projectId, milestonesOf, sprintsOf, loadMilestonesForProject, loadSprintsForProject]);

    return { choices, ensureLoaded };
};
