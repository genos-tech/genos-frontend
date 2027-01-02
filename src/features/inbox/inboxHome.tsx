import { useEffect, useState } from "react";
import { Box, Sheet } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";

import { AgentQuestionCard } from "./components/AgentQuestionCard";
import { AnsweredQuestionLine } from "./components/AnsweredQuestionLine";
import { InboxHeader } from "./components/InboxHeader";
import { InboxSection } from "./components/InboxSection";
import { InboxTabHeader } from "./components/InboxTabHeader";
import { useInboxItems } from "./hooks/useInboxItems";
import type { AgentQuestionsState } from "./hooks/useOpenAgentQuestions";
import { InboxHomeProps } from "./types/inboxTypes";

import { PanelLoadFailed } from "../../components/ui/feedback/ScreenLoadFailed";
import { LayoutStyles } from "../../components/ui/styles/commonStyle";
import { useTranslation } from "../../i18n";
import { withInbox } from "../../i18n/sections/inbox";
import { InboxItemProps } from "../../types/common";
import { screenWhenLoaded } from "../../utils/preloadableLazy";
import { SupportReports } from "../safety/answer/SupportReports";
import { useBoardSummary, type BoardSummaryState } from "./agentWork/useBoardSummary";
import { useUnreadOnly } from "./unreadFilter";

type SectionProps = InboxHomeProps & {
    items: InboxItemProps[];
    unreadOnly: boolean;
    onShowAll: () => void;
};

// Its own chunk: the Inbox of a person who never opens the tab does not load it.
const AgentWorkSection = screenWhenLoaded(
    () => import("./agentWork/AgentWorkSection").then((module) => module.AgentWorkSection),
    PanelLoadFailed
);

const AGENTS_PATH = "/workspace/inbox/agents";
const ACTIVITIES_PATH = "/workspace/inbox/activities";
/** How long the bare Inbox address waits for the server on a first visit, before it opens as
 *  it always did. Later visits use the last answer and do not wait. */
export const FIRST_VISIT_WAIT_MS = 1000;

/** `/workspace/inbox`: on "Agent work" for a person who has connected an AI app, else on
 *  Activities. */
const InboxIndex = ({ summary }: { summary: BoardSummaryState }) => {
    const [waited, setWaited] = useState(false);
    useEffect(() => {
        const timer = window.setTimeout(() => setWaited(true), FIRST_VISIT_WAIT_MS);
        return () => window.clearTimeout(timer);
    }, []);
    if (!summary.settled && !waited) return null;
    const agents = summary.tab === "on" && summary.connected;
    return <Navigate to={agents ? AGENTS_PATH : ACTIVITIES_PATH} replace />;
};

// Wrapper component for Activities section with item routing
const ActivitiesSection = (props: SectionProps) => {
    const { itemId } = useParams<{ itemId?: string }>();
    const { items, useCM, myself, setMyself, socket, useTEM, useUISM } = props;
    const { t } = useTranslation(withInbox);

    // If there's an itemId in the URL, we could scroll to it or highlight it
    // For now, we just render the section normally
    return (
        <InboxSection
            // A new list when the filter changes: it holds its own read cards and scroll place.
            key={String(props.unreadOnly)}
            emptySubtitle={t.inbox.emptyStates.activitiesSubtitle}
            emptyTitle={t.inbox.emptyStates.activitiesTitle}
            isRequest={false}
            itemKeyPrefix="inbox-general-items-bubble"
            items={items}
            myself={myself}
            setMyself={setMyself}
            socket={socket}
            unreadOnly={props.unreadOnly}
            useCM={useCM}
            useTEM={useTEM}
            useUISM={useUISM}
            selectedItemId={
                itemId && !Number.isNaN(parseInt(itemId, 10)) ? parseInt(itemId, 10) : undefined
            }
            onItemChanged={props.useIM.funcSetInboxItems}
            onShowAll={props.onShowAll}
        />
    );
};

