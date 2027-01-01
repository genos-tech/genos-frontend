import { useMemo } from "react";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import PendingActionsRoundedIcon from "@mui/icons-material/PendingActionsRounded";
import SmartToyRoundedIcon from "@mui/icons-material/SmartToyRounded";
import { Box } from "@mui/joy";
import { useLocation, useNavigate } from "react-router-dom";

import { TabStrip, type TabItem } from "../../../components/ui/feedback/TabStrip";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";

type InboxTab = "agents" | "requests" | "activities";

type InboxTabHeaderProps = {
    requestCount?: number;
    /** Agent questions waiting on the person (MIP-3311). With `agentWork` they are that tab's
     *  number and not part of `requestCount`; without it they are part of it. */
    questionCount?: number;
    /** The server has the "Agent work" tab (MIP-4201). It goes first. */
    agentWork?: boolean;
    /** Unread activities (MIP-1627). Shown plain: a notice is not a decision waiting on you. */
    activityCount?: number;
};

const PATHS: Record<InboxTab, string> = {
    agents: "/workspace/inbox/agents",
    activities: "/workspace/inbox/activities",
    requests: "/workspace/inbox/requests",
};

export const InboxTabHeader = ({
    requestCount,
    questionCount = 0,
    activityCount,
    agentWork = false,
}: InboxTabHeaderProps) => {
    const { t } = useTranslation(withInbox);
    const navigate = useNavigate();
    const location = useLocation();

    // Determine active tab from URL
    const activeTab: InboxTab = location.pathname.includes("/inbox/agents")
        ? "agents"
        : location.pathname.includes("/activities")
          ? "activities"
          : "requests";

    // Activities first (left): it is the default landing and where the
    // steady stream (notices + the Genos digest) lives; Requests sit on
    // the right with the count pulling attention when needed.
    const tabs = useMemo<TabItem[]>(() => {
        // What the number is, for a mouse and (long press) a finger.
        const questions = (title: string) =>
            questionCount > 0
                ? { title, hint: fmt(t.inbox.tabs.questionsWaiting, { count: questionCount }) }
                : {};
        const agents: TabItem = {
            id: "agents",
            label: t.inbox.tabs.agentWork,
            icon: <SmartToyRoundedIcon />,
            count: questionCount > 0 ? questionCount : undefined,
            attention: true,
            ...questions(t.inbox.tabs.agentWork),
        };
        return [
            ...(agentWork ? [agents] : []),
            {
                id: "activities",
                label: t.inbox.tabs.activities,
                icon: <NotificationsActiveRoundedIcon />,
                count: activityCount,
            },
            {
                id: "requests",
                label: t.inbox.tabs.requests,
                icon: <PendingActionsRoundedIcon />,
                count: requestCount,
                attention: true,
                ...(agentWork ? {} : questions(t.inbox.tabs.requests)),
            },
        ];
    }, [t, requestCount, questionCount, activityCount, agentWork]);

    return (
        <Box sx={{ px: { xs: 1.5, md: 3 }, pt: { xs: 0.5, md: 1 }, minWidth: 0 }}>
            <TabStrip
                ariaLabel={t.inbox.tabs.ariaLabel}
                tabs={tabs}
                value={activeTab}
                appHints
                onChange={(id) => navigate(PATHS[id as InboxTab])}
            />
        </Box>
    );
};

export type { InboxTab };
