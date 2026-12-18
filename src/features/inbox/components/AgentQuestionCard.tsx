import { useEffect, useRef, useState } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import QuestionAnswerRoundedIcon from "@mui/icons-material/QuestionAnswerRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Button, IconButton, Input, Stack, Typography } from "@mui/joy";

import { Bubble } from "../../../components/ui/bubble";
import { InfoTip } from "../../../components/ui/InfoTip";
import { invisibleHitAreaSx } from "../../../components/ui/touchTargets";
import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import { extractYYYYMMDD } from "../../../utils/dateUtils";
import { recommendedOption, type AgentQuestion } from "../services/agentQuestions";
import { InboxItemAvatar } from "./InboxItemAvatar";
import { InboxLinkChip } from "./InboxLinkChip";

/** What a tap did, kept by the list so the card keeps showing it after the refresh drops the
 *  question from the open ones. */
export type QuestionOutcome =
    | { kind: "saving"; answer: string }
    | { kind: "saved"; answer: string }
    | { kind: "already"; answer: string; where: string | null }
    | { kind: "failed" };

type Props = {
    question: AgentQuestion;
    outcome?: QuestionOutcome;
    /** A tapped option (a string) or the text typed for a question that has no options. */
    onAnswer: (question: AgentQuestion, answer: string | { text: string }) => void;
};

/**
 * An agent's question, as an Inbox card (MIP-3286). Same frame as every other card: the type's
 * tile, the question as the one title line, the task it sits on as the quiet link, then the
 * options. The one the asking agent recommends is the solid button with a star; the rest are
 * quiet outlines. Tapping answers and the card says so in place. Answering is optional: the
 * person may answer anywhere else (terminal, chat), which clears the card by itself, and a card
 * left alone changes nothing (no badge, no reminder).
 */