// No shared read (a test, or a screen mounted without the app shell): nothing to show.
const NO_QUESTIONS = {
    cards: [],
    history: [],
    answer: () => Promise.resolve(),
} satisfies Pick<AgentQuestionsState, "cards" | "history" | "answer">;

// Wrapper component for Requests section with item routing
const RequestsSection = (props: SectionProps) => {
    const { itemId } = useParams<{ itemId?: string }>();
    const { items, useCM, myself, setMyself, socket, useTEM, useUISM } = props;
    const { t } = useTranslation(withInbox);
    // Open agent questions (MIP-3286): read once for the whole app (MIP-3311, so the Inbox icon
    // and the Requests tab can count them) and again whenever the inbox refreshed, so an answer
    // given in a terminal or a chat clears the card with the rest.
    const { cards, history, answer } = props.useIM.questions ?? NO_QUESTIONS;
    // Reports for Genos support (MIP-4300): read once for the whole app, and again on opening
    // this tab.
    const support = props.useIM.support?.list;
    const readReports = props.useIM.support?.refresh;
    useEffect(() => {
        void readReports?.();
    }, [readReports]);
    const questions = cards.length > 0 || (history.length > 0 && !props.unreadOnly);

    return (
        <InboxSection
            // A new list when the filter changes: it holds its own read cards and scroll place.
            key={String(props.unreadOnly)}
            emptySubtitle={t.inbox.emptyStates.requestsSubtitle}
            emptyTitle={t.inbox.emptyStates.requestsTitle}
            isRequest={true}
            itemKeyPrefix="inbox-request-bubble"
            items={items}
            myself={myself}
            setMyself={setMyself}
            socket={socket}
            unreadOnly={props.unreadOnly}
            useCM={useCM}
            useTEM={useTEM}
            useUISM={useUISM}
            leading={
                questions || support ? (
                    <>
                        {support && <SupportReports {...support} />}
                        {questions && (
                            <div data-testid="agent-question-list">
                                {cards.map(({ question, outcome }) => (
                                    <AgentQuestionCard
                                        key={`${question.taskId}:${question.commentId}`}
                                        outcome={outcome}
                                        question={question}
                                        onAnswer={answer}
                                    />
                                ))}
                                {/* Answered anywhere in the last 14 days: a record, so it is not an
                            unread request and goes with that filter. */}
                                {!props.unreadOnly &&
                                    history.map((q) => (
                                        <AnsweredQuestionLine
                                            key={`${q.taskId}:${q.commentId}`}
                                            question={q}
                                        />
                                    ))}
                            </div>
                        )}
                    </>
                ) : undefined
            }
            selectedItemId={
                itemId && !Number.isNaN(parseInt(itemId, 10)) ? parseInt(itemId, 10) : undefined
            }
            onItemChanged={props.useIM.funcSetInboxItems}
            onShowAll={props.onShowAll}
        />
    );
};

