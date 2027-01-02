import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Typography } from "@mui/joy";

import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { g, type } from "../../../theme/tokens";
import type { AnsweredQuestion } from "../services/agentQuestions";
import { AnswerStatusMark, AnswerStatusTime } from "./AnswerStatus";
import { InboxLinkChip } from "./InboxLinkChip";

/**
 * A question that is already answered, wherever it was answered (this card, a terminal, a chat,
 * another app), kept for 14 days (MIP-3310): the question, then what was answered, where and when.
 * One quiet line, no buttons and no tile: it is a record, not something waiting on the person. The
 * date is the one fact the line cannot say in words, so it is a `<time>` with the full time on hover.
 *
 * A question whose task closed (MIP-3348) has no answer: the same line, with a quiet grey
 * double-check instead of the green check (green means "answered") and "Closed with the task".
 */
export const AnsweredQuestionLine = ({ question }: { question: AnsweredQuestion }) => {
    const urlLinkModal = useUrlLinkModal();
    const { answer, closedWithTask } = question;
    const taskLabel = [question.displayId, question.taskTitle].filter(Boolean).join(" ");
    const facts = {
        closedWithTask: !!closedWithTask,
        answer: answer.text,
        where: answer.where,
        at: answer.at,
        pickedUp: answer.pickedUp,
    };

    return (
        <Box
            data-testid="agent-question-answered-line"
            sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: 1.5,
                py: 1,
                px: { xs: 1.5, md: 2 },
                minWidth: 0,
            }}
        >
            <AnswerStatusMark closedWithTask={!!closedWithTask} sx={{ mt: "2px" }} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                    component="p"
                    dir="auto"
                    sx={{
                        textAlign: "left",
                        ...type("body-sm"),
                        color: g.text.secondary,
                        m: 0,
                        overflowWrap: "anywhere",
                        whiteSpace: "pre-wrap",
                    }}
                >
                    {question.question}
                </Typography>
                <Box
                    sx={{
                        ...type("body-xs"),
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        columnGap: 1,
                        rowGap: 0.25,
                        color: g.text.tertiary,
                        minWidth: 0,
                    }}
                >
                    <AnswerStatusTime facts={facts} />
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
                </Box>
            </Box>
        </Box>
    );
};
