import { Box } from "@mui/joy";

import { InfoTip } from "../../../../../components/ui/InfoTip";
import { g, type } from "../../../../../theme/tokens";
import type { MilestoneRow } from "../../utils/milestoneVerdict";
import { EDGE, WORD } from "../verdictColors";
import { MilestoneTitle } from "./MilestoneTitle";
import type { ProjectMapShared } from "./projectMapText";

/** Milestones that are not on the map, as a plain list: title, links, date and verdict. */
export const ProjectLineMapList = ({
    rows,
    shared,
    title,
    tip,
    testId,
}: {
    rows: readonly MilestoneRow[];
    shared: ProjectMapShared;
    title: string;
    tip: string;
    testId: string;
}) => {
    const { words } = shared;
    return (
        <Box data-testid={testId} sx={{ borderTop: `1px solid ${g.border.default}` }}>
            <Box
                component="h4"
                sx={{
                    m: 0,
                    px: 2,
                    pt: 1.5,
                    pb: 0.75,
                    ...type("body-xs"),
                    fontWeight: 600,
                    color: g.text.secondary,
                }}
            >
                <InfoTip title={tip}>{title}</InfoTip>
                <Box component="span" sx={{ fontWeight: 400, marginInlineStart: 0.75 }}>
                    {rows.length}
                </Box>
            </Box>
            <Box aria-label={title} role="list">
                {rows.map((row) => (
                    <Box
                        key={row.taskId}
                        role="listitem"
                        sx={{
                            display: "grid",
                            gridTemplateColumns: {
                                xs: "minmax(0,1fr) auto",
                                md: "minmax(0,1fr) 140px 160px",
                            },
                            gridTemplateAreas: {
                                xs: `"main main" "due status"`,
                                md: `"main due status"`,
                            },
                            alignItems: "baseline",
                            columnGap: 2,
                            px: 2,
                            py: 0.75,
                            borderTop: `1px solid ${g.border.subtle}`,
                            borderInlineStart: `3px solid ${EDGE[row.verdict]}`,
                        }}
                    >
                        <Box sx={{ gridArea: "main", minWidth: 0 }}>
                            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
                                <Box
                                    component="span"
                                    sx={{
                                        ...type("body-xs"),
                                        color: g.text.secondary,
                                        flexShrink: 0,
                                    }}
                                >
                                    {row.displayId}
                                </Box>
                                <MilestoneTitle row={row} shared={shared} />
                            </Box>
                            {words.linkText(row) && (
                                <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                                    {words.linkText(row)}
                                </Box>
                            )}
                        </Box>
                        <Box sx={{ gridArea: "due", ...type("body-xs"), color: g.text.secondary }}>
                            {row.dueFrom === "sprint" ? (
                                <InfoTip title={words.runway.tips.sprintEnds}>
                                    {words.dueText(row)}
                                </InfoTip>
                            ) : (
                                words.dueText(row)
                            )}
                        </Box>
                        <Box
                            sx={{
                                gridArea: "status",
                                ...type("body-xs"),
                                fontWeight: 600,
                                color: WORD[row.verdict],
                                justifySelf: { xs: "end", md: "start" },
                            }}
                        >
                            <InfoTip title={words.runway.tips[row.verdict]}>
                                {words.runway.verdicts[row.verdict]}
                            </InfoTip>
                        </Box>
                    </Box>
                ))}
            </Box>
        </Box>
    );
};
