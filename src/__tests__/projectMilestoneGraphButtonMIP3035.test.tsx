/**
 * MIP-3035: the icon in the task table's header and the Task Stats page's header opens the graph of
 * the project's milestones (not a task graph), and a closed graph is not mounted.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProjectMilestoneGraphButton } from "../features/tasks/components/header/ProjectMilestoneGraphButton";
import { NO_ROOT_TASK_ID } from "../features/tasks/diagram/types";
import type { UserProps } from "../types/admin";

const graph = vi.hoisted(() => ({ props: [] as Record<string, unknown>[] }));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: (props: Record<string, unknown>) => {
        graph.props.push(props);
        return props.open ? <div data-testid="graph-open" /> : null;
    },
}));

afterEach(() => {
    cleanup();
    graph.props = [];
});

const mount = () =>
    render(
        <CssVarsProvider>
            <ProjectMilestoneGraphButton
                myself={{ userId: "me" } as unknown as UserProps}
                projectId={7}
                projectName="Q4 Roadmap"
                usePM={{} as never}
                useSM={{} as never}
                useTM={{} as never}
            />
        </CssVarsProvider>
    );

describe("the project milestone graph button", () => {
    it("says what it opens, and opens nothing until it is pressed", () => {
        mount();
        expect(screen.getByRole("button", { name: "Open milestone graph" })).toBeTruthy();
        expect(screen.queryByTestId("graph-open")).toBeNull();
    });

    it("opens the graph of the project's milestones: its project, its name, no task to start from", () => {
        mount();
        fireEvent.click(screen.getByTestId("milestone-graph-button"));
        expect(screen.getByTestId("graph-open")).toBeTruthy();
        const last = graph.props.at(-1) as Record<string, unknown>;
        expect(last).toMatchObject({
            graphKind: "milestones",
            projectId: 7,
            rootLabel: "Q4 Roadmap",
            rootTaskId: NO_ROOT_TASK_ID,
            open: true,
        });
    });

    it("closing the graph (its own close) shuts it, and the button opens it again", () => {
        mount();
        fireEvent.click(screen.getByTestId("milestone-graph-button"));
        expect(screen.getByTestId("graph-open")).toBeTruthy();
        const onClose = (graph.props.at(-1) as { onClose: () => void }).onClose;
        act(() => onClose());
        expect(screen.queryByTestId("graph-open")).toBeNull();
        fireEvent.click(screen.getByTestId("milestone-graph-button"));
        expect(screen.getByTestId("graph-open")).toBeTruthy();
    });
});
