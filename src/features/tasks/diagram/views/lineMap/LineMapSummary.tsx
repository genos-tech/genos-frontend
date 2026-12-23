// The Line map in numbers (MIP-3116, shortened in MIP-3159): when the work ends on top, and what
// the dates rest on under the map. The sentences behind each number are in its tooltip.
import { Box, Typography } from "@mui/joy";

import { InfoTip } from "../../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, type } from "../../../../../theme/tokens";
import type { Schedule } from "../../utils/computeSchedule";
import { scheduleHeadline } from "../scheduleHeadline";
import { SharedPersonNote } from "../SharedPersonNote";
import { useLineMapText, type LineMapModel } from "./lineMapModel";
import { FlagIcon, StatusIcon } from "./StatusDot";

const PX = { px: 2 } as const;
const ITEM = { display: "inline-flex", alignItems: "center", gap: 0.75 } as const;

/** When the work ends against its target, and how many tasks are late. */
export const LineMapSummary = ({
    model,
    schedule,
    preview,
}: {
    model: LineMapModel;
    schedule: Schedule;
    /** While a date is dragged: the schedule as the drop would make it. */
    preview?: Schedule | null;
}) => {
    const { text, dateText, gap } = useLineMapText();
    const { t } = useTranslation(withTasks);
    const head = t.tasks.diagram.headline;
    const { facts, info } = model;
    const h = scheduleHeadline(preview ?? schedule);
    const sprint = h.against === "sprint";
    const sentence = {
        none: "",
        lands: head.lands,
        onTarget: sprint ? head.onSprint : head.onDue,
        before: sprint ? head.beforeSprint : head.beforeDue,
        after: sprint ? head.afterSprint : head.afterDue,
    }[h.kind];
    const deciding = facts.deciding?.task;
    // A line of one task sets nothing but its own date: there is no chain to name.
    const decides =
        deciding && facts.chain.length > 1
            ? fmt(text.summary.decides, {
                  task: info.get(deciding.taskId)?.title || deciding.displayId || "",
              })
            : "";
    if (!sentence && facts.late === 0) return null;
    return (
        <Box
            data-testid="line-map-summary"
            sx={{
                ...PX,
                py: 1,
                flexShrink: 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 2,
                rowGap: 0.5,
                background: g.bg.subtle,
                borderBottom: `1px solid ${g.border.subtle}`,
            }}
        >
            {sentence && (
                <Typography
                    component="span"
                    level="title-sm"
                    sx={{ color: g.text.primary, minWidth: 0 }}
                >
                    <InfoTip
                        sx={ITEM}
                        title={[decides, text.summary.hint].filter(Boolean).join(gap)}
                    >
                        <FlagIcon />
                        {fmt(sentence, { date: dateText(h.finish), count: h.days })}
                    </InfoTip>
                </Typography>
            )}
            {facts.late > 0 && (
                <Typography component="span" level="title-sm" sx={{ color: g.danger.text }}>
                    <InfoTip sx={ITEM} title={text.tips.late}>
                        <StatusIcon look="todo" late />
                        {fmt(head.late, { count: facts.late })}
                    </InfoTip>
                </Typography>
            )}
        </Box>
    );
};

/** What the dates rest on, and what the map cannot know: a few counts, each explained on hover. */
export const LineMapSure = ({ model }: { model: LineMapModel }) => {
    const { text } = useLineMapText();
    const words = text.sure;
    const { facts, isMilestone } = model;
    const { t } = useTranslation(withTasks);
    const item = (count: number, short: string, long: string) =>
        count > 0
            ? [
                  {
                      short: fmt(short, { count, total: facts.total }),
                      long: fmt(long, { count, total: facts.total }),
                  },
              ]
            : [];
    const items = [
        ...item(facts.estimated, words.estimatedShort, words.estimated),
        ...item(facts.noEffort, words.noEffortShort, words.noEffort),
        // With some links not loaded, nothing can be said about who has none.
        ...(model.linksMissing ? [] : item(facts.noLinks, words.noLinksShort, words.noLinks)),
        ...item(
            facts.waitingOutside,
            words.outsideShort,
            isMilestone ? words.outsideMilestone : words.outsideTask
        ),
        ...item(facts.dueAfterParent, words.dueAfterParentShort, text.summary.dueAfterParent),
    ];
    return (
        <Box
            data-testid="line-map-sure"
            sx={{
                ...PX,
                py: 1,
                flexShrink: 0,
                ...type("body-xs"),
                color: g.text.secondary,
                background: g.bg.subtle,
                borderTop: `1px solid ${g.border.default}`,
            }}
        >
            <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2, rowGap: 0.5 }}>
                <InfoTip title={words.hint}>
                    <Box component="b" sx={{ color: g.text.primary, fontWeight: 600 }}>
                        {words.title}
                    </Box>
                </InfoTip>
                {items.map((i) => (
                    <InfoTip key={i.short} title={i.long}>
                        {i.short}
                    </InfoTip>
                ))}
                <SharedPersonNote count={facts.sharedPerson} />
                {model.linksMissing ? (
                    <span>{t.tasks.diagram.errors.dependenciesPartial}</span>
                ) : (
                    items.length === 0 && <span>{words.allDue}</span>
                )}
            </Box>
            {facts.loop.length > 0 && (
                <Box component="span" sx={{ display: "block", color: g.danger.text }}>
                    {fmt(words.loop, {
                        tasks: facts.loop.map((o) => o.displayId ?? `#${o.taskId}`).join(", "),
                    })}
                </Box>
            )}
        </Box>
    );
};
