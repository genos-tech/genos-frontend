import { Box } from "@mui/joy";
import { useStore } from "@xyflow/react";

import { VEIL_FADE_MS } from "../hooks/useHoverLineage";
import { DIMMED_OPACITY, VEIL_Z } from "../utils/lineage";
import { CanvasPortal } from "./CanvasPortal";

const MAX_FADE_CARDS = 40;

/**
 * Dims the graph around a hovered card (MIP-3177): one sheet in the canvas's own colour,
 * over every card and line but the lit ones, which the canvas raises above it. One element
 * fades, however many cards there are. It lives among the cards (that is what puts it
 * between them) and is sized back to the pane, so panning and zooming keep it covering.
 *
 * `litCards`: while the veil fades, the browser gives what lies over it its own layers, so with
 * many lit cards (a milestone hovered) it comes and goes at once instead.
 */
export const LineageVeil = ({
    on,
    litCards,
    background,
}: {
    on: boolean;
    litCards: number;
    background: string;
}) => {
    const [x, y, zoom] = useStore((s) => s.transform);
    const width = useStore((s) => s.width);
    const height = useStore((s) => s.height);
    return (
        <CanvasPortal into="viewport">
            <Box
                aria-hidden="true"
                data-on={on || undefined}
                data-testid="lineage-veil"
                style={{
                    transform: `translate(${-x / zoom}px, ${-y / zoom}px)`,
                    width: width / zoom,
                    height: height / zoom,
                    opacity: on ? 1 - DIMMED_OPACITY : 0,
                    transition:
                        litCards <= MAX_FADE_CARDS ? `opacity ${VEIL_FADE_MS}ms ease` : "none",
                }}
                sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    zIndex: VEIL_Z,
                    pointerEvents: "none",
                    background,
                    "@media (prefers-reduced-motion: reduce)": { transition: "none !important" },
                }}
            />
        </CanvasPortal>
    );
};
