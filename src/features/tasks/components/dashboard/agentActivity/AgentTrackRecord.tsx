import { useId, useState } from "react";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import { Box, Button, Link, Typography } from "@mui/joy";
import { useNavigate } from "react-router-dom";

import { DashboardCard, useNumberFormat } from "../../../../../components/ui/dashboard";
import { SkeletonLines } from "../../../../../components/ui/feedback/Skeleton";
import { useTranslation } from "../../../../../i18n";
import { fmt } from "../../../../../i18n/interpolate";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../../../theme/tokens";
import type { AgentTrackRecordView } from "../../../hooks/useAgentTrackRecord";
import type {
    TrackRecord,
    TrackRecordAgent,
    TrackRecordItem,
    TrackRecordMeasure,
} from "../../../services/loadAgentTrackRecord";
import { agentTargetPath } from "./agentActivityLinks";
import { AgentChip } from "./agentActivityParts";
import { activityRowsQuery, TRACK_RECORD_MIN_CHANGES } from "./trackRecordLinks";

const FIRST_SHOWN = 4;

const MEASURES: readonly TrackRecordMeasure[] = [
    "closes_reopened",
    "status_changed_back",
    "due_date_changed_back",
    "bodies_restored",
    "bodies_edited",
];

const Pair = ({
    count,
    total,
    label,
    testId,
}: {
    count: number;
    total: number;
    label: string;
    testId?: string;
}) => {
    const { t } = useTranslation(withTasks);
    const nf = useNumberFormat();
    const a = t.tasks.dashboard.agentActivity.record;
    return (
        <Box data-testid={testId} sx={{ minWidth: 0 }}>
            <Typography level="body-sm" sx={{ color: g.text.primary }}>
                <Box component="b" sx={{ fontWeight: 600 }}>
                    {nf.number(count)}
                </Box>{" "}
                <Box component="span" sx={{ color: g.text.secondary }}>
                    {fmt(a.ofTotal, { total: nf.number(total) })}
                </Box>
            </Typography>
            <Typography sx={{ ...type("caption"), color: g.text.secondary }}>{label}</Typography>
        </Box>
    );
};

const gapText = (
    gap: { lessThanHour: string; hours: string; days: string },
    hours: number
): string => {
    if (hours < 1) return gap.lessThanHour;
    if (hours < 24) return fmt(gap.hours, { count: Math.round(hours) });
    return fmt(gap.days, { count: Math.round(hours / 24) });
};

const ItemRow = ({ item, appLabel }: { item: TrackRecordItem; appLabel: string }) => {
    const { t, locale } = useTranslation(withTasks);
    const a = t.tasks.dashboard.agentActivity.record;
    const navigate = useNavigate();
    const path = agentTargetPath(
        { type: "task", id: item.task_id, project_id: item.project_id },
        null
    );
    const sentence = fmt(a.items[item.measure], {
        person: item.person || a.aPerson,
        app: appLabel,
        gap: gapText(a.gap, item.hours_between),
        value: item.person_value || a.noValue,
        agentValue: item.agent_value || a.noValue,
    });
    const when = new Date(item.changed_by_person_at).toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
    });
    const label = `#${item.display_id} ${item.title}`.trim();
    return (
        <Box
            component="li"
            data-testid="track-record-item"
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "64px minmax(0, 1fr)" },
                columnGap: 1.5,
                py: 0.75,
                minWidth: 0,
            }}
        >
            <Typography sx={{ ...type("caption"), color: g.text.secondary }}>{when}</Typography>
            <Box sx={{ minWidth: 0 }}>
                {path ? (
                    <Link
                        component="button"
                        level="body-sm"
                        sx={{ fontWeight: 600, textAlign: "start", overflowWrap: "anywhere" }}
                        type="button"
                        onClick={() => navigate(path)}
                    >
                        {label}
                    </Link>
                ) : (
                    <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                        {label}
                    </Typography>
                )}
                <Typography
                    level="body-sm"
                    sx={{ color: g.text.primary, overflowWrap: "anywhere" }}
                >
                    {sentence}{" "}
                    {path && (
                        <Link
                            component="button"
                            data-testid="track-record-see-both"
                            level="body-xs"
                            sx={{ color: g.text.secondary, textDecoration: "underline" }}
                            type="button"
                            onClick={() => navigate(`${path}${activityRowsQuery(item)}`)}
                        >
                            {a.seeBoth}
                        </Link>
                    )}
                </Typography>
            </Box>
        </Box>
    );
};

