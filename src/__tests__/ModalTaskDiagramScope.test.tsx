/**
 * The diagram modal hands its scope to the canvas (MIP-1094).
 *
 * "tree" is the default: with no scope the canvas draws the whole hierarchy, as
 * every existing opener expects. "task" reaches the canvas untouched.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModalTaskDiagram } from "../features/tasks/diagram/components/ModalTaskDiagram";

// Since MIP-3111 the modal owns the graph's data, so scope and root reach the data hook (which
// loads the graph); the canvas only draws what the hook holds.
type HookOptions = { rootTaskId: number; scope?: string; projectId: number };
const useTaskGraphData = vi.fn((_options: HookOptions) => ({ overview: null }));
vi.mock("../features/tasks/diagram/hooks/useTaskGraphData", () => ({
    useTaskGraphData: (options: HookOptions) => useTaskGraphData(options),
}));
vi.mock("../features/tasks/diagram/components/TaskFlowCanvas", () => ({
    TaskFlowCanvasView: () => <div data-testid="canvas" />,
}));
const lastOptions = () => useTaskGraphData.mock.calls.at(-1)![0];

const renderModal = (scope?: "tree" | "task") =>
    render(
        <CssVarsProvider>
            <ModalTaskDiagram
                myself={{ userId: "u1", teamId: "t1" } as never}
                open={true}
                projectId={1}
                rootLabel="KDS-5 · Five"
                rootTaskId={5}
                scope={scope}
                usePM={{} as never}
                useTM={{} as never}
                onClose={vi.fn()}
            />
        </CssVarsProvider>
    );

describe("ModalTaskDiagram scope", () => {
    it("passes the task scope to the canvas", () => {
        renderModal("task");

        expect(screen.getByTestId("canvas")).toBeTruthy();
        expect(lastOptions().scope).toBe("task");
        expect(lastOptions().rootTaskId).toBe(5);
    });

    it("passes the tree scope to the canvas", () => {
        renderModal("tree");

        expect(lastOptions().scope).toBe("tree");
    });

    it("leaves the scope unset when the opener gives none, so the canvas keeps its default", () => {
        renderModal();

        expect(lastOptions().scope).toBeUndefined();
    });
});
