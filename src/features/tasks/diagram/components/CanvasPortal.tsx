import { useMemo, type ReactNode } from "react";
import { useStore } from "@xyflow/react";
import { createPortal } from "react-dom";

/**
 * React Flow's `EdgeLabelRenderer` (`edge-labels`) and `ViewportPortal` (`viewport`), which
 * look their element up in the whole canvas on EVERY store change, once per label: about 200 ms
 * a hover with 800 links (MIP-3177). The element never changes, so it is looked up once.
 */
export const CanvasPortal = ({
    into,
    children,
}: {
    into: "edge-labels" | "viewport";
    children: ReactNode;
}) => {
    const canvas = useStore((s) => s.domNode);
    const layer = useMemo(
        () =>
            canvas?.querySelector(
                into === "viewport"
                    ? ".react-flow__viewport-portal"
                    : ".react-flow__edgelabel-renderer"
            ) ?? null,
        [canvas, into]
    );
    return layer ? createPortal(children, layer) : null;
};