export const InboxHome = (props: InboxHomeProps) => {
    const { useIM } = props;
    const { mode } = useColorScheme();
    const isDark = mode === "dark";

    const { activityInboxItems, requestInboxItems } = useInboxItems(useIM.inboxItems);
    const [unreadOnly, toggleUnreadOnly] = useUnreadOnly();
    // The empty state's button goes away with the filter, so focus goes to the chip.
    const showAll = () => {
        toggleUnreadOnly();
        document.querySelector<HTMLElement>('[data-testid="inbox-unread-filter"] button')?.focus();
    };
    const filterProps = { unreadOnly, onShowAll: showAll };

    const summary = useBoardSummary(props.myself.userId, props.myself.teamId);
    const onAgentsRoute = useLocation().pathname.includes("/inbox/agents");

    // Opening the Inbox, or its Agent work tab, reads the open questions at once: the app's own
    // read can be a minute old, and then "Needs you" says 0 beside an agent that asked (MIP-4279).
    const readQuestions = useIM.questions?.refresh;
    useEffect(() => {
        void readQuestions?.();
    }, [readQuestions, onAgentsRoute]);
    // A link straight to the tab shows it while the server has not answered yet.
    const agentWork = summary.tab === "on" || (onAgentsRoute && summary.tab === "unknown");
    const questionCount = useIM.openQuestionCount ?? 0;
    // Only one tab number counts the questions: "Agent work" when it is there.
    const requestCount = useIM.unReadRequestCount + (agentWork ? 0 : questionCount);

    const ls = isDark ? LayoutStyles.dark : LayoutStyles.light;

    return (
        <Box sx={LayoutStyles.outerWrapper}>
            <Sheet sx={{ width: "100%", ...ls.serviceSurface }}>
                {/* Background decorations */}

                {/* Header */}
                <InboxHeader
                    activityItems={activityInboxItems}
                    myself={props.myself}
                    unreadOnly={unreadOnly}
                    onItemsChanged={useIM.funcSetInboxItems}
                    onToggleUnreadOnly={toggleUnreadOnly}
                />

                {/* Tab Navigation */}
                <InboxTabHeader
                    agentWork={agentWork}
                    questionCount={useIM.openQuestionCount}
                    requestCount={requestCount > 0 ? requestCount : undefined}
                    activityCount={
                        useIM.unReadActivityCount > 0 ? useIM.unReadActivityCount : undefined
                    }
                />

                {/* Content Area with Routes */}
                <Box
                    sx={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        overflow: "hidden",
                        position: "relative",
                    }}
                >
                    <Routes>
                        {/* Requests routes */}
                        <Route
                            path="requests"
                            element={
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        height: "100%",
                                        animation: "fadeIn 0.3s ease",
                                        "@keyframes fadeIn": {
                                            from: { opacity: 0 },
                                            to: { opacity: 1 },
                                        },
                                    }}
                                >
                                    <RequestsSection
                                        {...props}
                                        {...filterProps}
                                        items={requestInboxItems}
                                    />
                                </Box>
                            }
                        />
                        <Route
                            path="requests/:itemId"
                            element={
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        height: "100%",
                                        animation: "fadeIn 0.3s ease",
                                        "@keyframes fadeIn": {
                                            from: { opacity: 0 },
                                            to: { opacity: 1 },
                                        },
                                    }}
                                >
                                    <RequestsSection
                                        {...props}
                                        {...filterProps}
                                        items={requestInboxItems}
                                    />
                                </Box>
                            }
                        />

                        {/* Activities routes */}
                        <Route
                            path="activities"
                            element={
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        height: "100%",
                                        animation: "fadeIn 0.3s ease",
                                        "@keyframes fadeIn": {
                                            from: { opacity: 0 },
                                            to: { opacity: 1 },
                                        },
                                    }}
                                >
                                    <ActivitiesSection
                                        {...props}
                                        {...filterProps}
                                        items={activityInboxItems}
                                    />
                                </Box>
                            }
                        />
                        <Route
                            path="activities/:itemId"
                            element={
                                <Box
                                    sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        height: "100%",
                                        animation: "fadeIn 0.3s ease",
                                        "@keyframes fadeIn": {
                                            from: { opacity: 0 },
                                            to: { opacity: 1 },
                                        },
                                    }}
                                >
                                    <ActivitiesSection
                                        {...props}
                                        {...filterProps}
                                        items={activityInboxItems}
                                    />
                                </Box>
                            }
                        />

                        <Route
                            path="agents"
                            element={
                                summary.tab === "off" ? (
                                    <Navigate to={ACTIVITIES_PATH} replace />
                                ) : (
                                    <AgentWorkSection
                                        // Nothing of one team stays on screen in another.
                                        key={props.myself.teamId}
                                        inboxItems={useIM.inboxItems}
                                        questions={useIM.questions ?? NO_QUESTIONS}
                                        teamId={props.myself.teamId}
                                        userId={props.myself.userId}
                                    />
                                )
                            }
                        />

                        <Route element={<InboxIndex summary={summary} />} path="" />
                        <Route element={<Navigate to={ACTIVITIES_PATH} replace />} path="*" />
                    </Routes>
                </Box>
            </Sheet>
        </Box>
    );
};
