import { useEffect, useRef, type ReactNode } from "react";
import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { Box, Button, Typography } from "@mui/joy";

import { BaseAvatar } from "../../../components/ui/avatars/BaseAvatar";
import { Bubble } from "../../../components/ui/bubble";
import { fmt, useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { g, type } from "../../../theme/tokens";
import { extractYYYYMMDDHHMM } from "../../../utils/dateUtils";
import { plainAnswer } from "../plainAnswer";
import { ReportIcon } from "../ReportIcon";
import { ReportQuote } from "../ReportQuote";
import type { ReportCopy, ReportDetail } from "../safetyApi";
import { answerDeadline } from "./answerDeadline";
import { ReportAnswer } from "./ReportAnswer";
import { useReport } from "./useReport";

type Props = {
    reportId: string;
    /** What the card says until the report is read, and when it cannot be. */
    fallback: string;
    /** The Inbox row says it was answered. */
    closed?: boolean;
    selected?: boolean;
    /** The time and the unread dot of an Inbox row. */
    meta?: ReactNode;
    /** The chat's name, when the reader has that chat. */
    chatName?: (chatId: string) => string | undefined;
    /** The report was answered, by the reader or by somebody who was first. */
    onAnswered?: () => void;
    /** It may not be read any more. */
    onGone?: () => void;
};

const TITLE = {
    message: "message",
    task_comment: "comment",
    task_body_comment: "comment",
    note_comment: "comment",
    note: "note",
    person: "person",
    assistant_answer: "answer",
} as const;

/** Keeps words of another direction, and their full stop, together inside the sentence. */
const isolate = (text: string) => `\u2068${text}\u2069`;

/** The copy as lines of text: a note's title, a profile's words, the names of the files. */
const copyText = (copy: ReportCopy): string =>
    [
        copy.title,
        copy.jobTitle,
        copy.customStatus,
        copy.text && (copy.truncated ? `${copy.text}…` : copy.text),
    ]
        .filter(Boolean)
        .join("\n");

/** One report for the people who answer it: what, where, why, by when, and the three answers. */
export const ReportCard = (props: Props) => {
    const { t, locale } = useTranslation(withSafety);
    const a = t.safety.answer;
    const { state, update, reload } = useReport(props.reportId, props.closed);
    const report = state.status === "ready" ? state.report : null;

    // Both also when somebody else did it: the Inbox row is then behind.
    const callbacks = useRef(props);
    callbacks.current = props;
    const answered = report?.status === "answered" && !props.closed;
    const gone = state.status === "gone" && !props.closed;
    useEffect(() => {
        if (answered) callbacks.current.onAnswered?.();
        if (gone) callbacks.current.onGone?.();
    }, [answered, gone]);

    const reporter = report?.reporter?.name;
    const title = report
        ? fmt(a.titles[TITLE[report.item.kind]], { name: reporter || a.somebody })
        : props.fallback;

    return (
        <Bubble
            align="gutter"
            bodyOffset={0.25}
            layout="compact"
            narrowBody="beside"
            selected={props.selected}
            sx={{ py: 1.5, px: { xs: 1.5, md: 2 } }}
            avatar={
                <BaseAvatar shape="rounded" tone="danger" aria-hidden>
                    <ReportIcon sx={{ fontSize: 18 }} />
                </BaseAvatar>
            }
            header={
                <Box sx={{ alignItems: "flex-start", display: "flex", gap: 1.5 }}>
                    <Typography
                        component="p"
                        dir="auto"
                        sx={{
                            ...type("body-md"),
                            color: g.text.primary,
                            flex: 1,
                            m: 0,
                            minWidth: 0,
                            overflowWrap: "anywhere",
                        }}
                    >
                        {title}
                    </Typography>
                    {props.meta}
                </Box>
            }
        >
            {report && (
                <Box
                    data-testid="report-card"
                    sx={{ maxWidth: 640 }}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                >
                    <Facts
                        chatName={report.copy?.chatId && props.chatName?.(report.copy.chatId)}
                        locale={locale}
                        report={report}
                    />
                    <Copy report={report} />
                    {report.note && (
                        <Typography
                            dir="auto"
                            sx={{
                                ...type("body-sm"),
                                color: g.text.secondary,
                                mt: 1,
                                overflowWrap: "anywhere",
                                whiteSpace: "pre-wrap",
                            }}
                        >
                            {fmt(a.note, {
                                name: isolate(reporter || a.somebody),
                                note: isolate(report.note),
                            })}
                        </Typography>
                    )}
                    <ReportAnswer
                        quote={quoteOf(report)}
                        report={report}
                        onAnswered={update}
                        onStale={reload}
                    />
                </Box>
            )}
            {state.status === "error" && (
                <Button
                    color="neutral"
                    size="sm"
                    sx={{ mt: 1 }}
                    variant="outlined"
                    onClick={(event) => {
                        event.stopPropagation();
                        reload();
                    }}
                >
                    {t.safety.report.tryAgain}
                </Button>
            )}
        </Bubble>
    );
};

const quoteOf = (report: ReportDetail) => {
    // An answer of the assistant has no person behind it, and is stored as markdown.
    const isAnswer = report.item.kind === "assistant_answer";
    const text = report.copy ? copyText(report.copy) : "";
    return {
        author: isAnswer ? "Genos" : (report.reportedPerson?.name ?? ""),
        time: report.copy?.sentAt ? extractYYYYMMDDHHMM(report.copy.sentAt) : undefined,
        text: isAnswer ? plainAnswer(text) : text,
    };
};

const Copy = ({ report }: { report: ReportDetail }) => {
    const { t } = useTranslation(withSafety);
    const files = report.copy?.files ?? [];
    if (!report.copy) {
        return (
            <Typography level="body-xs" sx={{ mt: 1 }}>
                {t.safety.answer.copyGone}
            </Typography>
        );
    }
    return (
        <Box sx={{ mt: 1 }}>
            {report.copy.question && (
                <Box sx={{ mb: 0.75 }}>
                    <ReportQuote
                        author={t.safety.answer.question}
                        moreLabel={t.safety.answer.more}
                        text={report.copy.question}
                    />
                </Box>
            )}
            <ReportQuote {...quoteOf(report)} moreLabel={t.safety.answer.more} />
            {files.map((file, index) => (
                <Typography
                    key={index}
                    level="body-xs"
                    startDecorator={<AttachFileRoundedIcon sx={{ fontSize: 14 }} />}
                    sx={{ mt: 0.5, overflowWrap: "anywhere" }}
                >
                    {file.name}
                </Typography>
            ))}
        </Box>
    );
};

/** The reason, where it was said, and by when to answer. */
const Facts = ({
    report,
    chatName,
    locale,
}: {
    report: ReportDetail;
    chatName?: string;
    locale: string;
}) => {
    const { t } = useTranslation(withSafety);
    const a = t.safety.answer;
    const open = report.status === "open";
    const due =
        open && report.goesTo === "team" && !report.escalatedAt
            ? answerDeadline(report.createdAt, locale)
            : null;
    const place = chatName || report.team?.name;
    return (
        <Box
            sx={{
                ...type("body-xs"),
                alignItems: "center",
                color: g.text.secondary,
                columnGap: 1.5,
                display: "flex",
                flexWrap: "wrap",
                mt: 0.25,
                rowGap: 0.25,
            }}
        >
            <Box component="span" sx={{ color: g.danger.text, fontWeight: 500 }}>
                {t.safety.report.reasons[report.reason] ?? report.reason}
            </Box>
            {place && (
                <Box component="span" dir="auto" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {place}
                </Box>
            )}
            {(due || (open && report.escalatedAt)) && (
                <Box
                    component="span"
                    sx={{ alignItems: "center", display: "inline-flex", gap: 0.5 }}
                >
                    <ScheduleRoundedIcon sx={{ fontSize: 14 }} aria-hidden />
                    {due ? fmt(a.answerBy, { when: due }) : a.supportToo}
                </Box>
            )}
        </Box>
    );
};
