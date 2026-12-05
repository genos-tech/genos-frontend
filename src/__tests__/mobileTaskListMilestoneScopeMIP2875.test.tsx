// MIP-2875: the phone card list follows the sidebar's milestone scope.
import React from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MobileTaskList } from "../features/tasks/MobileTaskList";

vi.mock("../features/tasks/components/card", () => ({
    TaskCard: ({ task }: { task: { title: string } }) => <div data-card>{task.title}</div>,
}));

const row = (id: number, title: string, extra: Record<string, unknown> = {}) => ({
    id: String(id),
    title,
    projectId: 1,
    parentTaskId: null,
    milestoneId: null,
    isMilestone: false,
    status: "Open",
    ...extra,
});

const allTasks = [
    row(1, "Milestone A", { isMilestone: true, milestoneId: 10 }),
    row(2, "Task in A", { parentTaskId: 1, milestoneId: 10 }),
    row(3, "Subtask in A", { parentTaskId: 2, milestoneId: 10 }),
    row(4, "Closed task in A", { parentTaskId: 1, milestoneId: 10, status: "Closed" }),
    row(5, "Milestone B", { isMilestone: true, milestoneId: 20 }),
    row(6, "Task in B", { parentTaskId: 5, milestoneId: 20 }),
    row(7, "Loose task"),
    row(8, "Done milestone", { isMilestone: true, milestoneId: 30, status: "Closed" }),
    row(9, "Task in done", { parentTaskId: 8, milestoneId: 30, status: "Closed" }),
];
const ensureProjectStatuses = vi.fn(() => Promise.resolve());

const cards = (scope: number | null) => {
    const usePM = { currentProject: { projectId: 1 } };
    const useTM = {
        allTasks,
        tableMilestoneFilterId: scope,
        isLoadingTasks: false,
        ensureProjectStatuses,
    };
    const { container, unmount } = render(
        <MobileTaskList usePM={usePM as never} useTM={useTM as never} />
    );
    const titles = [...container.querySelectorAll("[data-card]")].map((n) => n.textContent);
    unmount();
    return titles;
};

describe("MobileTaskList milestone scope", () => {
    it("lists the top-level rows with no scope", () => {
        expect(cards(null)).toEqual(["Milestone A", "Milestone B", "Loose task"]);
    });

    it("lists only the picked milestone and its open tasks", () => {
        expect(cards(10)).toEqual(["Milestone A", "Task in A"]);
        expect(ensureProjectStatuses).not.toHaveBeenCalled();
    });

    it("lists a finished milestone's history and asks for those rows", () => {
        expect(cards(30)).toEqual(["Done milestone", "Task in done"]);
        expect(ensureProjectStatuses).toHaveBeenCalledWith(1, null);
    });
});
