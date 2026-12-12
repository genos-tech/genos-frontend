import { useEffect } from "react";

import type { SprintMilestoneManagementState } from "./useSprintMilestoneManagement";

/**
 * For a screen that shows milestones or sprints and can open on any page (the task and milestone
 * preview, the create form): says they are wanted, so the open project's are loaded. Task pages
 * need no call. `useSM` is absent where the host has no such state.
 */
export const useDemandProjectExtras = (useSM: SprintMilestoneManagementState | undefined) => {
    const demand = useSM?.demandProjectExtras;
    useEffect(() => demand?.(), [demand]);
};
