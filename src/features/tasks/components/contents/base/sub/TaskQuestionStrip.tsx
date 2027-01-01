import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { Box, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../../i18n";
import { withInbox } from "../../../../../../i18n/sections/inbox";
import { g } from "../../../../../../theme/tokens";
import { extractYYYYMMDD } from "../../../../../../utils/dateUtils";
import { AnswerStatusLine } from "../../../../../inbox/components/AnswerStatus";
import { QuestionAnswerControls } from "../../../../../inbox/components/QuestionAnswerControls";
import type { QuestionOutcome } from "../../../../../inbox/services/agentQuestions";
import type { TaskQuestion } from "../../../../services/taskQuestions";

type Props = {
    question: TaskQuestion;
    outcome?: QuestionOutcome;
    /** A tapped option (a string) or the text typed for a question that has no options. */
    onAnswer: (question: TaskQuestion, answer: string | { text: string }) => void;
};

/**
 * What an agent's question adds under its own task comment (MIP-3352). The comment text above it
 * already says the question, so this is only what the question needs from the reader:
 *
 * - the person who decides, while it waits: the same answer controls as the Inbox card;
 * - anyone else, while it waits: one quiet line saying who it waits for;
 * - once answered, wherever: one quiet line with the answer, by whom, where and when;
 * - closed with its task: the quiet line the Inbox shows, "Closed with the task".
 *
 * No section, no tile, no colour of its own: the parts are the Inbox card's.
 */
export const TaskQuestionStrip = ({ question, outcome, onAnswer }: Props) => {
    const { t } = useTranslation(withInbox);

    if (question.state !== "open") {
        const closed = question.state === "closed_with_task";
        const at = closed ? question.closedAt : question.answer?.at;
        return (
            <Box
                data-testid="task-question-state"
                sx={{ mt: 1 }}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
            >
                <AnswerStatusLine
                    focusOnMount={outcome?.kind === "saved" || outcome?.kind === "already"}
                    facts={{
                        closedWithTask: closed,
                        answer: question.answer?.text ?? "",
                        by: question.answer?.by,
                        where: question.answer?.where,
                        at: at ?? "",
                        pickedUp: question.answer?.pickedUp,
                    }}
                />
            </Box>
        );
    }

    if (question.canAnswer) {
        return (
            <QuestionAnswerControls
                outcome={outcome}
                question={question}
                onAnswer={(answer) => onAnswer(question, answer)}
            />
        );
    }

    if (!question.decider?.name) return null;
    return (
        <Box
            data-testid="task-question-waiting"
            sx={{
                mt: 1,
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                columnGap: 1.5,
                rowGap: 0.25,
                color: g.text.secondary,
            }}
        >
            <Typography
                level="body-sm"
                startDecorator={<ScheduleRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{ color: "inherit", overflowWrap: "anywhere" }}
            >
                {fmt(t.inbox.agentQuestion.waitingFor, { name: question.decider.name })}
            </Typography>
            {question.dueDate && (
                <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                    {fmt(t.inbox.agentQuestion.due, { date: extractYYYYMMDD(question.dueDate) })}
                </Typography>
            )}
        </Box>
    );
};
