// "How this project is managed" (MIP-4099): plain counts of the last seven days at the top of the
// Project tab. Every number opens its list; the list of what is to tidy is the weekly tidy report
// itself, with its buttons. No score, and no AI.

import { useCallback, useEffect, useState } from "react";
import { Box, Button, Typography } from "@mui/joy";
import { useSearchParams } from "react-router-dom";

import {
    DashboardCard,
    StatStrip,
    StatTile,
    useNumberFormat,
} from "../../../../components/ui/dashboard";
import { Spinner } from "../../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useAuth } from "../../../../context/authState";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { authApi } from "../../../../services/api";
import { g, type } from "../../../../theme/tokens";
import { GenosReportCard } from "../../../inbox/components/GenosReportCard";
import { GenosReportV2, parseGenosReportV2 } from "../../../inbox/utils/genosReportV2";
import {
    DEFAULT_AGENT_FILTERS,
    writeAgentFilters,
} from "../../agentActivity/agentActivityFilters";
import { DASHBOARD_VIEW_PARAM } from "./dashboardTab";

type Counts = {
    new: { total: number; ai: number; people: number; auto: number };
    closed: number;
    placed: number;
    to_tidy: number;
    before: number | null;
};

type List = "new" | "closed" | "placed" | "tidy";

type Props = {
    projectId: number;
    teamId: string;
    userId: string;
};

const ListDialog = ({
    projectId,
    teamId,
    userId,
    list,
    title,
    onClose,
}: Props & { list: List | null; title: string; onClose: () => void }) => {
    const { t } = useTranslation(withTasks);
    const m = t.tasks.dashboard.managed;
    const { accessToken } = useAuth();
    const [read, setRead] = useState<{ list: List; report: GenosReportV2 | null } | null>(null);

    useEffect(() => {
        if (!list) {
            setRead(null);
            return;
        }
        let live = true;
        const done = (report: GenosReportV2 | null) => live && setRead({ list, report });
        const api = authApi(accessToken);
        if (api) {
            api.get(`/task/tidy-card/${projectId}/`, { params: { list } }).then(
                (res) => done(parseGenosReportV2(res.data)),
                () => done(null)
            );
        } else done(null);
        return () => {
            live = false;
        };
    }, [accessToken, projectId, list]);

    const current = read && read.list === list ? read : null;
    return (
        <ModalFrame open={list !== null} size="xl" title={title} onClose={onClose}>
            {!current ? (
                <Spinner caption={m.reading} />
            ) : current.report ? (
                <GenosReportCard report={current.report} teamId={teamId} userId={userId} />
            ) : (
                <Typography role="alert" sx={{ ...type("body-sm"), color: g.danger.text }}>
                    {m.failed}
                </Typography>
            )}
        </ModalFrame>
    );
};

export const ManagedCard = ({ projectId, teamId, userId }: Props) => {
    const { t } = useTranslation(withTasks);
    const m = t.tasks.dashboard.managed;
    const nf = useNumberFormat();
    const { accessToken } = useAuth();
    const [, setSearch] = useSearchParams();
    const [list, setList] = useState<List | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [read, setRead] = useState<{ projectId: number; counts: Counts | null } | null>(null);

    useEffect(() => {
        // A list that is open may be changing what is counted: read again once it closes.
        if (list !== null) return;
        const api = authApi(accessToken);
        if (!api) return;
        let live = true;
        api.get(`/task/tidy-card/${projectId}/`).then(
            (res) => live && setRead({ projectId, counts: res.data as Counts }),
            () => live && setRead({ projectId, counts: null })
        );
        return () => {
            live = false;
        };
    }, [accessToken, projectId, attempt, list]);

    const close = useCallback(() => setList(null), []);
    const current = read?.projectId === projectId ? read : null;
    const counts = current?.counts;
    const titles: Record<List, string> = {
        new: m.newTasks,
        closed: m.closed,
        placed: m.placed,
        tidy: m.toTidy,
    };

    // One write of the address for the tab and its filter: the address is the tab
    // (`useDashboardTab`), and two writes in one press would undo each other.
    const showAiChanges = () =>
        setSearch(
            (prev) => {
                const next = writeAgentFilters(prev, { ...DEFAULT_AGENT_FILTERS, projectId });
                next.set(DASHBOARD_VIEW_PARAM, "agent");
                return next;
            },
            { replace: true }
        );

    return (
        <>
            <DashboardCard
                data-testid="managed-card"
                errorTitle={m.failed}
                retryLabel={m.retry}
                state={!current ? "loading" : counts ? "ready" : "error"}
                subtitle={m.period}
                title={m.title}
                onRetry={() => setAttempt((n) => n + 1)}
            >
                {counts && (
                    <>
                        <StatStrip ariaLabel={m.title}>
                            <StatTile
                                raw={counts.new.total}
                                value={nf.number(counts.new.total)}
                                label={
                                    // Two lines of their own: beside the number the split wraps
                                    // badly on a phone.
                                    <Typography
                                        component="span"
                                        sx={{ ...type("body-xs"), color: g.text.secondary }}
                                    >
                                        {m.newTasks}
                                        {counts.new.total > 0 && (
                                            <Box component="span" sx={{ display: "block" }}>
                                                {fmt(m.split, {
                                                    ai: nf.number(counts.new.ai),
                                                    people: nf.number(counts.new.people),
                                                })}
                                            </Box>
                                        )}
                                    </Typography>
                                }
                                onClick={() => setList("new")}
                            />
                            <StatTile
                                label={m.closed}
                                raw={counts.closed}
                                value={nf.number(counts.closed)}
                                onClick={() => setList("closed")}
                            />
                            <StatTile
                                label={m.placed}
                                raw={counts.placed}
                                sub={`/ ${nf.number(counts.new.total)}`}
                                value={nf.number(counts.placed)}
                                onClick={() => setList("placed")}
                            />
                            <StatTile
                                label={m.toTidy}
                                raw={counts.to_tidy}
                                value={nf.number(counts.to_tidy)}
                                sub={
                                    counts.before !== null && counts.before !== counts.to_tidy
                                        ? fmt(m.was, { n: nf.number(counts.before) })
                                        : undefined
                                }
                                onClick={() => setList("tidy")}
                            />
                        </StatStrip>
                        <Box sx={{ mt: 0.5 }}>
                            <Button
                                color="neutral"
                                size="sm"
                                variant="plain"
                                onClick={showAiChanges}
                            >
                                {m.aiChanges}
                            </Button>
                        </Box>
                    </>
                )}
            </DashboardCard>
            <ListDialog
                list={list}
                projectId={projectId}
                teamId={teamId}
                title={list ? titles[list] : ""}
                userId={userId}
                onClose={close}
            />
        </>
    );
};
