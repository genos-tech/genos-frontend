import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Button, Typography } from "@mui/joy";
import { flushSync } from "react-dom";
import { Navigate } from "react-router-dom";

import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { PlainButton } from "../../../components/ui/PlainButton";
import { arrivedSince } from "../../../hooks/inbox/useInboxManagement";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { focusRing, g, type } from "../../../theme/tokens";
import type { InboxItemProps } from "../../../types/common";
import { getLocalCurrentDate } from "../../../utils/dateUtils";
import { smoothScrollBehavior } from "../../../utils/motion";
import { parseServerTime } from "../../tasks/utils/relativeAge";
import { AgentQuestionCard } from "../components/AgentQuestionCard";
import type { InboxTone } from "../components/inboxItemConfig";
import type { AgentQuestionsState } from "../hooks/useOpenAgentQuestions";
import { BOARD_LISTS, type BoardListName, type BoardRow } from "./agentBoard";
import { AgentWorkIntro } from "./AgentWorkIntro";
import { AgentWorkRow } from "./AgentWorkRow";
import { clockOrDate, dueLabel, minutesSince } from "./boardTimes";
import { useAgentBoard } from "./useAgentBoard";

type SectionName = "needsYou" | BoardListName;

/** How many rows a long list shows before "Show n more". */
const FIRST_ROWS = 3;
/** "Active now" is the last half hour, as the server counts it. */
const ACTIVE_MINUTES = 30;
/** How long a section stays marked after its number was pressed. */
export const MARK_MS = 1600;

/**
 * The tab's one scroll area. Out of the flow on purpose: the screens above have no fixed height,
 * so a tall list in the flow made the whole page scroll, sidebar and all (MIP-4264). The Virtuoso
 * lists of the other tabs add no height of their own, which is why only this tab did.
 */
const SCROLL_AREA = {
    position: "absolute",
    inset: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
} as const;

const LOOK: Record<BoardListName, { Icon: ElementType; tone: InboxTone; folds: boolean }> = {
    active: { Icon: AutorenewRoundedIcon, tone: "info", folds: false },
    finished: { Icon: TaskAltRoundedIcon, tone: "success", folds: false },
    planned: { Icon: EventRoundedIcon, tone: "neutral", folds: true },
    unconfirmed: { Icon: HelpOutlineRoundedIcon, tone: "warning", folds: true },
};
/** On screen. (Which list a task goes to is decided by the server.) */
const ORDER: BoardListName[] = ["active", "finished", "planned", "unconfirmed"];

type Props = {
    userId: string;
    teamId: string;
    inboxItems: InboxItemProps[];
    questions: Pick<AgentQuestionsState, "cards" | "answer">;
};

