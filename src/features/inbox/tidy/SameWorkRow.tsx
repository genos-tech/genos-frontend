// Two tasks a tidy report calls likely the same work (MIP-4097): the two rows, one frame around
// them, and under them what is meant and "Not the same". The rows are the card's own and are handed
// in, so each opens its task and its status can be changed where it stands.

import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import { Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g } from "../../../theme/tokens";
import type { ReportFix } from "../utils/genosReportV2";
import { FixBar } from "./FixBar";
import { barButtonSx, fixProblem } from "./fixWords";
import { getNotSame, pairKey, sayNotSame, subscribeNotSame, undoNotSame } from "./notSame";
import { SameReviewDialog } from "./SameReviewDialog";
import { fixKey, getFix, pressFix, subscribeFix, undoFix } from "./tidyFix";
import { useTidyReportOn } from "./tidyReportSwitch";

type Props = {
    taskId: number;
    otherId: number;
    /** Whose answer it is: two members can sign in one after the other in one tab. */
    userId: string;
    /** "DEMO-61 Title": name the two in every label, so a screen reader hears which pair. */
    name: string;
    otherName: string;
    /** "Review" (MIP-4100): what marking needs. Absent, the pair has only "Not the same". */
    fix: ReportFix | null;
    projectId: number;
    children: ReactNode;
};

export const SameWorkRow = memo(
    ({ taskId, otherId, userId, name, otherName, fix, projectId, children }: Props) => {
        const { t } = useTranslation(withInbox);
        const c = t.inbox.report;
        const { accessToken } = useAuth();
        const on = useTidyReportOn();
        const key = pairKey(userId, taskId, otherId);
        const read = () => getNotSame(key);
        const phase = useSyncExternalStore(subscribeNotSame, read, read);
        const buttonRef = useRef<HTMLButtonElement>(null);
        // The pressed button is replaced by the other one: focus goes with it.
        const focusNext = useRef(false);
        const answered = phase === "saving" || phase === "saved" || phase === "undo-failed";
        useEffect(() => {
            if (!focusNext.current || phase === "saving" || phase === "undoing") return;
            focusNext.current = false;
            buttonRef.current?.focus();
        }, [phase]);

        const markKey = fixKey(userId, taskId, fix?.seen ?? "");
        const readMark = () => getFix(markKey);
        const mark = useSyncExternalStore(subscribeFix, readMark, readMark);
        const [reviewing, setReviewing] = useState(false);
        const marked =
            mark?.phase === "done" || mark?.phase === "undoing" || mark?.phase === "undo-failed";
        const markFocus = useRef(false);
        const markRef = useRef<HTMLButtonElement>(null);
        useEffect(() => {
            if (!markFocus.current || mark?.phase === "saving" || mark?.phase === "undoing")
                return;
            markFocus.current = false;
            markRef.current?.focus();
        }, [mark?.phase]);
        const touched = { taskIds: [taskId, otherId], projectId };

        const pair = { task: name, other: otherName };
        const failed = phase === "failed" || phase === "undo-failed" || phase === "gone";
        const said =
            phase === "gone"
                ? c.answerGone
                : phase === "failed"
                  ? c.answerFailed
                  : phase === "undo-failed"
                    ? c.answerUndoFailed
                    : answered
                      ? c.tidyNotSameDone
                      : c.tidySameWork;
        const press = () => {
            focusNext.current = true;
            void (answered
                ? undoNotSame(accessToken, userId, taskId, otherId)
                : sayNotSame(accessToken, userId, taskId, otherId));
        };

        const markProblem = fixProblem(mark?.phase, c);
        const done = mark?.done?.kind === "same" ? mark.done : null;
        const markWords =
            done && marked
                ? done.mode === "mark"
                    ? fmt(c.tidyMarked, { task: done.dropName })
                    : c.tidyLinked
                : mark?.phase === "undone"
                  ? c.tidyFixUndone
                  : "";
        // "Review" goes once marking cannot be pressed: refused, or the pair was called apart.
        const canReview =
            on && fix && !answered && !marked && !["changed", "gone"].includes(mark?.phase ?? "");

        return (
            <Box
                aria-label={fmt(c.tidyPair, pair)}
                data-tidy-pair={answered ? "answered" : marked ? "marked" : ""}
                role="group"
                sx={{
                    border: "1px solid",
                    borderColor: g.border.subtle,
                    borderRadius: g.radius.md,
                    m: 0.5,
                    minWidth: 0,
                }}
                // The Inbox row around the card opens the item on a click: an answer is not that.
                onClick={(event) => event.stopPropagation()}
            >
                <Box
                    sx={{
                        opacity: answered || marked ? 0.6 : 1,
                        transition: `opacity ${g.motion.fast} ${g.ease}`,
                    }}
                >
                    {children}
                </Box>
                <FixBar
                    failed={failed || markProblem !== ""}
                    live={Boolean(phase) || markWords !== ""}
                    said={markProblem || markWords || said}
                >
                    {on && !marked && phase !== "gone" && (
                        <AppTooltip placement="top" suppressed={answered} title={c.tidyNotSameTip}>
                            <Button
                                ref={buttonRef}
                                color="neutral"
                                disabled={phase === "saving" || phase === "undoing"}
                                size="sm"
                                sx={barButtonSx}
                                variant="plain"
                                aria-label={fmt(
                                    answered ? c.tidyUndoNamed : c.tidyNotSameNamed,
                                    pair
                                )}
                                startDecorator={
                                    answered ? undefined : (
                                        <LinkOffRoundedIcon sx={{ fontSize: 16 }} />
                                    )
                                }
                                onClick={press}
                            >
                                {answered ? c.answerUndo : c.tidyNotSame}
                            </Button>
                        </AppTooltip>
                    )}
                    {canReview && (
                        <Button
                            ref={markRef}
                            aria-haspopup="dialog"
                            aria-label={fmt(c.tidyReviewNamed, pair)}
                            loading={mark?.phase === "saving"}
                            size="sm"
                            sx={barButtonSx}
                            variant="soft"
                            onClick={() => setReviewing(true)}
                        >
                            {c.tidyReview}
                        </Button>
                    )}
                    {on && marked && (
                        <Button
                            ref={markRef}
                            aria-label={fmt(c.tidyFixUndoNamed, { task: name })}
                            color="neutral"
                            disabled={mark.phase === "undoing"}
                            size="sm"
                            sx={barButtonSx}
                            variant="plain"
                            onClick={() => {
                                markFocus.current = true;
                                void undoFix(accessToken, markKey, touched);
                            }}
                        >
                            {c.answerUndo}
                        </Button>
                    )}
                </FixBar>
                {on && fix && (
                    <SameReviewDialog
                        drop={{ taskId, seen: mark?.seen?.[taskId] ?? fix.seen }}
                        keep={{ taskId: otherId, seen: mark?.seen?.[otherId] ?? fix.otherSeen }}
                        open={reviewing}
                        onClose={() => setReviewing(false)}
                        onMark={(from, to, dropName) => {
                            setReviewing(false);
                            markFocus.current = true;
                            void pressFix(
                                accessToken,
                                markKey,
                                `/task/${from.taskId}/same-as/${to.taskId}/`,
                                { seen: from.seen, other_seen: to.seen },
                                (data) => ({
                                    kind: "same",
                                    mode: data.mode ?? "mark",
                                    dropId: from.taskId,
                                    dropName,
                                }),
                                touched
                            );
                        }}
                    />
                )}
            </Box>
        );
    }
);
SameWorkRow.displayName = "SameWorkRow";