export const AgentQuestionCard = ({ question, outcome, onAnswer }: Props) => {
    const { t } = useTranslation(withInbox);
    const urlLinkModal = useUrlLinkModal();
    const recommended = recommendedOption(question);
    const settled = outcome?.kind === "saved" || outcome?.kind === "already" ? outcome : null;
    const saving = outcome?.kind === "saving";
    // A question with no options takes a few words instead (MIP-3310). Optional like the taps.
    const [typed, setTyped] = useState("");
    const canSend = typed.trim() !== "" && !saving;
    const send = () => {
        if (canSend) onAnswer(question, { text: typed.trim() });
    };
    // Answering removes the button that has focus: hand focus to the answer line that replaces it
    // (only on the change, not for a card that was already settled when it appeared).
    const answerRef = useRef<HTMLElement>(null);
    const wasSettled = useRef(settled !== null);
    useEffect(() => {
        if (settled && !wasSettled.current) answerRef.current?.focus();
        wasSettled.current = settled !== null;
    }, [settled]);
    const taskLabel = [question.displayId, question.taskTitle].filter(Boolean).join(" ");

    return (
        <Bubble
            align="gutter"
            bodyOffset={0.25}
            layout="compact"
            narrowBody="beside"
            sx={{ py: 1.5, px: { xs: 1.5, md: 2 } }}
            avatar={
                <InboxItemAvatar
                    actor={null}
                    byGenos={false}
                    Icon={QuestionAnswerRoundedIcon}
                    tone="accent"
                />
            }
            header={
                <Stack alignItems="flex-start" direction="row" spacing={1.5}>
                    <Typography
                        component="p"
                        sx={{
                            ...type("body-md"),
                            color: g.text.primary,
                            m: 0,
                            flex: 1,
                            minWidth: 0,
                            overflowWrap: "anywhere",
                            whiteSpace: "pre-wrap",
                        }}
                    >
                        {question.question}
                    </Typography>
                    {/* The reassurance, in a tooltip that also opens on a tap. */}
                    <InfoTip
                        label={t.inbox.agentQuestion.hintLabel}
                        title={t.inbox.agentQuestion.hint}
                        control={
                            <Box
                                component="button"
                                type="button"
                                sx={{
                                    display: "inline-flex",
                                    p: 0,
                                    border: 0,
                                    bgcolor: "transparent",
                                    color: g.text.tertiary,
                                    cursor: "help",
                                    ...invisibleHitAreaSx(),
                                }}
                            >
                                <InfoOutlinedIcon sx={{ fontSize: 16 }} />
                            </Box>
                        }
                    />
                </Stack>
            }
        >
            {/* Second line: what kind of card, then the task it is about, then the due date. */}
            <Box
                sx={{
                    ...type("body-xs"),
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    columnGap: 1,
                    rowGap: 0.25,
                    minWidth: 0,
                    mt: 0.25,
                    color: g.text.secondary,
                }}
            >
                <Box
                    component="span"
                    sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                >
                    <QuestionAnswerRoundedIcon sx={{ fontSize: 14 }} />
                    {t.inbox.requestTypes.agentQuestion}
                </Box>
                {taskLabel !== "" && urlLinkModal && question.path !== "" && (
                    <InboxLinkChip
                        Icon={TaskAltRoundedIcon}
                        label={taskLabel}
                        onClick={() =>
                            urlLinkModal.openModalByHref(question.path, {
                                fullPageHref: question.path,
                            })
                        }
                    />
                )}
                {question.dueDate && !settled && (
                    <Box
                        component="span"
                        sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                    >
                        <ScheduleRoundedIcon sx={{ fontSize: 14 }} />
                        {fmt(t.inbox.agentQuestion.due, {
                            date: extractYYYYMMDD(question.dueDate),
                        })}
                    </Box>
                )}
            </Box>

            {/* Answering is not opening a card. */}
            <Box sx={{ mt: 1 }} onClick={(event) => event.stopPropagation()}>
                {outcome?.kind === "failed" && (
                    <Typography color="danger" level="body-xs" role="alert" sx={{ mb: 0.75 }}>
                        {t.inbox.agentQuestion.failed}
                    </Typography>
                )}
                {settled ? (
                    <Typography
                        ref={answerRef}
                        aria-live="polite"
                        data-testid="agent-question-answer"
                        level="body-sm"
                        tabIndex={-1}
                        startDecorator={
                            <CheckRoundedIcon sx={{ fontSize: 16, color: g.success.text }} />
                        }
                        sx={{
                            color: g.text.secondary,
                            overflowWrap: "anywhere",
                            "&:focus": { outline: "none" },
                        }}
                    >
                        {settled.kind === "already"
                            ? fmt(
                                  settled.where
                                      ? t.inbox.agentQuestion.alreadyWhere
                                      : t.inbox.agentQuestion.already,
                                  { answer: settled.answer, where: settled.where ?? "" }
                              )
                            : fmt(t.inbox.agentQuestion.answered, { answer: settled.answer })}
                    </Typography>
                ) : (
                    <Stack
                        alignItems="center"
                        direction="row"
                        sx={{
                            columnGap: 1,
                            rowGap: 1,
                            flexWrap: "wrap",
                            ...invisibleHitAreaSx("& .MuiButton-root"),
                        }}
                    >
                        {question.options.length === 0 && (
                            <Input
                                aria-label={t.inbox.agentQuestion.answerPlaceholder}
                                disabled={saving}
                                placeholder={t.inbox.agentQuestion.answerPlaceholder}
                                size="sm"
                                sx={{ flex: "1 1 14rem", minWidth: 0 }}
                                value={typed}
                                endDecorator={
                                    <IconButton
                                        aria-label={t.inbox.agentQuestion.send}
                                        color="primary"
                                        disabled={!canSend}
                                        loading={saving}
                                        size="sm"
                                        variant="solid"
                                        onClick={send}
                                    >
                                        <SendRoundedIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                }
                                slotProps={{
                                    input: {
                                        autoComplete: "off",
                                        enterKeyHint: "send",
                                        maxLength: 1000,
                                        name: "agent-question-answer",
                                    },
                                }}
                                onChange={(event) => setTyped(event.target.value)}
                                onKeyDown={(event) => {
                                    // Enter sends; not while an IME is still composing.
                                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                                        event.preventDefault();
                                        send();
                                    }
                                }}
                            />
                        )}
                        {question.options.map((option) => {
                            const isRecommended = option === recommended;
                            const chosen = saving && outcome.answer === option;
                            return (
                                <Button
                                    key={option}
                                    color={isRecommended ? "primary" : "neutral"}
                                    disabled={saving && !chosen}
                                    loading={chosen}
                                    size="sm"
                                    sx={{ maxWidth: "100%", textAlign: "start" }}
                                    variant={isRecommended ? "solid" : "outlined"}
                                    aria-label={
                                        isRecommended
                                            ? fmt(t.inbox.agentQuestion.recommendedOption, {
                                                  option,
                                              })
                                            : undefined
                                    }
                                    startDecorator={
                                        isRecommended ? (
                                            <StarRoundedIcon sx={{ fontSize: 16 }} />
                                        ) : undefined
                                    }
                                    onClick={() => onAnswer(question, option)}
                                >
                                    {option}
                                </Button>
                            );
                        })}
                        {/* The agent recommended something that is not one of the options. */}
                        {question.recommendation !== "" && recommended === null && (
                            <Typography
                                level="body-xs"
                                startDecorator={<StarRoundedIcon sx={{ fontSize: 14 }} />}
                                sx={{ color: g.text.secondary, overflowWrap: "anywhere" }}
                            >
                                {question.recommendation}
                            </Typography>
                        )}
                    </Stack>
                )}
            </Box>
        </Bubble>
    );
};
