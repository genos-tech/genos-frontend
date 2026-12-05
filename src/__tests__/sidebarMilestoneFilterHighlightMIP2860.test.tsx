// MIP-2860: a sidebar milestone row is highlighted exactly when the milestone is in the
// task filter, whatever the preview shows.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FavoritesListItem } from "../features/tasks/components/sidebar/FavoritesListItem";
import { RecentsListItem } from "../features/tasks/components/sidebar/RecentsListItem";
import {
    publishHeaderMilestoneFilter,
    resetHeaderMilestoneFilter,
    useFilteredMilestoneIds,
} from "../features/tasks/state/milestoneFilterStore";

const fav = (milestoneId: number, title: string) => ({
    milestoneId,
    title,
    status: "WIP",
    projectId: 1,
    projectName: "Alpha",
});

const mount = (tm: Record<string, unknown>) =>
    render(
        <CssVarsProvider>
            <FavoritesListItem
                useCM={{ allChats: [] } as never}
                usePM={
                    {
                        teamProjects: [{ projectId: 1, projectName: "Alpha" }],
                        currentProject: { projectId: 1 },
                    } as never
                }
                useSM={
                    {
                        milestoneFavorites: [fav(1, "Launch"), fav(2, "Cleanup")],
                        projectMilestones: {},
                        noteMilestoneOpened: vi.fn(),
                    } as never
                }
                useTM={
                    {
                        currentPreviewKind: "task",
                        currentPreviewMilestoneId: -1,
                        tableMilestoneFilterId: null,
                        ...tm,
                    } as never
                }
            />
        </CssVarsProvider>
    );

const selected = (title: string) =>
    screen.getByText(title).closest(".MuiListItemButton-root")!.classList.contains("Mui-selected");

beforeEach(() => resetHeaderMilestoneFilter());

describe("a favorite row's highlight", () => {
    it("stays on the scoped milestone while one of its tasks is in the preview", () => {
        mount({ tableMilestoneFilterId: 1, currentPreviewKind: "task" });
        expect(selected("Launch")).toBe(true);
        expect(selected("Cleanup")).toBe(false);
    });

    it("is off for a milestone that is only open in the preview", () => {
        mount({ currentPreviewKind: "milestone", currentPreviewMilestoneId: 1 });
        expect(selected("Launch")).toBe(false);
    });

    it("follows every milestone of the header's multi-select, and its reset", () => {
        mount({});
        act(() => publishHeaderMilestoneFilter(1, [1, 2]));
        expect(selected("Launch")).toBe(true);
        expect(selected("Cleanup")).toBe(true);
        act(() => publishHeaderMilestoneFilter(1, []));
        expect(selected("Launch")).toBe(false);
        expect(selected("Cleanup")).toBe(false);
    });
});

describe("useFilteredMilestoneIds", () => {
    const ids = (project: number, scope: number | null) => [
        ...renderHook(() => useFilteredMilestoneIds(project, scope)).result.current,
    ];

    it("ignores another project's selection", () => {
        publishHeaderMilestoneFilter(1, [1]);
        expect(ids(2, null)).toEqual([]);
        expect(ids(1, null)).toEqual([1]);
    });

    it("takes the sidebar scope over a selection not cleared yet", () => {
        publishHeaderMilestoneFilter(1, [1]);
        expect(ids(1, 2)).toEqual([2]);
    });
});

