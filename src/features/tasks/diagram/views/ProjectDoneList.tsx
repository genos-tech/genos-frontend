import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../theme/tokens";
import type { ClosedMilestone } from "../utils/milestoneVerdict";

/** The closed milestones under a project's views, while closed tasks are shown (MIP-3150): name
 *  and tasks only. No date or verdict: they are over. */
export const ProjectDoneList = ({
    rows,
    onOpen,
}: {
    rows: readonly ClosedMilestone[];
    onOpen?: (taskId: number) => void;
}) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.projectRunway;
    const title = t.tasks.diagram.runway.groupDone;
    if (rows.length === 0) return null;
    return (
        <Box data-testid="project-done">
            <Box
                component="h4"
                sx={{
                    m: 0,
                    px: 2,
                    pt: 1.5,
                    pb: 0.5,
                    ...type("body-xs"),
                    fontWeight: 600,
                    color: g.text.secondary,
                }}
            >
                {title}{" "}
                <Box component="span" sx={{ fontWeight: 400 }}>
                    {rows.length}
                </Box>
            </Box>
            <Box aria-label={title} role="list">
                {rows.map((m) => {
                    const name = m.title || t.tasks.milestones.untitled;
                    return (
                        <Box
                            key={m.taskId}
                            data-milestone-row={m.taskId}
                            role="listitem"
                            sx={{
                                display: "flex",
                                alignItems: "baseline",
                                gap: 1,
                                px: 2,
                                py: 1,
                                borderTop: `1px solid ${g.border.subtle}`,
                                borderInlineStart: `3px solid ${g.border.default}`,
                                color: g.text.secondary,
                                ...type("body-xs"),
                            }}
                        >
                            <Box component="span" sx={{ flexShrink: 0 }}>
                                {m.displayId}
                            </Box>
                            <Box
                                aria-label={fmt(text.openGraph, { title: name })}
                                component="button"
                                type="button"
                                sx={{
                                    all: "unset",
                                    cursor: "pointer",
                                    ...type("body-sm"),
                                    flex: 1,
                                    minWidth: 0,
                                    overflowWrap: "anywhere",
                                    borderRadius: g.radius.xs,
                                    "&:hover": { textDecoration: "underline" },
                                    "&:focus-visible": focusRing,
                                }}
                                onClick={() => onOpen?.(m.taskId)}
                            >
                                {name}
                            </Box>
                            {m.total > 0 && (
                                <Box component="span" sx={{ flexShrink: 0 }}>
                                    {fmt(text.progress, { closed: m.closed, total: m.total })}
                                </Box>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
};
