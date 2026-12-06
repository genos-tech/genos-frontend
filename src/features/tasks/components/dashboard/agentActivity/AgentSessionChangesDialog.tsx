import { Box } from "@mui/joy";

import { EmptyState } from "../../../../../components/ui/feedback/EmptyState";
import { SkeletonLines } from "../../../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../../../../i18n";
import { fmt } from "../../../../../i18n/interpolate";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { useAgentSessionChanges } from "../../../hooks/useAgentSessionChanges";
import type { AgentWorkPeriod, AgentWorkSession } from "../../../services/loadAgentWork";
import { formatAgentWhen } from "./agentActivityLinks";
import { AgentRow } from "./AgentProjectGroups";

type Props = {
    session: AgentWorkSession;
    teamId: string;
    days: AgentWorkPeriod;
    onClose: () => void;
};

/**
 * Every change of one session (MIP-2952), opened by "See changes" on its card. The list is
 * loaded by `run_id` so it is complete, not only the rows of the tab's own list. Each row opens
 * its item as in the tab's list. A failure stays in the dialog.
 */
export const AgentSessionChangesDialog = ({ session, teamId, days, onClose }: Props) => {
    const { t, locale } = useTranslation(withTasks);
    const a = t.tasks.dashboard.agentActivity;
    const view = useAgentSessionChanges(teamId, days, session.run_id);
    const title = `${a.agents[session.agent]} · ${fmt(a.sessions.span, {
        from: formatAgentWhen(session.started_at, locale) || "—",
        to: formatAgentWhen(session.ended_at, locale) || "—",
    })}`;

    let body;
    if (view.status === "loading") {
        body = <SkeletonLines label={a.sessions.changesLoading} lines={5} />;
    } else if (view.status === "error") {
        body = (
            <EmptyState
                action={{ label: a.states.retry, onClick: view.retry }}
                data-empty="agent-session-changes-error"
                size="sm"
                title={a.sessions.changesError}
            />
        );
    } else if (view.items.length === 0) {
        body = (
            <EmptyState
                data-empty="agent-session-changes-empty"
                size="sm"
                title={a.sessions.changesEmpty}
            />
        );
    } else {
        body = (
            <Box
                component="ul"
                data-testid="agent-session-changes"
                sx={{ listStyle: "none", m: 0, p: 0 }}
            >
                {view.items.map(({ item, projectId }) => (
                    <AgentRow
                        key={item.id}
                        item={item}
                        locale={locale}
                        projectId={projectId}
                        onOpen={onClose}
                    />
                ))}
            </Box>
        );
    }

    return (
        <ModalFrame
            size="lg"
            title={title}
            description={[
                fmt(a.sessions.items, {
                    changed: session.items_changed,
                    touched: session.items_touched,
                }),
                view.status === "ready" && view.items.length > 0
                    ? fmt(a.sessions.changesCount, { count: view.items.length })
                    : null,
            ]
                .filter(Boolean)
                .join(" · ")}
            open
            onClose={onClose}
        >
            {body}
        </ModalFrame>
    );
};
