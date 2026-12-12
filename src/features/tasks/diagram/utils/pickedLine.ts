import type { Edge, Node } from "@xyflow/react";

/** MIP-3165: the line picked from the keyboard, and the two cards it joins. */
export const PICKED_LINE_CLASS = "gp-picked-line";
export const PICKED_END_CLASS = "gp-picked-end";

const withClass = <T extends { className?: string }>(item: T, name: string): T => ({
    ...item,
    className: item.className ? `${item.className} ${name}` : name,
});

/**
 * Marks the picked line and its two cards, leaving every other object as it is (a new one
 * would render that card again). Nothing is marked once the line is no longer selected,
 * as after a click elsewhere.
 */
export const markPickedLine = <G extends { nodes: Node[]; edges: Edge[] }>(
    graph: G,
    edgeId: string
): G => {
    const line = graph.edges.find((e) => e.id === edgeId && e.selected);
    if (!line) return graph;
    return {
        ...graph,
        nodes: graph.nodes.map((n) =>
            n.id === line.source || n.id === line.target ? withClass(n, PICKED_END_CLASS) : n
        ),
        edges: graph.edges.map((e) => (e === line ? withClass(e, PICKED_LINE_CLASS) : e)),
    };
};
