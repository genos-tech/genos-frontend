import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";

/**
 * The tooltip of the stop or row under the pointer or the keyboard focus (MIP-3132). One for the
 * whole map, placed over a point of the nearest positioned box, so 500 stops do not mount 500
 * tooltips. A tap needs none: it picks the task, and the side panel explains each value.
 */
export const StopTip = ({ x, y, title }: { x: number; y: number; title: string }) => (
    <AppTooltip
        maxWidth={300}
        title={
            <Box component="span" sx={{ display: "block", whiteSpace: "pre-line", px: 0.5 }}>
                {title}
            </Box>
        }
        open
    >
        <Box
            aria-hidden="true"
            component="span"
            style={{ left: x - 12, top: y - 12 }}
            sx={{ position: "absolute", width: 24, height: 24, pointerEvents: "none" }}
        />
    </AppTooltip>
);
