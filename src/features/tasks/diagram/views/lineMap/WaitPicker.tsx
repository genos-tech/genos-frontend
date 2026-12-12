// "Add a task it waits on" (MIP-3148): the way to link two tasks without dragging, for the
// keyboard and the phone.
import { useState } from "react";
import { Box, Input, Typography } from "@mui/joy";

import { ModalFrame } from "../../../../../components/ui/modal/ModalFrame";
import { PlainButton } from "../../../../../components/ui/PlainButton";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, type } from "../../../../../theme/tokens";
import { coarsePointer } from "../../../automation/helpers";
import { useDiagramZIndex } from "../../diagramZIndex";
import type { LineMapModel } from "./lineMapModel";
import type { LinksApi } from "./useLinks";

export const WaitPicker = ({
    taskId,
    model,
    links,
    onClose,
}: {
    /** The task that will wait. */
    taskId: number;
    model: LineMapModel;
    links: LinksApi;
    onClose: () => void;
}) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const zIndex = useDiagramZIndex() + 1;
    const [query, setQuery] = useState("");
    const task = model.info.get(taskId);
    const wanted = query.trim().toLowerCase();
    const rows = model.map.finishOrder.flatMap((id) => {
        const other = model.info.get(id);
        // An archived project's task cannot be linked, so it is not offered.
        if (!other || id === taskId || !links.canLink(id)) return [];
        if (wanted && !`${other.displayId} ${other.title}`.toLowerCase().includes(wanted))
            return [];
        const verdict = links.check(id, taskId);
        return verdict === "already" ? [] : [{ other, loop: verdict === "loop" }];
    });
    return (
        <ModalFrame
            size="sm"
            title={fmt(text.pickerTitle, { title: task?.title || task?.displayId || "" })}
            zIndex={zIndex}
            open
            onClose={onClose}
        >
            <Input
                // Opens ready to type. Not on a touch screen, where focus brings up the
                // keyboard over the list.
                autoFocus={!coarsePointer()}
                autoComplete="off"
                name="line-map-wait-search"
                placeholder={`${text.pickerSearch}…`}
                size="sm"
                slotProps={{ input: { "aria-label": text.pickerSearch } }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
            />
            <Box
                component="ul"
                sx={{
                    m: 0,
                    mt: 1,
                    p: 0,
                    listStyle: "none",
                    maxHeight: 320,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                }}
            >
                {rows.map(({ other, loop }) => (
                    <li key={other.taskId}>
                        <PlainButton
                            aria-disabled={loop || undefined}
                            sx={{
                                ...type("body-sm"),
                                display: "block",
                                width: "100%",
                                minHeight: 36,
                                px: 1,
                                py: 0.5,
                                borderRadius: "sm",
                                textAlign: "start",
                                overflowWrap: "anywhere",
                                color: loop ? g.text.tertiary : g.text.primary,
                                cursor: loop ? "default" : "pointer",
                                "&:hover": { background: g.hover },
                            }}
                            onClick={() => {
                                if (loop) return;
                                onClose();
                                void links.add(other.taskId, taskId);
                            }}
                        >
                            <Box component="span" sx={{ color: g.text.secondary }}>
                                {other.displayId}{" "}
                            </Box>
                            {other.title}
                            {loop && (
                                <Box
                                    component="span"
                                    sx={{ display: "block", ...type("body-xs") }}
                                >
                                    {links.reason(other.taskId, taskId)}
                                </Box>
                            )}
                        </PlainButton>
                    </li>
                ))}
            </Box>
            {rows.length === 0 && (
                <Typography level="body-sm" role="status" sx={{ color: g.text.secondary }}>
                    {text.pickerNone}
                </Typography>
            )}
        </ModalFrame>
    );
};
