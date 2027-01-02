import type { NoteManagementState } from "../../../hooks/notes/useNoteManagement";
import type { TaskManagementState } from "../../../hooks/tasks/useTaskManagement";

/** Whether the Notes page shows a task beside (wide) or over (narrow) the note. The one gate for
 *  both hosts: the task is drawn by them only, never by the note pane (MIP-4383).
 *
 *  Either the note's chain or the note itself will do: the chain stays unset for a note the
 *  sidebar tree does not hold. A MILESTONE preview leaves `currentPreviewTask` undefined and
 *  routes through `currentPreviewKind` instead (`TaskPreview` has its own milestone branch), so
 *  both shapes count, as on the task and chat pages: asking for the task alone closed the preview
 *  the moment somebody clicked "Parent task" up to a milestone. */
export const isNoteTaskPreviewShown = (
    useNM: Pick<
        NoteManagementState,
        "isTaskVisibleInNote" | "currentTaskNote" | "currentTaskNoteChain"
    >,
    useTM: Pick<
        TaskManagementState,
        "currentPreviewTask" | "currentPreviewKind" | "currentPreviewMilestoneId"
    >
): boolean =>
    useNM.isTaskVisibleInNote &&
    !!(useNM.currentTaskNoteChain || useNM.currentTaskNote) &&
    !!(
        useTM.currentPreviewTask ||
        (useTM.currentPreviewKind === "milestone" && useTM.currentPreviewMilestoneId != null)
    );
