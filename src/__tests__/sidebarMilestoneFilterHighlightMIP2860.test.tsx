// MIP-2860: a sidebar milestone row is highlighted exactly when the milestone is in the
// task filter, whatever the preview shows.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FavoritesListItem } from "../features/tasks/components/sidebar/FavoritesListItem";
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
