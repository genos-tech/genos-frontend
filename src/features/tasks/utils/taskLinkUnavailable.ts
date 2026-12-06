import type { ProjectProps } from "../../../types/tasks";
import type { TaskLoadFailureKind } from "../services/taskLoadFailure";

// What the task pane says when the requested task did not open (MIP-2957).
//
//  - notMember   the project is public and the person is not in it: offer the Join action.
//  - noAccess    the project is private and the person is not in it. The project's name is
//                already shown to the team (the Join list), so saying "no access" leaks nothing.
//  - notFound    a hidden project, a task that does not exist, or a task the server will not
//                show a member of its project. It must read the same for all of them: the
//                screen must not confirm that a task exists.
//  - loadFailed  the request itself failed (network, 5xx): say so and offer Retry.
export type TaskLinkUnavailableVariant = "notMember" | "noAccess" | "notFound" | "loadFailed";

type ProjectLike = Pick<ProjectProps, "projectId" | "isPrivate" | "isHidden" | "isJoined">;

export const taskLinkUnavailableVariant = (
    kind: TaskLoadFailureKind,
    projectId: number,
    projects: readonly ProjectLike[]
): TaskLinkUnavailableVariant => {
    if (kind === "failed") return "loadFailed";
    const project = projects.find((p) => Number(p.projectId) === Number(projectId));
    if (!project || project.isHidden || project.isJoined !== false) return "notFound";
    return project.isPrivate ? "noAccess" : "notMember";
};