describe("a click on a row in Recents", () => {
    const row = (taskId: number, title: string, isMilestone: boolean) => ({
        projectId: 1,
        projectName: "Alpha",
        systemUserId: "sys-1",
        projectTags: [],
        taskId,
        title,
        isMilestone,
        status: { status: "open", color: "", textColor: "" },
        tsUpdated: "2026-01-01T00:00:00.000Z",
    });
    const LAUNCH = { milestoneId: 7, taskId: 700 };

    const open = ({
        loaded = true,
        scope = null as number | null,
        load = vi.fn(async () => [LAUNCH]),
    } = {}) => {
        localStorage.clear();
        const pm = {
            currentProject: { projectId: 1 },
            teamProjects: [{ projectId: 1, projectName: "Alpha" }],
            setCurrentProject: vi.fn(),
            openProject: vi.fn(),
        };
        const tm = {
            currentPreviewTaskId: -1,
            tableMilestoneFilterId: scope,
            setTableMilestoneFilter: vi.fn(),
            setCurrentPreviewKind: vi.fn(),
            setCurrentPreviewMilestoneId: vi.fn(),
            setCurrentPreviewTaskId: vi.fn(),
            setIsTaskPreviewVisible: vi.fn(),
            closeTaskPreview: vi.fn(),
        };
        const sm = {
            projectMilestones: loaded ? { 1: [LAUNCH] } : {},
            loadMilestonesForProject: load,
        };
        render(
            <CssVarsProvider>
                <RecentsListItem
                    recentTasks={[row(700, "Launch", true), row(701, "Write it", false)] as never}
                    usePM={pm as never}
                    useSM={sm as never}
                    useTM={tm as never}
                />
            </CssVarsProvider>
        );
        fireEvent.click(screen.getByText("Alpha"));
        return { tm, pm, load };
    };

    it("opens a milestone row's preview and scopes the table to it, as a favorite does", async () => {
        const { tm, load } = open();
        await act(async () => void fireEvent.click(screen.getByText("Launch")));
        expect(tm.setTableMilestoneFilter).toHaveBeenCalledWith({ milestoneId: 7, projectId: 1 });
        expect(tm.setCurrentPreviewKind).toHaveBeenCalledWith("milestone");
        expect(tm.setCurrentPreviewMilestoneId).toHaveBeenCalledWith(7);
        expect(tm.setCurrentPreviewTaskId).not.toHaveBeenCalled();
        expect(load).not.toHaveBeenCalled();
    });

    it("lifts the scope on a second click", async () => {
        const { tm } = open({ scope: 7 });
        await act(async () => void fireEvent.click(screen.getByText("Launch")));
        expect(tm.setTableMilestoneFilter).toHaveBeenCalledWith(null);
    });

    it("loads the project's milestones first when they are not in memory", async () => {
        const { tm, load } = open({ loaded: false });
        await act(async () => void fireEvent.click(screen.getByText("Launch")));
        expect(load).toHaveBeenCalledWith(1, expect.anything());
        expect(tm.setTableMilestoneFilter).toHaveBeenCalledWith({ milestoneId: 7, projectId: 1 });
    });

    it("drops a slow milestone click once another row was clicked", async () => {
        let finish: (m: (typeof LAUNCH)[]) => void = () => {};
        const load = vi.fn(() => new Promise<(typeof LAUNCH)[]>((r) => (finish = r)));
        const { tm } = open({ loaded: false, load });
        fireEvent.click(screen.getByText("Launch"));
        fireEvent.click(screen.getByText("Write it"));
        await act(async () => finish([LAUNCH]));
        expect(tm.setTableMilestoneFilter).not.toHaveBeenCalled();
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(701);
    });

    it("opens it as a task when the milestone cannot be found", async () => {
        const { tm } = open({ loaded: false, load: vi.fn(async () => []) });
        await act(async () => void fireEvent.click(screen.getByText("Launch")));
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(700);
        expect(tm.setTableMilestoneFilter).not.toHaveBeenCalled();
    });

    it("opens it as a task when the sidebar does not list its project", async () => {
        const { tm, pm } = open();
        pm.currentProject = { projectId: 2 };
        pm.teamProjects = [];
        await act(async () => void fireEvent.click(screen.getByText("Write it")));
        await act(async () => void fireEvent.click(screen.getByText("Launch")));
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(700);
    });

    it("leaves a task row's click as it was", () => {
        const { tm } = open();
        fireEvent.click(screen.getByText("Write it"));
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(701);
        expect(tm.setTableMilestoneFilter).not.toHaveBeenCalled();
    });
});
