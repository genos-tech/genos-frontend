import { useCallback, useEffect, useRef, useState } from "react";
import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { TaskMentionHoverCard } from "../../../components/TaskMentionHoverCard";
import type { TaskInfo } from "./lineMapModel";

/** The same wait as a `#` task mention before its card opens under a mouse. */
const HOVER_DELAY_MS = 250;

/** Which stop or row shows its card (MIP-3146). One for the whole map. */
export const useStopCard = () => {
    const [cardId, setCardId] = useState<number | null>(null);
    const timer = useRef<number | undefined>(undefined);
    const show = useCallback((id: number, delay = 0) => {
        window.clearTimeout(timer.current);
        if (delay > 0) timer.current = window.setTimeout(() => setCardId(id), delay);
        else setCardId(id);
    }, []);
    const hide = useCallback(() => {
        window.clearTimeout(timer.current);
        setCardId(null);
    }, []);
    const hover = useCallback((id: number) => show(id, HOVER_DELAY_MS), [show]);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    // A tap elsewhere closes it, also where a tap moves no focus.
    useEffect(() => {
        if (cardId == null) return;
        const away = (event: Event) => {
            const own = `[data-stop="${cardId}"], [data-row="${cardId}"], [role="tooltip"]`;
            if (!(event.target as Element).closest?.(own)) hide();
        };
        document.addEventListener("pointerdown", away);
        return () => document.removeEventListener("pointerdown", away);
    }, [cardId, hide]);

    return { cardId, show, hover, hide };
};

type AnchorBox = { left: number; top: number; width: number | string; height: number };

/**
 * The card of the stop or row under the pointer, the keyboard focus or a finger: the one a `#`
 * task mention shows. It is placed over a box of the nearest positioned parent (the dot with its
 * title, or the row), so 500 stops do not mount 500 tooltips.
 */
export const StopCard = ({ task, box }: { task: TaskInfo; box: AnchorBox }) => (
    <AppTooltip
        // A moved box (the side panel opened, the map was resized) places the card again.
        key={`${box.left}:${box.top}`}
        surface="none"
        title={
            <TaskMentionHoverCard
                displayId={task.displayId}
                projectId={task.projectId}
                taskId={String(task.taskId)}
                title={task.title}
            />
        }
        viewportPadding={8}
        open
    >
        <Box
            aria-hidden="true"
            component="span"
            data-testid="stop-card-anchor"
            style={box}
            sx={{ position: "absolute", pointerEvents: "none" }}
        />
    </AppTooltip>
);