export const AgentWorkSection = ({ userId, teamId, inboxItems, questions }: Props) => {
    const { t, locale } = useTranslation(withInbox);
    const w = t.inbox.agentWork;
    const [openedAt] = useState(() => Date.now());
    const { board, status, refresh } = useAgentBoard(
        userId,
        teamId,
        arrivedSince(inboxItems, openedAt)
    );
    const { cards, answer } = questions;

    // A task whose question waits on screen is under "Needs you" and nowhere else. One already
    // answered stays off until its app does something newer with the task.
    // Counted again on every render, so an age moves on with every read, also a failed one.
    const lists = (() => {
        const held = new Map<number, number>();
        for (const { question, outcome, answeredAt } of cards) {
            const until =
                outcome?.kind === "saved" || outcome?.kind === "already"
                    ? (answeredAt ?? 0)
                    : Number.POSITIVE_INFINITY;
            held.set(question.taskId, Math.max(until, held.get(question.taskId) ?? 0));
        }
        const free = (row: BoardRow) => {
            const until = held.get(row.taskId);
            return until === undefined || (parseServerTime(row.at) ?? 0) > until;
        };
        return Object.fromEntries(
            BOARD_LISTS.map((name) => {
                const list = board?.[name] ?? { rows: [], total: 0 };
                // A board that could not be read again grows old: nothing stays "now" for ever.
                const rows = list.rows.filter(
                    (row) =>
                        free(row) &&
                        (name !== "active" || !row.at || minutesSince(row.at) < ACTIVE_MINUTES)
                );
                return [name, { rows, total: list.total - (list.rows.length - rows.length) }];
            })
        ) as Record<BoardListName, { rows: BoardRow[]; total: number }>;
    })();
    const waiting = cards.filter(
        (card) => card.outcome === undefined || card.outcome.kind === "failed"
    ).length;

    const headings = useRef<Partial<Record<SectionName, HTMLElement | null>>>({});
    const [marked, setMarked] = useState<SectionName | null>(null);
    const timer = useRef<number>(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    const show = (name: SectionName) => {
        const heading = headings.current[name];
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView?.({ block: "start", behavior: smoothScrollBehavior() });
        window.clearTimeout(timer.current);
        setMarked(name);
        timer.current = window.setTimeout(() => setMarked(null), MARK_MS);
    };

    const [unfolded, setUnfolded] = useState<Partial<Record<BoardListName, boolean>>>({});

    if (status === "missing") return <Navigate to="/workspace/inbox/activities" replace />;

    const empty = cards.length === 0 && ORDER.every((name) => lists[name].total === 0);
    if (board && !board.connected && empty) {
        return (
            <Box sx={SCROLL_AREA}>
                <AgentWorkIntro trialEndsAt={board.trialEndsAt} />
            </Box>
        );
    }

    const today = board?.today || getLocalCurrentDate();
    const signals = (name: BoardListName, row: BoardRow): string[] => {
        if (name === "active" && row.at) {
            const minutes = minutesSince(row.at);
            return [minutes < 1 ? w.justNow : fmt(w.minutesAgo, { count: minutes })];
        }
        if (name === "finished" && row.at) {
            return [fmt(w.reportedDone, { time: clockOrDate(row.at, locale) })];
        }
        if (name === "unconfirmed" && row.at) {
            return [fmt(w.lastSign, { time: clockOrDate(row.at, locale) })];
        }
        if (name !== "planned") return [];
        const due = row.dueDate?.slice(0, 10);
        if (!due || due > today) return [w.ready, w.notStarted];
        return [
            due === today ? w.dueToday : fmt(w.due, { date: dueLabel(due, locale) }),
            w.notStarted,
        ];
    };

    const titles: Record<SectionName, string> = {
        needsYou: w.needsYou,
        active: w.activeNow,
        finished: w.finishedToday,
        planned: w.planned,
        unconfirmed: w.notConfirmed,
    };
    const section = (name: SectionName, count: number, children: ReactNode) => (
        <Box
            aria-labelledby={`agent-work-${name}`}
            component="section"
            data-marked={marked === name || undefined}
            sx={{
                bgcolor: marked === name ? g.accent.subtle : "transparent",
                transition: `background-color ${g.motion.base} ${g.ease}`,
                pb: 1,
            }}
        >
            <Typography
                ref={(node) => {
                    headings.current[name] = node;
                }}
                component="h2"
                id={`agent-work-${name}`}
                tabIndex={-1}
                sx={{
                    ...type("title-sm"),
                    color: g.text.secondary,
                    px: { xs: 1.5, md: 2 },
                    pt: 1.5,
                    pb: 0.5,
                    m: 0,
                    "&:focus": { outline: "none" },
                    "&:focus-visible": focusRing,
                }}
            >
                {titles[name]} · {count}
            </Typography>
            {children}
        </Box>
    );

    const numbers: { name: SectionName; label: string; value: number | null }[] = [
        { name: "needsYou", label: w.needsYou, value: waiting },
        { name: "active", label: w.activeNow, value: board ? lists.active.total : null },
        { name: "finished", label: w.finished, value: board ? lists.finished.total : null },
        { name: "planned", label: w.planned, value: board ? lists.planned.total : null },
    ];
    const shown: Record<SectionName, boolean> = {
        needsYou: cards.length > 0,
        active: lists.active.total > 0,
        finished: lists.finished.total > 0,
        planned: lists.planned.total > 0,
        unconfirmed: lists.unconfirmed.total > 0,
    };

    return (
        <Box data-testid="agent-work" sx={{ ...SCROLL_AREA, pb: 3 }}>
            <Box
                aria-label={w.counts}
                role="group"
                sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: { xs: 0.5, md: 1 },
                    px: { xs: 1.5, md: 2 },
                    pt: 1.5,
                }}
            >
                {numbers.map(({ name, label, value }) => (
                    <PlainButton
                        key={name}
                        disabled={!shown[name]}
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "flex-start",
                            gap: 0.25,
                            minWidth: 0,
                            px: 0.5,
                            py: 1,
                            border: "1px solid",
                            borderColor: g.border.subtle,
                            borderRadius: g.radius.md,
                            cursor: "pointer",
                            "&:hover:not(:disabled)": { bgcolor: g.hover },
                            "&:disabled": { cursor: "default" },
                            "&:focus-visible": focusRing,
                        }}
                        onClick={() => show(name)}
                    >
                        <Box
                            component="span"
                            sx={{
                                ...type("title-lg"),
                                fontVariantNumeric: "tabular-nums",
                                color:
                                    name === "needsYou" && waiting > 0
                                        ? g.accent.text
                                        : shown[name]
                                          ? g.text.primary
                                          : g.text.tertiary,
                            }}
                        >
                            {value ?? "–"}
                        </Box>
                        <Box
                            component="span"
                            sx={{
                                ...type("body-xs"),
                                color: g.text.secondary,
                                textAlign: "center",
                                overflowWrap: "anywhere",
                            }}
                        >
                            {label}
                        </Box>
                    </PlainButton>
                ))}
            </Box>

            {status === "failed" && (
                <Box role="alert" sx={{ textAlign: "center", pt: 2, px: 2 }}>
                    <Typography level="body-sm" sx={{ mb: 1 }}>
                        {w.loadFailed}
                    </Typography>
                    <Button color="neutral" size="sm" variant="outlined" onClick={() => refresh()}>
                        {w.retry}
                    </Button>
                </Box>
            )}

            {shown.needsYou &&
                section(
                    "needsYou",
                    waiting,
                    <div data-testid="agent-work-questions">
                        {cards.map(({ question, outcome }) => (
                            <AgentQuestionCard
                                key={`${question.taskId}:${question.commentId}`}
                                outcome={outcome}
                                question={question}
                                savedText={w.saved}
                                onAnswer={answer}
                            />
                        ))}
                    </div>
                )}

            {ORDER.map((name) => {
                const { rows, total } = lists[name];
                if (total === 0) return null;
                const { Icon, tone, folds } = LOOK[name];
                const open = !folds || unfolded[name];
                const visible = open ? rows : rows.slice(0, FIRST_ROWS);
                const hidden = rows.length - visible.length;
                return (
                    <Box key={name}>
                        {section(
                            name,
                            total,
                            <>
                                {visible.map((row) => (
                                    <AgentWorkRow
                                        key={row.taskId}
                                        Icon={Icon}
                                        row={row}
                                        signals={signals(name, row)}
                                        tone={tone}
                                    />
                                ))}
                                {hidden > 0 && (
                                    <Box sx={{ px: { xs: 1.5, md: 2 }, pt: 0.5 }}>
                                        <Button
                                            color="neutral"
                                            size="sm"
                                            variant="plain"
                                            onClick={(event) => {
                                                const box = event.currentTarget.closest("section");
                                                // The button goes: focus moves to the first new row.
                                                flushSync(() =>
                                                    setUnfolded((u) => ({ ...u, [name]: true }))
                                                );
                                                box?.querySelectorAll<HTMLElement>(
                                                    "button[aria-expanded]"
                                                )[FIRST_ROWS]?.focus();
                                            }}
                                        >
                                            {fmt(w.showMore, { count: hidden })}
                                        </Button>
                                    </Box>
                                )}
                                {open && total > rows.length && (
                                    <Typography
                                        level="body-xs"
                                        sx={{
                                            color: g.text.tertiary,
                                            px: { xs: 1.5, md: 2 },
                                            pt: 0.5,
                                        }}
                                    >
                                        {fmt(w.notListed, { count: total - rows.length })}
                                    </Typography>
                                )}
                            </>
                        )}
                    </Box>
                );
            })}

            {!board && status === "loading" && (
                <Box sx={{ px: { xs: 1.5, md: 2 }, pt: 2 }}>
                    <SkeletonRows count={3} avatar twoLines />
                </Box>
            )}
            {board && empty && status !== "failed" && (
                <Typography
                    level="body-sm"
                    sx={{ textAlign: "center", color: g.text.secondary, py: 5, px: 2 }}
                >
                    {w.quiet}
                </Typography>
            )}
        </Box>
    );
};
