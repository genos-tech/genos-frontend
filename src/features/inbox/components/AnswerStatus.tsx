import { Fragment, useEffect, useRef } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import { parseServerTime } from "../../tasks/utils/relativeAge";

/** What the status says about one question: what was answered, by whom and where, and when. A
 *  question closed with its task has no answer: `answer` is empty and `at` is when it closed. */
export type AnswerStatusFacts = {
    closedWithTask: boolean;
    /** The chosen option or the typed text. */
    answer: string;
    /** The answerer's name. Left out where the reader is the answerer (the Inbox). */
    by?: string | null;
    where?: string | null;
    at: string;
};

/** The mark before the status: a green check for an answer (green means "answered"), a quiet grey
 *  double-check for a question that closed with its task (MIP-3348). */
export const AnswerStatusMark = ({
    closedWithTask,
    sx,
}: {
    closedWithTask: boolean;
    sx?: Record<string, unknown>;
}) => {
    const Mark = closedWithTask ? DoneAllRoundedIcon : CheckRoundedIcon;
    return (
        <Mark
            sx={{
                fontSize: 18,
                color: closedWithTask ? g.text.tertiary : g.success.text,
                flexShrink: 0,
                ...sx,
            }}
            aria-hidden
        />
    );
};

/**
 * The words of the status as one `<time>`: "Answered: Yes · by Ken · Genos · Dec 19, 10:15", or
 * "Closed with the task · Dec 19, 10:15". The date is the one fact the line cannot say in words,
 * so it is a `<time>` with the full time on hover. Shared by the Inbox's quiet "Answered" lines
 * (MIP-3310) and the question under a task comment (MIP-3352).
 */
export const AnswerStatusTime = ({
    facts,
    sx,
}: {
    facts: AnswerStatusFacts;
    sx?: Record<string, unknown>;
}) => {
    const { t, locale } = useTranslation(withInbox);
    const ts = parseServerTime(facts.at);
    const when =
        ts === null
            ? ""
            : new Date(ts).toLocaleString(locale, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
              });
    const status = facts.closedWithTask
        ? t.inbox.agentQuestion.closedWithTask
        : fmt(t.inbox.agentQuestion.answered, { answer: facts.answer });
    const by = facts.by ? fmt(t.inbox.agentQuestion.answeredBy, { name: facts.by }) : "";
    const meta = facts.closedWithTask ? [when] : [by, facts.where ?? "", when];
    return (
        <Box
            component="time"
            dateTime={ts === null ? undefined : new Date(ts).toISOString()}
            sx={{ overflowWrap: "anywhere", minWidth: 0, ...sx }}
            title={facts.at}
        >
            {/* Each part is its own bidi island: a name, a place or an answer typed in another
                script must not reorder the words around it (Arabic around Latin text). */}
            {[status, ...meta.filter(Boolean)].map((part, i) => (
                <Fragment key={i}>
                    {i > 0 && " · "}
                    <bdi>{part}</bdi>
                </Fragment>
            ))}
        </Box>
    );
};

/** Mark and status on one quiet line, for where the question itself is already on screen (the
 *  comment above it). `focusOnMount`: the person just answered here, and the control that had
 *  focus is gone, so the line that replaces it takes focus (as the Inbox card's does). */
export const AnswerStatusLine = ({
    facts,
    focusOnMount = false,
}: {
    facts: AnswerStatusFacts;
    focusOnMount?: boolean;
}) => {
    const ref = useRef<HTMLDivElement>(null);
    const focusFirst = useRef(focusOnMount);
    useEffect(() => {
        if (focusFirst.current) ref.current?.focus();
    }, []);
    return (
        <Box
            ref={ref}
            data-testid="agent-question-status-line"
            tabIndex={focusOnMount ? -1 : undefined}
            sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: 1,
                minWidth: 0,
                "&:focus": { outline: "none" },
            }}
        >
            <AnswerStatusMark
                closedWithTask={facts.closedWithTask}
                sx={{ mt: "1px", fontSize: 16 }}
            />
            <AnswerStatusTime
                facts={facts}
                sx={{ ...type("body-sm"), color: g.text.secondary, whiteSpace: "pre-wrap" }}
            />
        </Box>
    );
};
