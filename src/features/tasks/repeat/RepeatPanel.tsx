import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import { Box, Button, Typography } from "@mui/joy";
import { Link } from "react-router-dom";

import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { g, type } from "../../../theme/tokens";
import type { RepeatRule, TaskRepeatProps } from "../../../types/tasks";
import { canBuyHere } from "../../webPart/webPart";
import { isWholeRule, monthDayOf, nextDates, todayIn, weekdayOf } from "./repeatDates";
import { RepeatIconTip } from "./RepeatIconTip";
import { RepeatRuleFields } from "./RepeatRuleFields";
import { longDate, shortDate, type RepeatStrings } from "./repeatWords";
import {
    pauseRepeat,
    readRepeat,
    ruleBody,
    saveRepeat,
    stopRepeat,
    type RepeatRefusal,
    type RepeatResult,
} from "./taskRepeatApi";

type Props = {
    taskId: number;
    projectId: number;
    dueDate: string;
    repeat: TaskRepeatProps | null;
    getToken: () => string | null | Promise<string | null>;
    /** The repeat as the server has it now. */
    onRepeat: (repeat: TaskRepeatProps | null) => void;
    onClose: () => void;
};

/** What the panel starts with: the rule the task has, or one that fits its due date. */
const startRule = (repeat: TaskRepeatProps | null, dueDate: string): RepeatRule => {
    const day = dueDate || todayIn(repeat?.timeZone);
    return {
        frequency: repeat?.frequency ?? "monthly",
        weekdays: repeat?.weekdays?.length ? repeat.weekdays : [weekdayOf(day)],
        monthDay: repeat?.monthDay ?? monthDayOf(day),
        daysBefore: repeat?.daysBefore ?? 0,
    };
};

const sameRule = (a: RepeatRule, b: RepeatRule): boolean =>
    JSON.stringify(ruleBody(a)) === JSON.stringify(ruleBody(b));

const pausedWords = (reason: string | null | undefined, s: RepeatStrings): string => {
    switch (reason) {
        case "too_many_open":
            return s.pausedTooManyOpen;
        case "no_tasks":
            return s.pausedNoTasks;
        case "plan":
            return s.pausedPlan;
        case "no_owner":
            return s.pausedNoOwner;
        default:
            return s.paused;
    }
};

const refusalWords = (reason: RepeatRefusal, s: RepeatStrings): string =>
    ({
        plan_required: s.planNotice,
        not_on_project: s.errorNotOnProject,
        too_many_repeats: s.errorTooManyRepeats,
        too_many_open: s.pausedTooManyOpen,
        archived: s.errorArchived,
        no_repeat: s.errorGone,
        no_access: s.errorNoAccess,
        failed: s.errorFailed,
    })[reason];

const PLANS = "/workspace/plans";

const boxSx = { px: 1.25, py: 1, borderRadius: g.radius.md } as const;

const Preview = ({ title, detail }: { title: string; detail?: string }) => (
    <Box aria-live="polite" sx={{ ...boxSx, background: g.bg.subtle }}>
        <Typography sx={{ ...type("body-sm"), fontWeight: 500, color: g.text.primary }}>
            {title}
        </Typography>
        {detail && (
            <Typography sx={{ ...type("body-xs"), color: g.text.secondary }}>{detail}</Typography>
        )}
    </Box>
);

type NoticeProps = { children: ReactNode; icon?: ReactNode; action?: ReactNode };
const Notice = ({ children, icon, action }: NoticeProps) => (
    <Box
        sx={{
            ...boxSx,
            display: "flex",
            alignItems: "center",
            gap: 1,
            background: g.warning.subtle,
        }}
    >
        {icon}
        <Typography sx={{ ...type("body-sm"), flex: 1, minWidth: 0, color: g.text.primary }}>
            {children}
        </Typography>
        {action}
    </Box>
);

