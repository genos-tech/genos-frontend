// One line of a tidy report and its two answers (MIP-4100): "Close it / Move it…",
// "Keep / Won't do", two dates of which one moves, "Compare / Different". Neither is marked as the
// right one. The result stands where the buttons were, with Undo; a press that did not go through
// says why. A task of another person, or one with open sub-tasks under it, is asked about first.

import {
    memo,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type MouseEvent,
    type ReactNode,
} from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { Box, Button, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import { taskMetaLabel } from "../../tasks/utils/taskMeta";
import { isInternalReportLink } from "../utils/genosReport";
import type { ReportItemV2, ReportMove, ReportStatus } from "../utils/genosReportV2";
import { fixProblem } from "./fixWords";
import { getNotSame, pairKey, sayNotSame, subscribeNotSame, undoNotSame } from "./notSame";
import { SameReviewDialog } from "./SameReviewDialog";
import { TidyDateDialog } from "./TidyDateDialog";
import { tidyDay } from "./tidyDay";
import {
    fixKey,
    getFix,
    pressFix,
    pressKeep,
    subscribeFix,
    undoFix,
    undoKeep,
    type TidyDone,
} from "./tidyFix";
import { TidyPlaceDialog } from "./TidyPlaceDialog";
import { useTidyReportOn } from "./tidyReportSwitch";

type Props = {
    item: ReportItemV2;
    /** Who answers. Absent (a card shown where answering makes no sense): no buttons. */
    userId?: string;
    teamId?: string;
    todayIso: string;
    onOpen: (link: string) => void;
};

type Answer = {
    id: string;
    label: string;
    /** The label with the place's title too: the tooltip and what a screen reader says. */
    full?: string;
    /** Opens a dialog first: said to a screen reader. */
    dialog?: boolean;
    /** What the row asks before this answer acts; "" when it acts at once. */
    ask: string;
    run: () => void;
};

/** A line's id and title as one link to the task, cut at one line. */
const TaskLink = ({
    link,
    onOpen,
    children,
    sx,
}: {
    link: string | null;
    onOpen: (link: string) => void;
    children: ReactNode;
    sx: object;
}) => {
    if (link === null) return <Box sx={sx}>{children}</Box>;
    const internal = isInternalReportLink(link);
    return (
        <Box
            component="a"
            href={link}
            sx={{
                ...sx,
                color: "inherit",
                textDecoration: "none",
                borderRadius: g.radius.sm,
                "&:hover": { textDecoration: "underline" },
                "&:focus-visible": focusRing,
            }}
            {...(internal
                ? {
                      onClick: (e: MouseEvent) => {
                          e.stopPropagation();
                          // The browser's own "open in a new tab" gestures stay.
                          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                          e.preventDefault();
                          onOpen(link);
                      },
                  }
                : {
                      onClick: (e: MouseEvent) => e.stopPropagation(),
                      rel: "noopener noreferrer nofollow",
                      target: "_blank",
                  })}
        >
            {children}
        </Box>
    );
};

const answerSx = {
    minWidth: 0,
    minHeight: 40,
    px: 1,
    py: 0.5,
    whiteSpace: "normal",
    lineHeight: 1.25,
    fontWeight: 500,
    "&:focus-visible": focusRing,
    "@container tidy (min-width: 560px)": { minHeight: 32 },
} as const;

/** A label of at most two lines: a place's title can be long. */
const twoLines = {
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    overflowWrap: "anywhere",
} as const;

/** A button's words break at spaces, so a Japanese or Chinese date is not split in the middle. */
const buttonWords = { ...twoLines, wordBreak: "keep-all" } as const;

export const TidyRow = memo(({ item, userId, teamId, todayIso, onOpen }: Props) => {
    const { t, locale } = useTranslation(withTasks, withInbox);
    const c = t.inbox.report;
    const { accessToken } = useAuth();
    const on = useTidyReportOn();
    const fix = item.fix;
    const taskId = item.taskId!;
    // A date answer can move the other task only, which leaves this one's `seen` as it was: the
    // days it names then tell a later report's line from the answered one.
    const moves = fix?.moves.map((m) => `${m.taskId}=${m.to}`) ?? [];
    const key = fixKey(
        userId ?? "",
        taskId,
        moves.length ? [fix!.seen, fix!.code, ...moves].join(",") : (fix?.seen ?? "")
    );
    const read = () => getFix(key);
    const entry = useSyncExternalStore(subscribeFix, read, read);
    const other = item.other;
    const pair = pairKey(userId ?? "", taskId, other?.taskId ?? 0);
    const readPair = () => getNotSame(pair);
    const apart = useSyncExternalStore(subscribeNotSame, readPair, readPair);

    const [asking, setAsking] = useState("");
    const [dialog, setDialog] = useState<"" | "review" | "place" | ReportMove>("");
    // The pressed button is replaced by another: focus goes with it.
    const first = useRef<HTMLButtonElement>(null);
    const focusNext = useRef(false);
    const phase = entry?.phase;
    useEffect(() => {
        if (!focusNext.current || phase === "saving" || phase === "undoing") return;
        if (apart === "saving" || apart === "undoing") return;
        focusNext.current = false;
        first.current?.focus();
    }, [phase, apart, asking]);

    const name = [item.displayId, item.title].filter(Boolean).join(" ") || item.text;
    const otherName = other ? [other.displayId, other.title].filter(Boolean).join(" ") : "";
    const statusName = (status: string) => taskMetaLabel(status, t.tasks.filters) || status;
    const day = (iso: string) => tidyDay(iso, todayIso, locale);
    const touched = {
        taskIds: other ? [taskId, other.taskId] : [taskId],
        projectId: item.project?.id ?? 0,
    };
    const seen = entry?.seen?.[taskId] ?? fix?.seen ?? "";

    const press = (
        path: string,
        body: Record<string, unknown>,
        done: (data: { still?: boolean }) => TidyDone
    ) => {
        focusNext.current = true;
        void pressFix(accessToken, key, `/task/${taskId}/${path}/`, body, done, touched);
    };
    const setStatus = (id: string, label: string, to: ReportStatus): Answer => {
        const owner = fix!.owner;
        const below = fix!.below && (to === "Closed" || to === "Rejected") ? fix!.below : 0;
        const question = owner
            ? fmt(c.tidyFixAskStatus, { name: owner, status: statusName(to) })
            : fmt(c.tidyAskStatus, { status: statusName(to) });
        return {
            id,
            label,
            ask: below
                ? `${fmt(c.tidyAskBelow, { n: below, status: statusName(to) })} ${question}`
                : owner
                  ? question
                  : "",
            run: () =>
                press("tidy-fix", { code: fix!.code, seen, to }, () => ({ kind: "status", to })),
        };
    };
    const keep = (label: string): Answer => ({
        id: "keep",
        label,
        ask: "",
        run: () => {
            focusNext.current = true;
            void pressKeep(accessToken, key, teamId!, taskId);
        },
    });
    const put = (parentId: number, place: string) =>
        press("tidy-fix", { code: fix!.code, seen, parent_id: parentId }, () => ({
            kind: "parent",
            place,
        }));
    const moveDate = (move: ReportMove, to: string, picked: boolean) => {
        // The other answer names the day this date held when the report was made: a picked day
        // is not written over one that somebody has changed since.
        const was = picked ? fix!.moves.find((m) => m !== move)?.to : undefined;
        const body = { code: fix!.code, seen, task_id: move.taskId, field: move.field, date: to };
        press("tidy-date", { ...body, picked, ...(was ? { was } : {}) }, (data) => ({
            kind: "date",
            task: move.displayId,
            date: to,
            still: data.still === true,
        }));
    };
    /** A report is a week old at times: a due day that has passed since is picked anew. */
    const named = (move: ReportMove) =>
        move.to !== "" && (move.field !== "due_date" || move.to >= todayIso) ? move.to : "";
    const dateAnswer = (move: ReportMove): Answer => {
        const to = named(move);
        // Beside the blocker's id, "Task" would not say which: this one goes by its id too.
        const who = fix!.code === "due_before_blocker" && move.who === "task" ? "other" : move.who;
        const words = {
            task: [c.tidyMoveTask, c.tidyPickTask],
            start: [c.tidyMoveStart, c.tidyPickTask],
            due: [c.tidyMoveDue, c.tidyPickDue],
            milestone: [c.tidyMoveMilestone, c.tidyPickMilestone],
            other: [c.tidyMoveOther, c.tidyPickOther],
        }[who];
        const values = { task: move.displayId, date: to ? day(to) : "" };
        return {
            id: `${move.taskId}.${move.field}`,
            label: fmt(words[to ? 0 : 1], values),
            dialog: !to,
            // The dialog says whose it is, so only a named day asks on the row.
            ask:
                to && move.owner
                    ? `${fmt(c.tidyTheirs, { task: move.displayId, name: move.owner })} ${fmt(
                          c.tidyAskDate,
                          { date: day(to) }
                      )}`
                    : "",
            run: () => (to ? moveDate(move, to, false) : setDialog(move)),
        };
    };

    const answers = (): Answer[] => {
        if (!fix) return [];
        const owner = fix.owner;
        switch (fix.code) {
            case "under_finished":
                return [
                    setStatus("close", c.tidyCloseIt, "Closed"),
                    fix.milestone
                        ? keep(c.tidyKeep)
                        : {
                              id: "move",
                              label: c.tidyMoveIt,
                              dialog: true,
                              ask: "",
                              run: () => setDialog("place"),
                          },
                ];
            case "quiet":
                return [
                    setStatus("back", fmt(c.tidyFixBack, { status: statusName("Open") }), "Open"),
                    keep(c.tidyKeep),
                ];
            case "still_needed":
                return [keep(c.tidyKeep), setStatus("wont", c.tidyWontDo, "Rejected")];
            case "nothing_blocks":
                return [
                    setStatus("set", fmt(c.tidyFixSet, { status: statusName("Open") }), "Open"),
                    keep(fmt(c.tidyKeepAs, { status: statusName("Blocked") })),
                ];
            case "still_waits":
                return [
                    setStatus(
                        "set",
                        fmt(c.tidyFixSet, { status: statusName("Blocked") }),
                        "Blocked"
                    ),
                    keep(fmt(c.tidyKeepAs, { status: statusName("Open") })),
                ];
            case "all_done":
                return [setStatus("close", c.tidyCloseIt, "Closed"), keep(c.tidyKeepOpen)];
            case "no_place": {
                const parent = fix.parent;
                const place = parent
                    ? [parent.displayId, parent.title].filter(Boolean).join(" ")
                    : "";
                return [
                    parent
                        ? {
                              id: "put",
                              label: fmt(c.tidyFixPut, { place: parent.displayId || place }),
                              full: fmt(c.tidyFixPut, { place }),
                              ask: owner ? fmt(c.tidyFixAskPut, { name: owner, place }) : "",
                              run: () => put(parent.taskId, place),
                          }
                        : {
                              id: "choose",
                              label: c.tidyChoosePlace,
                              dialog: true,
                              ask: "",
                              run: () => setDialog("place"),
                          },
                    keep(c.tidyKeep),
                ];
            }
            case "same":
                return other
                    ? [
                          {
                              id: "compare",
                              label: c.tidyCompare,
                              dialog: true,
                              ask: "",
                              run: () => setDialog("review"),
                          },
                          {
                              id: "different",
                              label: c.tidyDifferent,
                              ask: "",
                              run: () => {
                                  focusNext.current = true;
                                  void sayNotSame(accessToken, userId!, taskId, other.taskId);
                              },
                          },
                      ]
                    : [];
            default:
                return fix.moves.map(dateAnswer);
        }
    };

    const doneWords = (done: TidyDone): string => {
        if (done.kind === "status")
            return fmt(c.tidyFixDoneStatus, { status: statusName(done.to) });
        if (done.kind === "parent")
            return done.place ? fmt(c.tidyFixDonePut, { place: done.place }) : c.tidyMovedNone;
        if (done.kind === "date")
            return fmt(done.still ? c.tidyDateStill : c.tidyDateDone, {
                task: done.task,
                date: day(done.date),
            });
        if (done.kind === "keep") return done.remembered ? c.tidyKeptNote : c.tidyKeptOff;
        return done.mode === "mark" ? fmt(c.tidyMarked, { task: done.dropName }) : c.tidyLinked;
    };

    const toldApart = apart === "saved" || apart === "undoing" || apart === "undo-failed";
    const pressed =
        entry?.done && (phase === "done" || phase === "undoing" || phase === "undo-failed")
            ? entry.done
            : null;
    const answered = pressed !== null || toldApart;
    const result = pressed ? doneWords(pressed) : toldApart ? c.tidyNotSameDone : "";
    const problem =
        fixProblem(phase, c) ||
        (apart === "gone"
            ? c.answerGone
            : apart === "failed"
              ? c.answerFailed
              : apart === "undo-failed"
                ? c.answerUndoFailed
                : "");
    // After these a press would only be refused again.
    // A refusal of one date is about that date: the other answer stays.
    const refused = entry?.refused ?? [];
    const closed = ["gone", "changed", "undo-changed", "archived"].concat(
        refused.length ? [] : ["members", "view-only"]
    );
    const offers =
        on && Boolean(userId && teamId) && !answered && !closed.includes(phase ?? "")
            ? answers().filter((answer) => !refused.includes(answer.id))
            : [];
    const chosen = offers.find((answer) => answer.id === asking);
    const saving = phase === "saving" || apart === "saving";
    const said = problem || (chosen ? chosen.ask : phase === "undone" ? c.tidyFixUndone : "");

    const undo = () => {
        focusNext.current = true;
        if (toldApart) void undoNotSame(accessToken, userId!, taskId, other!.taskId);
        else if (pressed?.kind === "keep") void undoKeep(accessToken, key, teamId!, taskId);
        else void undoFix(accessToken, key, touched);
    };
    const press1 = (answer: Answer) => {
        if (answer.ask && asking !== answer.id) {
            focusNext.current = true;
            setAsking(answer.id);
            return;
        }
        setAsking("");
        answer.run();
    };

    const button = (answer: Answer, at: number, solid = false) => (
        <AppTooltip
            key={answer.id}
            placement="top"
            suppressed={!answer.full}
            title={answer.full ?? ""}
        >
            <Button
                ref={at === 0 ? first : undefined}
                aria-haspopup={answer.dialog ? "dialog" : undefined}
                aria-label={`${answer.full ?? answer.label}: ${name}`}
                color="primary"
                disabled={saving}
                size="sm"
                sx={answerSx}
                variant={solid ? "solid" : "outlined"}
                onClick={() => press1(answer)}
            >
                <Box component="span" sx={buttonWords}>
                    {answer.label}
                </Box>
            </Button>
        </AppTooltip>
    );

    const reason = item.detail || item.text;
    const dim = { opacity: answered ? 0.6 : 1, transition: `opacity ${g.motion.fast} ${g.ease}` };

    return (
        <Box
            data-tidy-row={answered ? "done" : ""}
            sx={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr)",
                gap: 0.75,
                alignItems: "center",
                px: 1,
                py: 1,
                // Beside the words where the card is wide enough, under them otherwise: the card
                // stands in the Inbox, in a dialog and on a phone.
                "@container tidy (min-width: 560px)": {
                    gridTemplateColumns: "minmax(0, 1fr) 340px",
                    columnGap: 2,
                },
            }}
            // The Inbox row around the card opens the item on a click: an answer is not that.
            onClick={(event) => event.stopPropagation()}
        >
            <Box sx={{ minWidth: 0, ...dim }}>
                <TaskLink
                    link={item.link}
                    sx={{ ...type("body-sm"), display: "flex", alignItems: "baseline", gap: 1 }}
                    onOpen={onOpen}
                >
                    <Box
                        component="span"
                        sx={{
                            ...type("body-xs"),
                            color: g.text.tertiary,
                            fontVariantNumeric: "tabular-nums",
                            flexShrink: 0,
                        }}
                    >
                        {item.displayId}
                    </Box>
                    <Box
                        component="span"
                        dir="auto"
                        title={item.title}
                        sx={{
                            fontWeight: 500,
                            color: g.text.primary,
                            minWidth: 0,
                            overflow: "hidden",
                            // Narrow: two lines, or the title is too short to answer about.
                            display: "-webkit-box",
                            WebkitBoxOrient: "vertical",
                            WebkitLineClamp: 2,
                            overflowWrap: "anywhere",
                            "@container tidy (min-width: 560px)": {
                                display: "block",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            },
                        }}
                    >
                        {item.title || item.text}
                    </Box>
                </TaskLink>
                {/* Two tasks: the reason names the other one, and opens it. */}
                <TaskLink
                    link={other?.link ?? null}
                    sx={{
                        ...type("body-xs"),
                        ...twoLines,
                        color: g.text.secondary,
                        width: "fit-content",
                        maxWidth: "100%",
                    }}
                    onOpen={onOpen}
                >
                    <bdi title={other ? otherName : reason}>{reason}</bdi>
                </TaskLink>
            </Box>
            {(offers.length > 0 || said !== "" || answered) && (
                <Box sx={{ minWidth: 0 }}>
                    {said !== "" && (
                        <Typography
                            dir="auto"
                            role={problem ? "alert" : "status"}
                            sx={{
                                ...type("body-xs"),
                                color: problem ? g.danger.text : g.text.secondary,
                                overflowWrap: "anywhere",
                                mb: offers.length || answered ? 0.5 : 0,
                            }}
                        >
                            {said}
                        </Typography>
                    )}
                    {answered ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <CheckRoundedIcon
                                aria-hidden="true"
                                sx={{ fontSize: 16, color: g.success.text, flexShrink: 0 }}
                            />
                            <Typography
                                dir="auto"
                                role="status"
                                sx={{
                                    ...type("body-xs"),
                                    color: g.text.secondary,
                                    flex: 1,
                                    minWidth: 0,
                                    overflowWrap: "anywhere",
                                }}
                            >
                                {result}
                            </Typography>
                            <Button
                                ref={first}
                                aria-label={fmt(c.tidyFixUndoNamed, { task: name })}
                                color="neutral"
                                disabled={phase === "undoing" || apart === "undoing"}
                                size="sm"
                                sx={answerSx}
                                variant="plain"
                                onClick={undo}
                            >
                                {c.answerUndo}
                            </Button>
                        </Box>
                    ) : (
                        offers.length > 0 && (
                            <Box
                                aria-busy={saving || undefined}
                                sx={{
                                    display: "grid",
                                    // Two answers of one size: neither is the suggested one.
                                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                    gap: 0.75,
                                }}
                            >
                                {chosen ? (
                                    <>
                                        {button(chosen, 0, true)}
                                        <Button
                                            color="neutral"
                                            size="sm"
                                            sx={answerSx}
                                            variant="plain"
                                            onClick={() => {
                                                focusNext.current = true;
                                                setAsking("");
                                            }}
                                        >
                                            {c.tidyFixCancel}
                                        </Button>
                                    </>
                                ) : (
                                    offers.map((answer, at) => button(answer, at))
                                )}
                            </Box>
                        )
                    )}
                </Box>
            )}
            {fix && other && fix.code === "same" && (
                <SameReviewDialog
                    drop={{ taskId, seen }}
                    open={dialog === "review"}
                    keep={{
                        taskId: other.taskId,
                        seen: entry?.seen?.[other.taskId] ?? fix.otherSeen,
                    }}
                    onClose={() => setDialog("")}
                    onMark={(from, to, dropName) => {
                        setDialog("");
                        focusNext.current = true;
                        void pressFix(
                            accessToken,
                            key,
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
            {dialog === "place" && fix && (
                <TidyPlaceDialog
                    allowNone={fix.code === "under_finished"}
                    displayId={item.displayId ?? ""}
                    owner={fix.owner}
                    task={name}
                    taskId={taskId}
                    title={fix.code === "under_finished" ? c.tidyPlacesMove : c.tidyPlacesChoose}
                    onClose={() => setDialog("")}
                    onPick={(id, place) => {
                        setDialog("");
                        put(id, place);
                    }}
                />
            )}
            {typeof dialog === "object" && (
                <TidyDateDialog
                    move={dialog}
                    reason={reason}
                    task={name}
                    todayIso={todayIso}
                    onClose={() => setDialog("")}
                    onPick={(to) => {
                        setDialog("");
                        moveDate(dialog, to, true);
                    }}
                />
            )}
        </Box>
    );
});
TidyRow.displayName = "TidyRow";
