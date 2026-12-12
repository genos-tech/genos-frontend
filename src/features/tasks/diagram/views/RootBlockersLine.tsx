import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { Box } from "@mui/joy";

import { InfoTip } from "../../../../components/ui/InfoTip";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../theme/tokens";
import type { TaskGraph } from "../types";

type Props = {
    graph: TaskGraph;
    /** `Schedule.rootBlockerIds`. */
    ids: readonly number[];
    onOpen: (taskId: number) => void;
};

/**
 * What blocks the milestone (or task) this graph is about, from outside it. Said once over the
 * schedule views, whichever is open, instead of on every task under it.
 */
export const RootBlockersLine = ({ graph, ids, onOpen }: Props) => {
    const { t } = useTranslation(withTasks);
    if (ids.length === 0) return null;
    return (
        <Box
            data-testid="root-blockers"
            sx={{
                ...type("body-xs"),
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1.25,
                rowGap: 0.25,
                px: 2.5,
                py: 0.75,
                flexShrink: 0,
                color: g.text.secondary,
                borderBottom: `1px solid ${g.border.subtle}`,
            }}
        >
            <InfoTip
                placement="bottom"
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.625 }}
                title={t.tasks.diagram.tips.rootBlockers}
                underline={false}
            >
                <BlockRoundedIcon
                    aria-hidden="true"
                    sx={{ fontSize: 14, color: g.danger.text, "--Icon-color": "currentColor" }}
                />
                {t.tasks.dependencies.blockedByLabel}
            </InfoTip>
            {ids.map((id) => {
                const task = graph.externalTasks.find((row) => Number(row.id) === id);
                return (
                    <Box
                        key={id}
                        component="button"
                        type="button"
                        sx={{
                            all: "unset",
                            cursor: "pointer",
                            maxWidth: "100%",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            borderRadius: g.radius.sm,
                            "&:hover": { textDecoration: "underline" },
                            "&:focus-visible": focusRing,
                        }}
                        onClick={() => onOpen(id)}
                    >
                        <bdi dir="ltr">{task?.displayId ?? id}</bdi>{" "}
                        <Box component="bdi" sx={{ color: g.text.primary, fontWeight: 500 }}>
                            {task?.title}
                        </Box>
                    </Box>
                );
            })}
        </Box>
    );
};
