import { useEffect, useRef, useState } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import { Box, Button, Stack, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { invisibleHitAreaSx } from "../../../components/ui/touchTargets";
import { useAuth } from "../../../context/authState";
import { useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { focusRing, g } from "../../../theme/tokens";
import {
    answerReport,
    deleteReportedItem,
    type ReportDetail,
    type ReportOutcome,
    type SafetyFailure,
} from "../safetyApi";
import { DeleteReportedDialog } from "./DeleteReportedDialog";

type Props = {
    report: ReportDetail;
    quote: { author: string; time?: string; text: string };
    onAnswered: (report: ReportDetail) => void;
    /** Somebody else was first, or it cannot be read any more: read it again. */
    onStale: () => void;
};

const DONE_ICON = {
    kept: RemoveRoundedIcon,
    handled: CheckRoundedIcon,
    item_deleted: DeleteOutlineRoundedIcon,
} as const satisfies Record<ReportOutcome, unknown>;

/** The three answers under a report, and the line that takes their place. */
export const ReportAnswer = ({ report, quote, onAnswered, onStale }: Props) => {
    const { t } = useTranslation(withSafety);
    const a = t.safety.answer;
    const { accessToken } = useAuth();
    const [working, setWorking] = useState<ReportOutcome | null>(null);
    const [asking, setAsking] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Answering removes the button that has focus: hand it to the line that replaces it.
    const done = report.status === "answered";
    const doneRef = useRef<HTMLElement>(null);
    const wasDone = useRef(done);
    useEffect(() => {
        if (done && !wasDone.current) doneRef.current?.focus();
        wasDone.current = done;
    }, [done]);

    /** Null when there is nothing left to say: the card shows what happened. */
    const explain = (res: SafetyFailure): string | null => {
        if (res.code !== "already_answered" && res.status !== 404) return a.failed;
        onStale();
        return null;
    };

    const answer = async (outcome: "kept" | "handled") => {
        setError(null);
        setWorking(outcome);
        const res = await answerReport(accessToken, report.id, outcome);
        setWorking(null);
        if (res.ok) onAnswered(res.data.report);
        else setError(explain(res));
    };

    if (done && report.outcome) {
        const DoneIcon = DONE_ICON[report.outcome];
        return (
            <Typography
                ref={doneRef}
                aria-live="polite"
                data-testid="report-outcome"
                level="body-xs"
                tabIndex={-1}
                sx={{
                    alignItems: "center",
                    color: g.text.secondary,
                    display: "flex",
                    gap: 0.5,
                    borderRadius: g.radius.sm,
                    mt: 1,
                    "&:focus-visible": focusRing,
                }}
            >
                <DoneIcon sx={{ fontSize: 16 }} />
                {a.outcomes[report.outcome]}
                {report.answeredBy && ` · ${report.answeredBy.name}`}
            </Typography>
        );
    }

    const kind = report.item.kind;
    const deletes =
        kind === "message" ? a.deleteMessage : kind === "note" ? a.deleteNote : a.deleteComment;
    const asks =
        kind === "message"
            ? a.deleteMessageTitle
            : kind === "note"
              ? a.deleteNoteTitle
              : a.deleteCommentTitle;
    const busy = working !== null;

    return (
        <Box sx={{ mt: 1.25 }}>
            {error && (
                <Typography color="danger" level="body-xs" role="alert" sx={{ mb: 0.75 }}>
                    {error}
                </Typography>
            )}
            <Stack
                direction="row"
                sx={{
                    flexWrap: "wrap",
                    gap: 1,
                    ...invisibleHitAreaSx("& .MuiButton-root"),
                }}
            >
                {report.canDeleteItem && (
                    <Button
                        color="danger"
                        disabled={busy}
                        size="sm"
                        variant="solid"
                        onClick={() => setAsking(true)}
                    >
                        {deletes}
                    </Button>
                )}
                <AppTooltip title={a.handledHint} describeChild>
                    <Button
                        color="neutral"
                        disabled={busy && working !== "handled"}
                        loading={working === "handled"}
                        size="sm"
                        variant="outlined"
                        onClick={() => void answer("handled")}
                    >
                        {a.handled}
                    </Button>
                </AppTooltip>
                <AppTooltip title={a.keepHint} describeChild>
                    <Button
                        color="neutral"
                        disabled={busy && working !== "kept"}
                        loading={working === "kept"}
                        size="sm"
                        variant="plain"
                        onClick={() => void answer("kept")}
                    >
                        {a.keep}
                    </Button>
                </AppTooltip>
            </Stack>
            {asking && (
                <DeleteReportedDialog
                    quote={quote}
                    title={asks}
                    onClose={() => setAsking(false)}
                    onDelete={async (tellAuthor) => {
                        const res = await deleteReportedItem(accessToken, report.id, tellAuthor);
                        if (!res.ok) return explain(res);
                        onAnswered(res.data.report);
                        return null;
                    }}
                />
            )}
        </Box>
    );
};
