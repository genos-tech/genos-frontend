/**
 * MIP-1278: hovering a card in the task graph lights up its parents and children
 * and dims the rest.
 *
 * The rule is pure (`connectedTaskIds` / `applyLineage`), so it is asserted on small
 * hand-made trees; the wiring on the real canvas is in
 * TaskGraphLineageCanvasMIP1278.test.tsx. jsdom can't see computed colours, so how the
 * lit and dimmed cards LOOK was checked in a browser; here the looks are pinned as the
 * classes and styles that produce them. Dimming is the veil (MIP-3177): what is not lit is
 * not touched.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import type { Edge, EdgeProps, Node } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

import { DependencyEdge } from "../features/tasks/diagram/components/DependencyEdge";
import { MilestoneNodeView } from "../features/tasks/diagram/components/MilestoneNodeCard";
import { ParentChildEdge } from "../features/tasks/diagram/components/ParentChildEdge";
import { TaskNodeView } from "../features/tasks/diagram/components/TaskNodeCard";
import type { TaskNodeData } from "../features/tasks/diagram/types";
import {
    applyLineage,
    connectedTaskIds,
    LIT_CLASS,
    LIT_EDGE_Z,
    parentMapOf,
    VEIL_Z,
} from "../features/tasks/diagram/utils/lineage";
import type { TaskTableProps } from "../types/tasks";

// The label is portalled into React Flow's renderer, which a bare edge has none of.
vi.mock("../features/tasks/diagram/components/CanvasPortal", () => ({
    CanvasPortal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// A tree, with the ids spelled out so each test can say who is whose:
//
//   1 (milestone)
//   ├─ 2 ─┬─ 4 ── 6
//   │     └─ 5
//   └─ 3
//   9 (stands alone)
const PARENT: Array<[number, number]> = [
    [2, 1],
    [3, 1],
    [4, 2],
    [5, 2],
    [6, 4],
];
const parents = () => new Map(PARENT);
const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

describe("connectedTaskIds", () => {
    it("is the card, every ancestor up to the root, and every descendant", () => {
        expect(sorted(connectedTaskIds(4, parents()))).toEqual([1, 2, 4, 6]);
    });

    it("leaves out siblings and cousins", () => {
        const set = connectedTaskIds(4, parents());
        expect(set.has(5)).toBe(false); // sibling
        expect(set.has(3)).toBe(false); // uncle
    });

    it("lights the whole tree under a milestone", () => {
        expect(sorted(connectedTaskIds(1, parents()))).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it("lights a leaf's whole chain up to the root", () => {
        expect(sorted(connectedTaskIds(6, parents()))).toEqual([1, 2, 4, 6]);
    });

    it("is empty for a card with no parent and no child, so nothing dims", () => {
        expect(connectedTaskIds(9, parents()).size).toBe(0);
        expect(connectedTaskIds(42, parents()).size).toBe(0);
    });

    it("can't hang on a parent loop", () => {
        const loop = new Map([
            [1, 2],
            [2, 3],
            [3, 1],
        ]);
        expect(sorted(connectedTaskIds(1, loop))).toEqual([1, 2, 3]);
    });
});

const node = (id: number): Node => ({
    id: String(id),
    type: "task",
    position: { x: 0, y: 0 },
    data: { task: { id } },
});
const structure = (parent: number, child: number): Edge => ({
    id: `s-${parent}-${child}`,
    source: String(parent),
    target: String(child),
    type: "structure",
    data: { kind: "structure", sourceTitle: "p" },
});
const dependency = (blocker: number, blocked: number): Edge => ({
    id: `d-${blocker}-${blocked}`,
    source: String(blocker),
    target: String(blocked),
    type: "dependency",
    data: { kind: "dependency" },
});

const IDS = [1, 2, 3, 4, 5, 6, 9];
const nodes = () => IDS.map(node);
const structureEdges = () => PARENT.map(([child, parent]) => structure(parent, child));

describe("parentMapOf", () => {
    it("reads child -> parent from the parent-child edges only", () => {
        const map = parentMapOf([...structureEdges(), dependency(3, 5)]);
        expect(map.get(4)).toBe(2);
        expect(map.get(5)).toBe(2);
        expect(map.size).toBe(PARENT.length);
    });
});

describe("applyLineage", () => {
    const run = (hovered: number | null, deps: Edge[] = []) => {
        const edges = [...structureEdges(), ...deps];
        return { edges, ...applyLineage(nodes(), edges, hovered) };
    };
    const byId = <T extends { id: string }>(list: T[], id: string) =>
        list.find((x) => x.id === id) as T;

    it("lights the lineage cards by class, and keeps their data", () => {
        const before = nodes();
        const out = applyLineage(before, structureEdges(), 4);
        for (const id of ["1", "2", "4", "6"]) {
            expect(byId(out.nodes, id).className).toBe(LIT_CLASS);
            expect(byId(out.nodes, id).data).toBe(byId(before, id).data);
        }
        expect(out.litCards).toBe(4);
    });

    it("hands back the same object for every card and line it does not light", () => {
        const before = nodes();
        const lines = [...structureEdges(), dependency(6, 5), dependency(3, 5)];
        const out = applyLineage(before, lines, 4);
        for (const id of ["3", "5", "9"]) {
            expect(byId(out.nodes, id)).toBe(byId(before, id));
        }
        for (const id of ["s-2-5", "s-1-3", "d-6-5", "d-3-5"]) {
            expect(byId(out.edges, id)).toBe(byId(lines, id));
        }
    });

    it("lights the parent-child lines on the chain, above the veil", () => {
        const out = run(4);
        for (const id of ["s-1-2", "s-2-4", "s-4-6"]) {
            const line = byId(out.edges, id);
            expect((line.data as { lineage?: string }).lineage).toBe("active");
            expect(line.zIndex).toBe(LIT_EDGE_Z);
        }
        expect(LIT_EDGE_Z).toBeGreaterThan(VEIL_Z);
        expect(byId(out.edges, "s-2-5").zIndex).toBeUndefined();
    });

    it("keeps a dependency line above the veil only when both ends are lit", () => {
        const out = run(4, [dependency(1, 6), dependency(6, 5)]);
        expect(byId(out.edges, "d-1-6").zIndex).toBe(LIT_EDGE_Z);
        expect(byId(out.edges, "d-6-5").zIndex).toBeUndefined();
    });

    it("a dependency is not lineage", () => {
        // 9 is blocked by 4, but they aren't parent and child.
        const out = run(4, [dependency(4, 9)]);
        expect(byId(out.nodes, "9").className).toBeUndefined();
        expect(byId(out.edges, "d-4-9").zIndex).toBeUndefined();
    });

    it("hands back the same arrays when nothing is hovered", () => {
        const n = nodes();
        const e = structureEdges();
        const out = applyLineage(n, e, null);
        expect(out.nodes).toBe(n);
        expect(out.edges).toBe(e);
    });

    it("hands back the same arrays for a card with no parent and no child", () => {
        const n = nodes();
        const e = structureEdges();
        const out = applyLineage(n, e, 9);
        expect(out.nodes).toBe(n);
        expect(out.edges).toBe(e);
    });

    it("does not change the nodes and edges it was given", () => {
        const n = nodes();
        const e = structureEdges();
        const before = JSON.stringify([n, e]);
        applyLineage(n, e, 4);
        expect(JSON.stringify([n, e])).toBe(before);
    });
});

// --- how the cards and lines look -------------------------------------------------

const cardData = (over: Partial<TaskNodeData>): TaskNodeData =>
    ({
        task: {
            id: 7,
            displayId: "MIP-7",
            title: "t",
            status: "Open",
            isMilestone: false,
        } as unknown as TaskTableProps,
        isRoot: false,
        isCurrentPreview: false,
        isMilestone: false,
        isExternal: false,
        closedDescendantCount: 0,
        totalDescendantCount: 0,
        openBlockerCount: 0,
        projectName: null,
        onChange: vi.fn(),
        onAddSubtask: vi.fn(),
        onDelete: vi.fn(),
        onOpenPreview: vi.fn(),
        ...over,
    }) as TaskNodeData;

const emphasisOf = (ui: React.ReactNode) => {
    const { container, unmount } = render(<CssVarsProvider>{ui}</CssVarsProvider>);
    const out = container
        .querySelector('[data-testid="task-card"]')
        ?.getAttribute("data-emphasis");
    unmount();
    return out;
};

describe("the highlights of a card", () => {
    it("are its own: the lineage look is the canvas's, by class", () => {
        const others = { isCurrentPreview: true, isNewlyCreated: true, isAssignedToViewer: true };
        expect(emphasisOf(<TaskNodeView data={cardData(others)} />)).toBe("current");
        expect(emphasisOf(<TaskNodeView data={cardData({})} />)).toBeNull();
        expect(emphasisOf(<MilestoneNodeView data={cardData({})} />)).toBeNull();
    });
});

const edgeProps = (data: Record<string, unknown>): EdgeProps =>
    ({
        id: "e",
        sourceX: 0,
        sourceY: 0,
        targetX: 100,
        targetY: 100,
        sourcePosition: "bottom",
        targetPosition: "top",
        selected: false,
        data,
    }) as unknown as EdgeProps;

const lineOf = (container: HTMLElement) =>
    container.querySelector("path.react-flow__edge-path") as SVGPathElement;

describe("the lineage look of a line", () => {
    const parentChild = (data: Record<string, unknown>) => {
        const { container } = render(
            <svg>
                <ParentChildEdge {...edgeProps(data)} />
            </svg>
        );
        return lineOf(container).style;
    };

    it("a parent-child line on the chain is the accent, thicker and fully opaque", () => {
        const plain = parentChild({});
        const lit = parentChild({ lineage: "active" });
        expect(lit.stroke).not.toBe(plain.stroke);
        expect(lit.strokeWidth).toBe("2.5");
        expect(plain.strokeWidth).toBe("1.75");
        expect(lit.opacity).toBe("1");
    });

    it("no line or label fades by itself: each fade is a GPU layer of its own", () => {
        expect(parentChild({}).transition).not.toContain("opacity");
        const { container } = render(
            <svg>
                <DependencyEdge {...edgeProps({ lineage: "active" })} />
            </svg>
        );
        const label = container.querySelector("[data-edge-id]") as HTMLElement;
        expect(lineOf(container).style.transition).not.toContain("opacity");
        expect(label.style.transition).not.toContain("opacity");
        // The label is drawn apart from its line: it rises above the veil with it.
        expect(label.style.zIndex).toBe(String(LIT_EDGE_Z));
    });
});
