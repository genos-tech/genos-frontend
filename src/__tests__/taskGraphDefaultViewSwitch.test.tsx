/**
 * With another view pinned by "Open this first", the Graph tab still opens the graph.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModalTaskDiagram } from "../features/tasks/diagram/components/ModalTaskDiagram";
import { TASK_DIAGRAM_VIEW_KEY } from "../hooks/common/useTaskDiagramViewPreference";

vi.mock("../features/tasks/diagram/hooks/useTaskGraphData", () => ({
    useTaskGraphData: () => ({ overview: null, graph: null }),
}));
vi.mock("../features/tasks/diagram/components/TaskFlowCanvas", () => ({
    TaskFlowCanvasView: () => <div data-testid="canvas" />,
}));

afterEach(() => window.localStorage.clear());

const selected = () => screen.getByRole("tab", { selected: true }).textContent;

describe("the view switch with another view pinned", () => {
    it("opens on the pinned view and still goes to Graph", async () => {
        window.localStorage.setItem(TASK_DIAGRAM_VIEW_KEY, "runway");
        render(
            <CssVarsProvider>
                <ModalTaskDiagram
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    open={true}
                    projectId={1}
                    rootLabel="KDS-5 · Five"
                    rootTaskId={5}
                    usePM={{} as never}
                    useTM={{} as never}
                    onClose={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect(selected()).toBe("Runway");

        fireEvent.click(screen.getByRole("tab", { name: "Graph" }));

        await waitFor(() => expect(selected()).toBe("Graph"));
        expect(screen.getByTestId("canvas")).toBeTruthy();
    });
});
