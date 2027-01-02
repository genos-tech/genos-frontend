import { Fragment, useEffect, useRef } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import { isolateText } from "../../../utils/bidi";
import { parseServerTime } from "../../tasks/utils/relativeAge";
import { VIA_APP_NAMES } from "../../tasks/utils/viaSource";
import type { PickedUp } from "../services/agentQuestions";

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
    /** Only once an AI app of the asker really was given the answer (MIP-4196). */
    pickedUp?: PickedUp | null;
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
 * The words of the status as one `<time>`: "Saved: Yes · by Ken · Genos · Dec 19, 10:15", or
 * "Closed with the task · Dec 19, 10:15". The date is the one fact the line cannot say in words,
 * so it is a `<time>` with the full time on hover. Once the asker's AI app has the answer it goes on
 * with "· Picked up by Claude 10:42", a second `<time>` (MIP-4196): "saved" says only that.
 * Shared by the Inbox's quiet answered lines (MIP-3310) and the question under a task comment
 * (MIP-3352).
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
    const dateAndTime = {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    } as const;
    const when = ts === null ? "" : new Date(ts).toLocaleString(locale, dateAndTime);
    const status = facts.closedWithTask
        ? t.inbox.agentQuestion.closedWithTask
        : fmt(t.inbox.agentQuestion.answered, { answer: isolateText(facts.answer, locale) });
    const by = facts.by ? fmt(t.inbox.agentQuestion.answeredBy, { name: facts.by }) : "";
    const meta = facts.closedWithTask ? [when] : [by, facts.where ?? "", when];
    const picked = facts.closedWithTask ? null : (facts.pickedUp ?? null);
    const pickedTs = picked ? parseServerTime(picked.at) : null;
    let pickedWords = "";
    if (picked && pickedTs !== null) {
        // The day is on the line already: say it again only when it is another one.
        const sameDay =
            ts !== null && new Date(ts).toDateString() === new Date(pickedTs).toDateString();
        const time = new Date(pickedTs).toLocaleString(
            locale,
            sameDay ? { hour: "numeric", minute: "2-digit" } : dateAndTime
        );
        const app = (VIA_APP_NAMES as Record<string, string | undefined>)[picked.app];
        pickedWords = app
            ? fmt(t.inbox.agentQuestion.pickedUpBy, { app, time })
            : fmt(t.inbox.agentQuestion.pickedUpByApp, { time });
    }
    // The caller's style goes on the outermost element only.
    const own = { overflowWrap: "anywhere", minWidth: 0, ...sx } as const;
    const line = (
        <Box
            component="time"
            dateTime={ts === null ? undefined : new Date(ts).toISOString()}
            sx={pickedWords ? undefined : own}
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
    if (pickedWords === "") return line;
    return (
        <Box component="span" sx={own}>
            {line}
            {" · "}
            <time dateTime={new Date(pickedTs!).toISOString()} title={picked!.at}>
                <bdi>{pickedWords}</bdi>
            </time>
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
