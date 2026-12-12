// The key under a schedule view: the Line map's and both Runways'. A mark and one or two words
// each, what it means in the word's tooltip.

import type { ReactNode } from "react";
import { Box } from "@mui/joy";

import { InfoTip } from "../../../../components/ui/InfoTip";
import { g, type } from "../../../../theme/tokens";

export type ScheduleKeyItem = { label: string; tip: string; node: ReactNode };

export const ScheduleKey = ({
    items,
    testId,
}: {
    items: readonly ScheduleKeyItem[];
    testId: string;
}) => (
    <Box
        data-testid={testId}
        sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 0.75,
            columnGap: 2,
            px: 2,
            py: 1,
            color: g.text.secondary,
            ...type("body-xs"),
            flexShrink: 0,
            borderTop: `1px solid ${g.border.subtle}`,
        }}
    >
        {items.map((item) => (
            <InfoTip
                key={item.label}
                title={item.tip}
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
            >
                <Box aria-hidden="true" component="span" sx={{ display: "flex" }}>
                    {item.node}
                </Box>
                {item.label}
            </InfoTip>
        ))}
    </Box>
);
