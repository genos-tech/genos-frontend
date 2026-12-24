import { useMemo } from "react";
import { Box, Sheet } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Navigate, Route, Routes, useParams } from "react-router-dom";

import { AgentQuestionCard } from "./components/AgentQuestionCard";
import { AnsweredQuestionLine } from "./components/AnsweredQuestionLine";
import { InboxHeader } from "./components/InboxHeader";
import { InboxSection } from "./components/InboxSection";
import { InboxTabHeader } from "./components/InboxTabHeader";
import { useInboxItems } from "./hooks/useInboxItems";
import type { AgentQuestionsState } from "./hooks/useOpenAgentQuestions";
import { InboxHomeProps } from "./types/inboxTypes";

import { LayoutStyles } from "../../components/ui/styles/commonStyle";
import { useTranslation } from "../../i18n";
import { withInbox } from "../../i18n/sections/inbox";
import { InboxItemProps } from "../../types/common";
import { SupportReports } from "../safety/answer/SupportReports";
import { useSupportReports } from "../safety/answer/useSupportReports";
import { useUnreadOnly } from "./unreadFilter";

type SectionProps = InboxHomeProps & {
    items: InboxItemProps[];
    unreadOnly: boolean;
    onShowAll: () => void;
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
    const reportsInInbox = useMemo(
        () => new Set(items.map((item) => String(item.itemOptionals?.report_id ?? ""))),
        [items]
    );
    const support = useSupportReports(reportsInInbox);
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
                    questionCount={useIM.openQuestionCount}
                    activityCount={
                        useIM.unReadActivityCount > 0 ? useIM.unReadActivityCount : undefined
                    }
                    requestCount={
                        useIM.unReadRequestCount + (useIM.openQuestionCount ?? 0) > 0
                            ? useIM.unReadRequestCount + (useIM.openQuestionCount ?? 0)
                            : undefined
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

                        {/* Default = Activities, matching the tab order
                            (it's the leftmost tab and where the steady
                            stream lands); the Requests badge still pulls
                            attention when something needs a decision. */}
                        <Route element={<Navigate to="activities" replace />} path="" />
                    </Routes>
                </Box>
            </Sheet>
        </Box>
    );
};
