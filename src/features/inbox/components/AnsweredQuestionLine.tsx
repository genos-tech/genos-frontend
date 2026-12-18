import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Typography } from "@mui/joy";

import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import { parseServerTime } from "../../tasks/utils/relativeAge";
import type { AnsweredQuestion } from "../services/agentQuestions";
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
    const { t, locale } = useTranslation(withInbox);
    const urlLinkModal = useUrlLinkModal();
    const { answer, closedWithTask } = question;
    const ts = parseServerTime(answer.at);
    const when =
        ts === null
            ? ""
            : new Date(ts).toLocaleString(locale, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
              });
    const taskLabel = [question.displayId, question.taskTitle].filter(Boolean).join(" ");
    const meta = closedWithTask ? [when].filter(Boolean) : [answer.where, when].filter(Boolean);
    const Mark = closedWithTask ? DoneAllRoundedIcon : CheckRoundedIcon;
    const status = closedWithTask
        ? t.inbox.agentQuestion.closedWithTask
        : fmt(t.inbox.agentQuestion.answered, { answer: answer.text });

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
            <Mark
                sx={{
                    fontSize: 18,
                    mt: "2px",
                    color: closedWithTask ? g.text.tertiary : g.success.text,
                    flexShrink: 0,
                }}
                aria-hidden
            />
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                    component="p"
                    sx={{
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
                    <Box
                        component="time"
                        dateTime={ts === null ? undefined : new Date(ts).toISOString()}
                        sx={{ overflowWrap: "anywhere", minWidth: 0 }}
                        title={answer.at}
                    >
                        {[status, ...meta].join(" · ")}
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
                </Box>
            </Box>
        </Box>
    );
};
