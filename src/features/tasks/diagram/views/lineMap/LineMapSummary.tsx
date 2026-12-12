// The Line map in words (MIP-3116): a plain sentence on top saying what the view is for and when
// the work ends, and "How sure is this?" under the map saying what the dates rest on.
import { Box, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g, type } from "../../../../../theme/tokens";
import type { Schedule } from "../../utils/computeSchedule";
import { scheduleHeadline } from "../scheduleHeadline";
import { ViewHint } from "../ViewHint";
import { useLineMapText, type LineMapModel } from "./lineMapModel";

const PX = { px: 2 } as const;

/** What the view is for, which chain decides the end, and how that compares with the target. */
export const LineMapSummary = ({
    model,
    schedule,
}: {
    model: LineMapModel;
    schedule: Schedule;
}) => {
    const { text, dateText, gap } = useLineMapText();
    const words = text.summary;
    const { facts, isMilestone, info } = model;
    const h = scheduleHeadline(schedule);
    const deciding = facts.deciding;
    const scope = isMilestone ? words.milestone : words.task;
    const decides = deciding
        ? fmt(scope.red, {
              task: info.get(deciding.task.taskId)?.title || deciding.task.displayId || "",
              date: dateText(deciding.task.end),
          })
        : "";
    const against = (() => {
        if (!deciding) return "";
        if (h.against == null) return words.noTarget;
        const sprint = h.against === "sprint";
        if (h.kind === "after")
            return fmt(sprint ? words.afterSprint : words.afterDue, { count: h.days });
        if (h.kind === "before")
            return fmt(sprint ? words.beforeSprint : words.beforeDue, { count: h.days });
        return sprint ? words.onSprint : words.onDue;
    })();
    return (
        <Box
            data-testid="line-map-summary"
            sx={{
                ...PX,
                py: 1,
                flexShrink: 0,
                background: g.bg.subtle,
                borderBottom: `1px solid ${g.border.subtle}`,
            }}
        >
            <Typography level="title-sm" sx={{ color: g.text.primary, overflowWrap: "anywhere" }}>
                <ViewHint hint={`${text.tips.lines}${gap}${words.hint}`}>
                    {[facts.anyLink ? words.chains : words.noChains, decides, against]
                        .filter(Boolean)
                        .join(gap)}
                    {facts.late > 0 && (
                        <Box component="span" sx={{ color: g.danger.text }}>
                            {gap}
                            {fmt(words.lateTasks, { count: facts.late })}
                        </Box>
                    )}
                    {facts.dueAfterParent > 0 && (
                        <Box component="span" sx={{ color: g.danger.text }}>
                            {gap}
                            {fmt(words.dueAfterParent, { count: facts.dueAfterParent })}
                        </Box>
                    )}
                </ViewHint>
            </Typography>
        </Box>
    );
};

/** What the dates rest on, and what the map cannot know. */
export const LineMapSure = ({ model }: { model: LineMapModel }) => {
    const { text, gap } = useLineMapText();
    const words = text.sure;
    const { facts, isMilestone } = model;
    const { t } = useTranslation(withTasks);
    const count = { total: facts.total };
    const sentences = [
        facts.estimated > 0
            ? fmt(words.estimated, { ...count, count: facts.estimated })
            : words.allDue,
        facts.noEffort > 0 ? fmt(words.noEffort, { ...count, count: facts.noEffort }) : "",
        // With some links not loaded, nothing can be said about who has none.
        model.linksMissing
            ? t.tasks.diagram.errors.dependenciesPartial
            : facts.noLinks > 0
              ? fmt(words.noLinks, { count: facts.noLinks })
              : words.allLinked,
        facts.waitingOutside > 0
            ? fmt(isMilestone ? words.outsideMilestone : words.outsideTask, {
                  count: facts.waitingOutside,
              })
            : "",
    ].filter(Boolean);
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
            <ViewHint hint={words.hint} underline>
                <Box component="b" sx={{ color: g.text.primary }}>
                    {words.title}
                </Box>
            </ViewHint>{" "}
            {sentences.join(gap)}
            {facts.loop.length > 0 && (
                <Box component="span" sx={{ display: "block", color: g.danger.text }}>
                    {fmt(words.loop, {
                        tasks: facts.loop.map((t) => t.displayId ?? `#${t.taskId}`).join(", "),
                    })}
                </Box>
            )}
        </Box>
    );
};
