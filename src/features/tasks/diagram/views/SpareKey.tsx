// The key of the "days over" bars: one entry per mark that is on screen, drawn with the same
// paint as the bars.

import { Box } from "@mui/joy";

import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import { FinishFlag } from "./lineMap/StatusDot";
import { ScheduleKey, type ScheduleKeyItem } from "./ScheduleKey";
import { spareFill } from "./spareStyle";

export type SpareMark = { spare: number; estimated: boolean };

type Props = {
    /** The bars on screen. */
    marks: readonly SpareMark[];
    /** What the line stands for here, and its explanation. */
    line: { label: string; tip: string };
    overTip: string;
    spareTip: string;
    rtl: boolean;
};

const Sample = ({ over, estimated = false }: { over: boolean; estimated?: boolean }) => (
    <Box
        component="span"
        sx={{
            display: "block",
            boxSizing: "border-box",
            width: 14,
            height: 8,
            ...spareFill(over, estimated),
            ...(over
                ? { borderStartEndRadius: g.radius.full, borderEndEndRadius: g.radius.full }
                : { borderStartStartRadius: g.radius.full, borderEndStartRadius: g.radius.full }),
        }}
    />
);

export const SpareKey = ({ marks, line, overTip, spareTip, rtl }: Props) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.runway;
    const items: ScheduleKeyItem[] = [];
    // A kind whose bars are all estimated is shown dashed, as it is drawn.
    const kind = (over: boolean, label: string, tip: string) => {
        const bars = marks.filter((m) => (over ? m.spare < 0 : m.spare > 0));
        if (bars.length === 0) return;
        items.push({
            label,
            tip,
            node: <Sample estimated={bars.every((m) => m.estimated)} over={over} />,
        });
    };
    kind(true, text.keyOver, overTip);
    kind(false, text.colSpare, spareTip);
    if (marks.some((m) => m.estimated && m.spare !== 0))
        items.push({
            label: t.tasks.diagram.lineMap.legendWorkedOut,
            tip: t.tasks.diagram.tips.barDashed,
            node: (
                <Box component="span" sx={{ display: "flex", gap: "2px" }}>
                    <Sample over={false} estimated />
                    <Sample estimated over />
                </Box>
            ),
        });
    // The line under its flag, as the column names draw it. A phone has no column names, so no
    // flag: there the sample is the line alone.
    items.push({
        ...line,
        node: (
            <>
                <Box component="span" sx={{ display: { xs: "none", md: "flex" } }}>
                    <svg height="16" viewBox="0 0 12 16" width="12">
                        <FinishFlag dir={rtl ? -1 : 1} x={rtl ? 10 : 2} y={5} />
                    </svg>
                </Box>
                <Box
                    component="span"
                    sx={{
                        display: { xs: "block", md: "none" },
                        width: "1px",
                        height: 16,
                        mx: "4px",
                        background: g.text.tertiary,
                    }}
                />
            </>
        ),
    });
    return <ScheduleKey items={items} testId="runway-key" />;
};
