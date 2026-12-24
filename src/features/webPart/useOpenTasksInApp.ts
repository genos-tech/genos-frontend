import { useEffect, useRef } from "react";

import type { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { openInApp } from "./webPart";

type Preview = Pick<
    TaskManagementState,
    | "allTasks"
    | "currentPreviewKind"
    | "currentPreviewMilestoneId"
    | "currentPreviewTaskId"
    | "isTaskPreviewVisible"
    | "setCurrentPreviewTaskId"
    | "setIsTaskPreviewVisible"
>;

const SAME_TAP_MS = 1_500;
const SETTLED_MS = 500;

/** On a page about many tasks in the phone app, a tapped one opens in the app's own screen (MIP-3500). */
export const useOpenTasksInApp = (useTM: Preview, active: boolean): void => {
    const {
        allTasks,
        currentPreviewKind,
        currentPreviewMilestoneId,
        currentPreviewTaskId,
        isTaskPreviewVisible,
        setCurrentPreviewTaskId,
        setIsTaskPreviewVisible,
    } = useTM;
    // The app shows a milestone as the task that stands for it.
    const id =
        currentPreviewKind === "milestone"
            ? Number(
                  allTasks.find(
                      (one) => one.isMilestone && one.milestoneId === currentPreviewMilestoneId
                  )?.id ?? -1
              )
            : currentPreviewTaskId;
    const opened = active && isTaskPreviewVisible && id > 0 ? id : null;
    const last = useRef({ id: -1, at: 0 });
    useEffect(() => {
        if (opened === null) return;
        setIsTaskPreviewVisible(false);
        setCurrentPreviewTaskId(-1);
        // The address of the task, written a moment later, opens it here once more.
        const now = Date.now();
        const again = last.current.id === opened && now - last.current.at < SAME_TAP_MS;
        last.current = { id: opened, at: now };
        if (again) return;
        const project = allTasks.find((one) => Number(one.id) === opened)?.projectId ?? 0;
        openInApp(`/workspace/tasks/project/${project}/task/${opened}`);
        // Once for each task that opens, whatever else changes meanwhile.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened]);
    // The task that was loaded for the preview opens it once more, when it is no longer wanted.
    const nothingToShow =
        active &&
        isTaskPreviewVisible &&
        currentPreviewKind === "task" &&
        currentPreviewTaskId <= 0;
    useEffect(() => {
        if (!nothingToShow) return;
        // Not at once: a list may say which one it is a moment after it says that one opens.
        const timer = setTimeout(() => setIsTaskPreviewVisible(false), SETTLED_MS);
        return () => clearTimeout(timer);
    }, [nothingToShow, setIsTaskPreviewVisible]);
};
