/**
 * The task and milestone graphs for a screen reader and the keyboard: each link says which two
 * items it joins, and a milestone card is one Tab stop, as a task card is.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import type { Edge, NodeProps } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

import { MilestoneNodeCard } from "../features/tasks/diagram/components/MilestoneNodeCard";
import { nameEdges } from "../features/tasks/diagram/components/taskFlowCanvasHelpers";

vi.mock("@xyflow/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@xyflow/react")>()),
    Handle: () => null,
}));

const words = {
    blocks: "{source} blocks {target}",
    parentChild: "{parent} → {child}",
    blocksUnnamed: "Blocker → Blocked",
    parentChildUnnamed: "Parent → Child",
};

const edge = (kind: string, sourceTitle: string | null, targetTitle: string | null): Edge => ({
    id: `${kind}-1-2`,
    source: "1",
    target: "2",
    data: { kind, sourceTitle, targetTitle },
});

describe("nameEdges", () => {
    it("names each link by the items it joins, not by their row numbers", () => {
        const [dependency, structure] = nameEdges(
            [edge("dependency", "Write", "Ship"), edge("structure", "Release", "Write")],
            words
        );
        expect(dependency.ariaLabel).toBe("Write blocks Ship");
        expect(structure.ariaLabel).toBe("Release → Write");
    });

    it("falls back to the direction when a title is missing", () => {
        const [dependency, structure] = nameEdges(
            [edge("dependency", null, "Ship"), edge("structure", "Release", null)],
            words
        );
        expect(dependency.ariaLabel).toBe("Blocker → Blocked");
        expect(structure.ariaLabel).toBe("Parent → Child");
    });

    it('drops React Flow\'s English "edge" role description', () => {
        const [only] = nameEdges([edge("dependency", "Write", "Ship")], words);
        expect(only.domAttributes).toHaveProperty("aria-roledescription", undefined);
    });
});

describe("a milestone card on the graph", () => {
    it("keeps the controls inside it out of the Tab order", () => {
        const data = {
            task: { id: "7", displayId: "M-7", title: "Release", status: "Open" },
            isMilestone: true,
            onChange: vi.fn(),
            onOpenPreview: vi.fn(),
            onAddSubtask: vi.fn(),
        };
        const { container } = render(
            <CssVarsProvider>
                <MilestoneNodeCard {...({ data } as unknown as NodeProps)} />
            </CssVarsProvider>
        );
        const controls = [...container.querySelectorAll("button, [tabindex]")];
        expect(controls.length).toBeGreaterThan(0);
        for (const control of controls) expect(control.getAttribute("tabindex")).toBe("-1");
    });
});

describe("a task card's controls", () => {
    it("names its icon buttons and its progress bar", () => {
        const data = {
            task: { id: "7", displayId: "M-7", title: "Release", status: "Open" },
            isMilestone: true,
            totalDescendantCount: 4,
            closedDescendantCount: 1,
            onChange: vi.fn(),
            onOpenPreview: vi.fn(),
            onAddSubtask: vi.fn(),
        };
        const { container, getByRole } = render(
            <CssVarsProvider>
                <MilestoneNodeCard {...({ data } as unknown as NodeProps)} />
            </CssVarsProvider>
        );
        for (const button of container.querySelectorAll("button")) {
            expect(button.getAttribute("aria-label") || button.textContent).toBeTruthy();
        }
        expect(getByRole("progressbar").getAttribute("aria-label")).toBe("3 of 4 tasks remaining");
    });
});
