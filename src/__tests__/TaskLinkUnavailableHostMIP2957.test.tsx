/**
 * MIP-2957: the panel for a task link the person cannot open.
 *
 * Pinned: each variant says its own sentence; Join opens the Join dialog with the project;
 * the task is asked for again ONLY at the moment the person becomes a member (a panel that opens
 * on an already-joined project must not ask on mount: `loadTask` clears and re-sets the failure,
 * which remounts the panel, and asking on mount looped without end).
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TaskLinkUnavailableHost } from "../features/tasks/components/contents/base/TaskLinkUnavailableHost";
import type { ProjectProps } from "../types/tasks";

const project = (over: Partial<ProjectProps>): ProjectProps =>
    ({
        projectId: 2,
        projectName: "Open Design",
        projectTags: [],
        isPrivate: false,
        isJoined: false,
        ...over,
    }) as ProjectProps;

const tm = (kind: "refused" | "failed", projectId: number, loadTask = vi.fn()) => ({
    currentPreviewTaskId: 501,
    previewLoadFailure: { projectId, kind },
    loadTask,
});

describe("TaskLinkUnavailableHost", () => {
    it("public project, not a member: says so and Join opens the dialog with the project", async () => {
        const onJoinProject = vi.fn();
        render(
            <TaskLinkUnavailableHost
                teamProjects={[project({})]}
                useTM={tm("refused", 2)}
                onJoinProject={onJoinProject}
            />
        );
        expect(screen.getByText("You are not in this project")).toBeTruthy();
        await userEvent.click(screen.getByRole("button", { name: "Join project" }));
        expect(onJoinProject).toHaveBeenCalledWith({
            flag: true,
            projectId: 2,
            projectName: "Open Design",
            isPrivate: false,
            systemUserId: "",
        });
    });

    it("private project: no access, and no Join button", () => {
        render(
            <TaskLinkUnavailableHost
                teamProjects={[project({ isPrivate: true })]}
                useTM={tm("refused", 2)}
                onJoinProject={vi.fn()}
            />
        );
        expect(screen.getByText("You don't have access to this task")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Join project" })).toBeNull();
    });

    it("an unknown project reads as not found", () => {
        render(<TaskLinkUnavailableHost teamProjects={[]} useTM={tm("refused", 99)} />);
        expect(screen.getByText("This task was not found")).toBeTruthy();
    });

    it("a failed request says so and Retry loads the task again", async () => {
        const loadTask = vi.fn();
        render(<TaskLinkUnavailableHost teamProjects={[]} useTM={tm("failed", 1, loadTask)} />);
        expect(screen.getByText("Couldn't open this task")).toBeTruthy();
        await userEvent.click(screen.getByRole("button", { name: /retry/i }));
        expect(loadTask).toHaveBeenCalledWith(1, 501);
    });

    it("does not ask again on mount for an already-joined project, only when the person joins", () => {
        const loadTask = vi.fn();
        const useTM = tm("refused", 2, loadTask);
        const { rerender } = render(
            <TaskLinkUnavailableHost teamProjects={[project({ isJoined: true })]} useTM={useTM} />
        );
        expect(loadTask).not.toHaveBeenCalled();

        const notYet = tm("refused", 2, loadTask);
        const { rerender: rerender2, unmount } = render(
            <TaskLinkUnavailableHost teamProjects={[project({})]} useTM={notYet} />
        );
        expect(loadTask).not.toHaveBeenCalled();
        rerender2(
            <TaskLinkUnavailableHost teamProjects={[project({ isJoined: true })]} useTM={notYet} />
        );
        expect(loadTask).toHaveBeenCalledTimes(1);
        expect(loadTask).toHaveBeenCalledWith(2, 501);
        unmount();
        rerender(<div />);
    });
});