const AppRow = ({
    row,
    items,
    days,
    startOpen,
}: {
    row: TrackRecordAgent;
    items: TrackRecordItem[];
    days: number;
    startOpen: boolean;
}) => {
    const { t } = useTranslation(withTasks);
    const nf = useNumberFormat();
    const a = t.tasks.dashboard.agentActivity;
    const r = a.record;
    const [open, setOpen] = useState(startOpen);
    const [all, setAll] = useState(false);
    const listId = useId();
    const appLabel = a.agents[row.agent];
    const tooFew = row.changes < TRACK_RECORD_MIN_CHANGES;
    const nothing = !tooFew && row.changed === 0;
    const shown = all ? items : items.slice(0, FIRST_SHOWN);
    const hasLines = row.calls_refused.of > 0 || row.sessions_without_completion_comment.of > 0;
    const lines = hasLines && !tooFew && (
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2.5, rowGap: 0.5 }}>
            {row.calls_refused.of > 0 && (
                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                    {r.refused}{" "}
                    <Box component="b" sx={{ color: g.text.primary }}>
                        {nf.number(row.calls_refused.count)}
                    </Box>{" "}
                    {fmt(r.ofTotal, { total: nf.number(row.calls_refused.of) })}
                </Typography>
            )}
            {row.sessions_without_completion_comment.of > 0 && (
                <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                    {r.noComment}{" "}
                    <Box component="b" sx={{ color: g.text.primary }}>
                        {nf.number(row.sessions_without_completion_comment.count)}
                    </Box>{" "}
                    {fmt(r.ofTotal, {
                        total: nf.number(row.sessions_without_completion_comment.of),
                    })}
                </Typography>
            )}
        </Box>
    );
    return (
        <Box
            component="li"
            data-agent-kind={row.agent}
            data-testid="track-record-app"
            sx={{
                py: 1.5,
                minWidth: 0,
                borderBottom: `1px solid ${g.border.subtle}`,
                "&:last-child": { borderBottom: "none", pb: 0 },
                "&:first-of-type": { pt: 0 },
            }}
        >
            {tooFew ? (
                <Box sx={{ display: "grid", gap: 0.75 }}>
                    <Box>
                        <AgentChip agent={{ kind: row.agent }} label={appLabel} />
                    </Box>
                    <Typography data-testid="track-record-too-few" level="body-sm">
                        {row.changes === 1
                            ? fmt(r.tooFewOne, { days })
                            : fmt(r.tooFew, { count: row.changes, days })}
                    </Typography>
                </Box>
            ) : (
                <Box sx={{ display: "grid", gap: 1.25 }}>
                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns: {
                                xs: "repeat(2, minmax(0, 1fr))",
                                md: "minmax(180px, 1.6fr) repeat(5, minmax(0, 1fr))",
                            },
                            alignItems: "start",
                            gap: 1.5,
                        }}
                    >
                        <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" }, minWidth: 0 }}>
                            <AgentChip agent={{ kind: row.agent }} label={appLabel} />
                            <Typography
                                data-testid="track-record-summary"
                                level="body-sm"
                                sx={{ fontWeight: 600, color: g.text.primary, mt: 0.75 }}
                            >
                                {nothing
                                    ? fmt(r.nothing, { count: nf.number(row.changes) })
                                    : fmt(r.summary, {
                                          changed: nf.number(row.changed),
                                          changes: nf.number(row.changes),
                                      })}
                            </Typography>
                        </Box>
                        {!nothing &&
                            MEASURES.map((m) => (
                                <Pair
                                    key={m}
                                    count={row[m].count}
                                    label={r.measures[m]}
                                    testId={`track-record-${m}`}
                                    total={row[m].of}
                                />
                            ))}
                    </Box>
                    {(lines || (!nothing && items.length > 0)) && (
                        <Box
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 1,
                            }}
                        >
                            {lines || <span />}
                            {!nothing && items.length > 0 && (
                                <Button
                                    aria-controls={listId}
                                    aria-expanded={open}
                                    color="neutral"
                                    data-testid="track-record-toggle"
                                    size="sm"
                                    sx={{ "&:focus-visible": focusRing }}
                                    variant="plain"
                                    endDecorator={
                                        <KeyboardArrowDownRoundedIcon
                                            sx={{
                                                transform: open ? "rotate(180deg)" : "none",
                                                transition: "transform 120ms",
                                            }}
                                        />
                                    }
                                    onClick={() => setOpen((v) => !v)}
                                >
                                    {row.changed === 1
                                        ? open
                                            ? r.hideOne
                                            : r.showOne
                                        : fmt(open ? r.hide : r.show, { count: row.changed })}
                                </Button>
                            )}
                        </Box>
                    )}
                    {!nothing && items.length > 0 && open && (
                        <Box
                            aria-label={fmt(r.listLabel, { app: appLabel })}
                            component="ul"
                            id={listId}
                            sx={{
                                listStyle: "none",
                                m: 0,
                                py: 0.5,
                                ps: { xs: 1.5, sm: 2 },
                                pe: 0,
                                borderInlineStart: `2px solid ${g.border.subtle}`,
                                minWidth: 0,
                            }}
                        >
                            {shown.map((item) => (
                                <ItemRow
                                    key={`${item.agent_activity_id}-${item.person_activity_id}-${item.measure}`}
                                    appLabel={appLabel}
                                    item={item}
                                />
                            ))}
                            {items.length > FIRST_SHOWN && (
                                <Box component="li" sx={{ listStyle: "none", pt: 0.5 }}>
                                    <Button
                                        color="neutral"
                                        size="sm"
                                        variant="plain"
                                        onClick={() => setAll((v) => !v)}
                                    >
                                        {all
                                            ? r.showFewer
                                            : fmt(r.showMore, {
                                                  count: items.length - FIRST_SHOWN,
                                              })}
                                    </Button>
                                </Box>
                            )}
                            {row.changed > items.length && (
                                <Typography
                                    level="body-xs"
                                    sx={{ color: g.text.tertiary, pt: 0.5 }}
                                >
                                    {fmt(r.newestOnly, { count: items.length })}
                                </Typography>
                            )}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};

const forApp = (record: TrackRecord, app: TrackRecordAgent["agent"]): TrackRecordItem[] =>
    record.items.filter((i) => i.agent === app);

/**
 * "Changed by a person soon after" (MIP-2834): under the summary tiles of the Agent Activity tab,
 * per app of the viewer, how many of its changes a person changed soon after. Counts only. The
 * server holds only the viewer's own apps, so nothing about a teammate's app can reach this block.
 * Hidden when loading ended with no apps or with a failure; a skeleton while it loads.
 */
export const AgentTrackRecord = ({ view, days }: { view: AgentTrackRecordView; days: number }) => {
    const { t } = useTranslation(withTasks);
    const r = t.tasks.dashboard.agentActivity.record;
    if (view.status === "hidden") return null;
    if (view.status === "loading") {
        return (
            <DashboardCard
                data-testid="track-record-loading"
                skeleton={<SkeletonLines label={r.loading} lines={3} />}
                state="loading"
                title={r.title}
            />
        );
    }
    const first = view.record.agents.findIndex((row) => forApp(view.record, row.agent).length > 0);
    return (
        <DashboardCard
            data-testid="track-record"
            help={r.help}
            helpLabel={r.helpLabel}
            subtitle={fmt(r.subtitle, { days })}
            title={r.title}
        >
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid" }}>
                {view.record.agents.map((row, index) => (
                    <AppRow
                        key={row.agent}
                        days={days}
                        items={forApp(view.record, row.agent)}
                        row={row}
                        startOpen={index === first}
                    />
                ))}
            </Box>
        </DashboardCard>
    );
};