/** The panel behind the Repeat button and its chip (MIP-4106). */
export const RepeatPanel = (props: Props) => {
    const { taskId, projectId, dueDate, repeat, getToken, onRepeat, onClose } = props;
    const { t, locale } = useTranslation(withTasks);
    const s = t.tasks.repeat;
    const urlLinkModal = useUrlLinkModal();
    const [edited, setEdited] = useState<RepeatRule | null>(null);
    const [planAllows, setPlanAllows] = useState(true);
    const [busy, setBusy] = useState<"" | "save" | "pause" | "stop">("");
    const [refused, setRefused] = useState<RepeatRefusal | null>(null);
    const [stopping, setStopping] = useState(false);
    const mounted = useRef(true);
    const calls = useLatestRef({ getToken, onRepeat });
    // A change made here is newer than the read that ran while the panel opened.
    const changed = useRef(false);

    useEffect(() => {
        mounted.current = true;
        void (async () => {
            const result = await readRepeat(await calls.current.getToken(), taskId);
            if (!mounted.current || changed.current || !result.ok) return;
            setPlanAllows(result.planAllows);
            calls.current.onRepeat(result.repeat);
        })();
        return () => {
            mounted.current = false;
        };
    }, [calls, taskId]);

    const rule = edited ?? startRule(repeat, dueDate);
    const paused = repeat?.state === "paused";
    const heldByPlan = paused && repeat.pausedReason === "plan";
    const unchanged = repeat !== null && sameRule(rule, repeat);
    const dates = nextDates(rule, dueDate, repeat, 3);
    // The server's own word, while the rule is the one it knows.
    const next = (unchanged && repeat.nextDate) || dates[0];
    const later = dates.filter((day) => day > (next ?? "")).slice(0, 2);

    const run = async (
        what: "save" | "pause" | "stop",
        call: (token: string | null) => Promise<RepeatResult>
    ): Promise<boolean> => {
        changed.current = true;
        setBusy(what);
        setRefused(null);
        const result = await call(await calls.current.getToken());
        if (result.ok) calls.current.onRepeat(result.repeat);
        if (!mounted.current) return false;
        setBusy("");
        if (result.ok) {
            setPlanAllows(result.planAllows);
            return true;
        }
        if (result.reason === "plan_required") setPlanAllows(false);
        else setRefused(result.reason);
        return false;
    };

    const save = async () => {
        if (unchanged) return onClose();
        if (await run("save", (token) => saveRepeat(token, taskId, projectId, rule))) onClose();
    };
    const setPaused = (value: boolean) =>
        run("pause", (token) => pauseRepeat(token, taskId, projectId, value));
    const stop = async () => {
        if (await run("stop", (token) => stopRepeat(token, taskId, projectId))) onClose();
    };

    // A pressed button can go away (Pause, Resume, Stop) and take the focus with it; then Escape
    // and Tab would no longer reach the panel.
    const root = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (busy === "" && !root.current?.contains(document.activeElement)) root.current?.focus();
    }, [busy, stopping, paused]);

    // The task page stays mounted under the plans page, and a dialog around it stays open: both
    // the panel and that dialog close first. A new tab leaves everything as it is.
    const toPlans = (e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        onClose();
        if (!urlLinkModal) return;
        e.preventDefault();
        urlLinkModal.openModalByHref(PLANS);
    };

    const locked = busy !== "";
    return (
        <Box
            ref={root}
            sx={{ display: "flex", flexDirection: "column", gap: 1.5, outline: "none" }}
            tabIndex={-1}
        >
            <Typography
                component="h2"
                startDecorator={<RepeatRoundedIcon sx={{ fontSize: 18, color: g.accent.text }} />}
                sx={{ ...type("title-sm"), color: g.text.primary, m: 0 }}
            >
                {s.title}
            </Typography>

            {!planAllows && (
                <Notice
                    action={
                        canBuyHere() && (
                            <Button component={Link} size="sm" to={PLANS} onClick={toPlans}>
                                {s.seePlans}
                            </Button>
                        )
                    }
                >
                    {/* The reader's own plan: a repeat runs on the plan of who set it. */}
                    {heldByPlan ? s.planNoticeKept : s.planNotice}
                </Notice>
            )}

            {paused && !(heldByPlan && !planAllows) && (
                <Notice
                    icon={<PauseRoundedIcon sx={{ fontSize: 18, color: g.warning.text }} />}
                    action={
                        planAllows && (
                            <Button
                                disabled={locked}
                                loading={busy === "pause"}
                                size="sm"
                                startDecorator={<PlayArrowRoundedIcon />}
                                onClick={() => void setPaused(false)}
                            >
                                {s.resume}
                            </Button>
                        )
                    }
                >
                    {pausedWords(repeat.pausedReason, s)}
                </Notice>
            )}

            <RepeatRuleFields disabled={locked || !planAllows} rule={rule} onChange={setEdited} />

            {paused ? (
                <Preview detail={s.pausedDetail} title={s.pausedNoNext} />
            ) : !isWholeRule(rule) ? (
                <Preview title={rule.frequency === "weekly" ? s.pickADay : s.pickAMonthDay} />
            ) : next && (planAllows || repeat) ? (
                <Preview
                    title={fmt(s.next, { date: longDate(next, locale) })}
                    detail={fmt(s.nextThen, {
                        dates: later.map((day) => shortDate(day, locale)).join(s.listComma),
                    })}
                />
            ) : null}

            {refused && (
                <Typography role="alert" sx={{ ...type("body-sm"), color: g.danger.text }}>
                    {refusalWords(refused, s)}
                </Typography>
            )}

            {stopping ? (
                <Box
                    aria-label={s.stopQuestion}
                    role="group"
                    sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}
                >
                    <Typography sx={{ ...type("body-sm"), flex: "1 1 140px" }}>
                        {s.stopQuestion}
                    </Typography>
                    <Button
                        color="neutral"
                        disabled={locked}
                        size="sm"
                        variant="plain"
                        autoFocus
                        onClick={() => setStopping(false)}
                    >
                        {t.common.actions.cancel}
                    </Button>
                    <Button
                        color="danger"
                        loading={busy === "stop"}
                        size="sm"
                        onClick={() => void stop()}
                    >
                        {s.stop}
                    </Button>
                </Box>
            ) : (
                <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                    {repeat && !paused && (
                        <Button
                            color="neutral"
                            disabled={locked}
                            loading={busy === "pause"}
                            size="sm"
                            startDecorator={<PauseRoundedIcon />}
                            variant="outlined"
                            onClick={() => void setPaused(true)}
                        >
                            {s.pause}
                        </Button>
                    )}
                    {repeat && (
                        <Button
                            color="danger"
                            disabled={locked}
                            size="sm"
                            startDecorator={<StopRoundedIcon />}
                            variant="plain"
                            onClick={() => setStopping(true)}
                        >
                            {s.stop}
                        </Button>
                    )}
                    <Box sx={{ display: "flex", gap: 1, marginInlineStart: "auto" }}>
                        <Button color="neutral" size="sm" variant="plain" onClick={onClose}>
                            {t.common.actions.cancel}
                        </Button>
                        {repeat ? (
                            <Button
                                disabled={locked || !planAllows || !isWholeRule(rule)}
                                loading={busy === "save"}
                                size="sm"
                                onClick={() => void save()}
                            >
                                {t.common.actions.save}
                            </Button>
                        ) : (
                            // The one filled thing in the panel: nothing is set until it is pressed.
                            <RepeatIconTip label={s.button}>
                                <Button
                                    aria-label={s.button}
                                    disabled={locked || !planAllows || !isWholeRule(rule)}
                                    loading={busy === "save"}
                                    size="sm"
                                    sx={{
                                        minWidth: 64,
                                        "@media (pointer: coarse)": { minHeight: 36 },
                                    }}
                                    onClick={() => void save()}
                                >
                                    <RepeatRoundedIcon />
                                </Button>
                            </RepeatIconTip>
                        )}
                    </Box>
                </Box>
            )}
        </Box>
    );
};
