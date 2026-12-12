import { useMemo } from "react";
import { Box, Typography } from "@mui/joy";

import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import { formatMonthDay } from "../../../../utils/calendarDate";
import { ToneLabel } from "../../components/meta/ToneLabel";
import type { Schedule } from "../utils/computeSchedule";
import { scheduleHeadline } from "./scheduleHeadline";

// A count is a `ToneLabel` (a flex box), which a text underline does not reach: a dotted line
// under it says the same "there is an explanation here".
const countSx = {
    display: "inline-flex",
    textDecorationLine: "none",
    borderBottom: `1px dotted ${g.text.tertiary}`,
    borderRadius: 0,
} as const;

/**
 * The headline over the schedule views (MIP-3113): "Finishes Dec 18, on the due date, no spare
 * day", then how many tasks are past their due date, over (as their rows say), have no spare day,
 * or have a date worked out. Nothing is drawn when no open work is left: the view says that. It is the
 * one verdict of the schedule views; the On track / At risk chip stays in Graph, where it is
 * drawn, so the two never disagree.
 */
export const ScheduleHeadlineLine = ({ schedule }: { schedule: Schedule }) => {
    const { t, locale } = useTranslation(withTasks);
    const h = useMemo(() => scheduleHeadline(schedule), [schedule]);
    const text = t.tasks.diagram.headline;
    const tips = t.tasks.diagram.tips;
    const date = h.finish == null ? "" : (formatMonthDay(h.finish, locale) ?? h.finish);
    if (h.kind === "none") return null;
    const sentence = (() => {
        switch (h.kind) {
            case "lands":
                return fmt(text.lands, { date });
            case "onTarget":
                return fmt(h.against === "sprint" ? text.onSprint : text.onDue, { date });
            case "before":
                return fmt(h.against === "sprint" ? text.beforeSprint : text.beforeDue, {
                    date,
                    count: h.days,
                });
            case "after":
                return fmt(h.against === "sprint" ? text.afterSprint : text.afterDue, {
                    date,
                    count: h.days,
                });
        }
    })();

    return (
        <Box
            data-testid="schedule-headline"
            sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                columnGap: 1.5,
                rowGap: 0.5,
                px: 2.5,
                py: 1,
                flexShrink: 0,
                borderBottom: `1px solid ${g.border.subtle}`,
            }}
        >
            <Typography level="title-sm" sx={{ color: g.text.primary, minWidth: 0 }}>
                <InfoTip
                    placement="bottom"
                    title={
                        h.against === "due"
                            ? tips.landsDue
                            : h.against === "sprint"
                              ? tips.landsSprint
                              : tips.lands
                    }
                >
                    {sentence}
                </InfoTip>
            </Typography>
            {h.late > 0 && (
                <InfoTip placement="bottom" sx={countSx} title={tips.late}>
                    <ToneLabel tone="danger">{fmt(text.late, { count: h.late })}</ToneLabel>
                </InfoTip>
            )}
            {h.over > 0 && (
                <InfoTip placement="bottom" sx={countSx} title={tips.overCount}>
                    <ToneLabel tone="danger">{fmt(text.over, { count: h.over })}</ToneLabel>
                </InfoTip>
            )}
            {h.noSpare > 0 && (
                <InfoTip placement="bottom" sx={countSx} title={tips.noSpare}>
                    <ToneLabel tone="neutral">{fmt(text.noSpare, { count: h.noSpare })}</ToneLabel>
                </InfoTip>
            )}
            {h.estimated > 0 && (
                <InfoTip placement="bottom" sx={countSx} title={tips.estimated}>
                    <ToneLabel tone="neutral">
                        {fmt(text.estimated, { count: h.estimated })}
                    </ToneLabel>
                </InfoTip>
            )}
        </Box>
    );
};
