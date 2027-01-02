import { memo } from "react";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import QuestionAnswerRoundedIcon from "@mui/icons-material/QuestionAnswerRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Stack, Typography } from "@mui/joy";

import { Bubble } from "../../../components/ui/bubble";
import { InfoTip } from "../../../components/ui/InfoTip";
import { invisibleHitAreaSx } from "../../../components/ui/touchTargets";
import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import { extractYYYYMMDD } from "../../../utils/dateUtils";
import type { AgentQuestion, QuestionOutcome } from "../services/agentQuestions";
import { InboxItemAvatar } from "./InboxItemAvatar";
import { InboxLinkChip } from "./InboxLinkChip";
import { QuestionAnswerControls } from "./QuestionAnswerControls";

export type { QuestionOutcome };

type Props = {
    question: AgentQuestion;
    outcome?: QuestionOutcome;
    /** A tapped option (a string) or the text typed for a question that has no options. */
    onAnswer: (question: AgentQuestion, answer: string | { text: string }) => void;
    /** See `QuestionAnswerControls`. */
    savedText?: string;
};

/**
 * An agent's question, as an Inbox card (MIP-3286). Same frame as every other card: the type's
 * tile, the question as the one title line, the task it sits on as the quiet link, then the
 * options. The one the asking agent recommends is the solid button with a star; the rest are
 * quiet outlines. Tapping answers and the card says so in place. Answering is optional: the
 * person may answer anywhere else (terminal, chat), which clears the card by itself, and a card
 * left alone changes nothing (no badge, no reminder).
 */
const Card = ({ question, outcome, onAnswer, savedText }: Props) => {
    const { t } = useTranslation(withInbox);
    const urlLinkModal = useUrlLinkModal();
    const settled = outcome?.kind === "saved" || outcome?.kind === "already";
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
                    {/* The question reads in its own direction (MIP-4322). `left` is mirrored
                        in Arabic: both stay on the card's starting side. */}
                    <Typography
                        component="p"
                        dir="auto"
                        sx={{
                            textAlign: "left",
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

            <QuestionAnswerControls
                outcome={outcome}
                question={question}
                savedText={savedText}
                onAnswer={(answer) => onAnswer(question, answer)}
            />
        </Bubble>
    );
};

/** Every read of the questions makes new objects: a card is drawn again only if it changed. */
export const AgentQuestionCard = memo(
    Card,
    (a, b) =>
        a.onAnswer === b.onAnswer &&
        a.savedText === b.savedText &&
        JSON.stringify([a.question, a.outcome]) === JSON.stringify([b.question, b.outcome])
);
