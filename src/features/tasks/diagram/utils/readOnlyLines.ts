import type { Edge, Node } from "@xyflow/react";

import type { TaskNodeData } from "../types";

/**
 * The lines as the graph may change them (MIP-3190): one that touches a card of another project,
 * or another member's task on the dashboard's highlight view, can be neither removed nor moved
 * from here. A card outside this graph but in the same project keeps its lines.
 */
export const lockReadOnlyLines = (
    nodes: readonly Node[],
    edges: Edge[],
    projectId: number
): Edge[] => {
    const locked = new Set(
        nodes
            .filter((n) => {
                const { isDimmed, isExternal, task } = n.data as unknown as TaskNodeData;
                const from = task?.projectId;
                return isDimmed || (isExternal && from != null && from !== projectId);
            })
            .map((n) => n.id)
    );
    // Said on every line, not only on a locked one: a kept line is compared by the new one's
    // keys (`keepUnchanged`), so a missing key would leave an unlocked line locked.
    return edges.map((e) => {
        const open = !locked.has(e.source) && !locked.has(e.target);
        return { ...e, deletable: open, reconnectable: open };
    });
};
